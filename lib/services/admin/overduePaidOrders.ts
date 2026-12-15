import { getAdminEmails } from '@/lib/auth/admin';
import { createAdminClient } from '@/lib/supabase/admin';

import { submissionReviewSlaHoursSql } from './submissionPublication';

async function getAdminUserIds(): Promise<string[]> {
  const emails = getAdminEmails();
  if (!emails.length) return [];
  const { data, error } = await createAdminClient().auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (error) throw error;
  return data.users
    .filter((user) => user.email && emails.includes(user.email.toLowerCase().trim()))
    .map((user) => user.id);
}
/** Existing protected daily monitor invokes this. Only owner/admin notifications; never refunds or customer mail. */
export async function notifyOwnersOfOverduePaidOrders(dependencies?: {
  adminIds: string[];
  connect: () => Promise<{ query: (sql: string, params?: any[]) => Promise<any>; release: () => void }>;
}): Promise<{ success: boolean; notified: number; error?: string }> {
  const adminIds = dependencies?.adminIds || (await getAdminUserIds());
  if (!adminIds.length)
    return { success: false, notified: 0, error: 'No administrator recipient configured for overdue paid orders' };
  const { getPool } = await import('@/db/neon/client');
  const client = dependencies ? await dependencies.connect() : await getPool().connect();
  let notified = 0;
  try {
    await client.query('BEGIN');
    const result = await client.query(`SELECT id,name,features FROM tools WHERE status IN ('draft','pending','rejected')
      AND features #> '{submission,commercial,paymentConfirmed}' = 'true'::jsonb
      AND features #>> '{submission,commercial,plan}' = 'standard_paid'
      AND COALESCE(NULLIF(features #>> '{submission,commercial,paymentConfirmedAt}', '')::timestamptz,created_at) <= NOW() - (${submissionReviewSlaHoursSql} * INTERVAL '1 hour')
      AND features #>> '{submission,manualOverdueNotifiedAt}' IS NULL FOR UPDATE SKIP LOCKED LIMIT 50`);
    for (const row of result.rows) {
      const link = `/admin/tools?toolId=${row.id}`;
      for (const adminId of adminIds)
        await client.query(
          `INSERT INTO notifications (user_id,type,title,content,link,read,created_at)
        SELECT $1,'admin_paid_overdue','Paid order overdue — manual handling / 已付订单逾期：人工处理',$2,$3,false,NOW()
        WHERE NOT EXISTS (SELECT 1 FROM notifications WHERE user_id=$1 AND type='admin_paid_overdue' AND link=$3)`,
          [
            adminId,
            `${row.name}: verify the existing order and contact the customer manually. No automatic refund, publication or entitlement change. / 核实旧订单并由站长人工处理，不自动退款、发布或改变权益。`,
            link,
          ],
        );
      await client.query(
        `UPDATE tools SET features=jsonb_set(COALESCE(features,'{}'::jsonb),'{submission}',COALESCE(features->'submission','{}'::jsonb)||jsonb_build_object('manualOverdueNotifiedAt',NOW()::text)),updated_at=NOW() WHERE id=$1`,
        [row.id],
      );
      notified++;
    }
    await client.query('COMMIT');
    return { success: true, notified };
  } catch (error) {
    await client.query('ROLLBACK');
    return { success: false, notified: 0, error: error instanceof Error ? error.message : 'Owner notification failed' };
  } finally {
    client.release();
  }
}
