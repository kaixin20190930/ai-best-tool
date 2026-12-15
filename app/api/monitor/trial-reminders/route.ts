import { NextRequest, NextResponse } from 'next/server';

import { isMonitorRequestAuthorized } from '@/lib/monitor/auth';
import { notifyOwnersOfOverduePaidOrders } from '@/lib/services/admin/overduePaidOrders';
import { sendTrialRemindersBySystem } from '@/app/actions/trials';

export async function GET(request: NextRequest) {
  if (!isMonitorRequestAuthorized(request)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }
  const overdue = await notifyOwnersOfOverduePaidOrders();
  const result = await sendTrialRemindersBySystem();
  return NextResponse.json(
    {
      ok: result.success && overdue.success,
      sent: result.sent,
      skipped: result.skipped,
      overdue,
      error: result.error || overdue.error,
    },
    { status: result.success && overdue.success ? 200 : 500 },
  );
}
