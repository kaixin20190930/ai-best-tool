import { Metadata } from 'next';

import { isAdminUser } from '@/lib/auth/admin';
import { getAllCategories } from '@/lib/services/categories';
import { publicationSourceEligible, record } from '@/lib/services/submissionPolicy';
import { precheckView } from '@/lib/services/submissionPrecheck';
import { createClient } from '@/lib/supabase/server';
import { getOwnSubmissionDraft, type SubmitToolInput } from '@/app/actions/submitTool';
import { Link } from '@/app/navigation';

import SubmitForm from './SubmitForm';

export const metadata: Metadata = { title: 'Submission materials', robots: { index: false, follow: true } };
export default async function Page({
  params: { locale },
  searchParams,
}: {
  params: { locale: string };
  searchParams?: { draft?: string };
}) {
  const [categories, supabase] = await Promise.all([getAllCategories(), createClient()]);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const row = user && searchParams?.draft ? await getOwnSubmissionDraft(searchParams.draft) : null;
  const text = (value: unknown) =>
    typeof value === 'string' ? value : String(record(value).en || record(value).zh || '');
  const initialDraft: SubmitToolInput | undefined = row
    ? {
        ...record(record(record(row.features).submission).materials).input,
        toolId: row.id,
        website: text(row.title),
        url: row.url,
        description: text(row.content),
        detail: text(row.detail),
        categoryId: row.category_id || '',
        tags: (row.tags || []).join(', '),
        pricing: row.pricing || '',
        imageUrl: row.image_url || '',
        thumbnailUrl: row.thumbnail_url || '',
      }
    : undefined;
  const zh = locale === 'cn' || locale === 'tw';
  const resumeTarget = `/${locale}/submit?${new URLSearchParams({ draft: searchParams?.draft || '' })}`;
  const authQuery = new URLSearchParams({ redirect: resumeTarget }).toString();
  return (
    <main
      data-skip-submission-flow={
        user && (isAdminUser(user) || /test|qa|@example[.]|localhost/i.test(user.email || '')) ? 'true' : undefined
      }
      className='mx-auto min-w-0 max-w-3xl space-y-3 px-4 py-5'
    >
      <h1 className='text-3xl font-bold'>
        {locale === 'tw' ? '提交產品或補件' : zh ? '提交产品或补件' : 'Submit or update a product'}
      </h1>
      {searchParams?.draft && !user ? (
        <div>
          <p>
            {zh
              ? '登录原账号后继续原草稿，不会创建新记录。'
              : 'Sign in to the original account to resume this draft; no new record will be created.'}
          </p>
          <Link href={`/login?${authQuery}`}>{zh ? '登录继续' : 'Sign in to resume'}</Link>{' '}
          <Link href={`/register?${authQuery}`}>{zh ? '注册 / 验证账号' : 'Register / verify account'}</Link>
        </div>
      ) : searchParams?.draft && !row ? (
        <p role='alert'>
          {zh
            ? '原草稿不存在、无权访问或已不可编辑。'
            : 'The original draft is unavailable, belongs to another account, or is no longer editable.'}
        </p>
      ) : (
        <>
          {row && <p>{String(record(record(record(row.features).submission).review).rejectionReason || '')}</p>}
          <SubmitForm
            categories={categories}
            locale={locale}
            authenticated={Boolean(user)}
            legacyReviewEligible={Boolean(row && publicationSourceEligible(row))}
            initialDraft={initialDraft}
            initialPrecheck={row ? precheckView(record(record(row.features).submission).precheck) : undefined}
          />
        </>
      )}
      <p>
        {zh
          ? '已有公开条目请走认领 / 更正，不重复投稿。旧订单与旧投稿承诺保留；逾期已付订单由站长人工处理，不自动退款。'
          : 'Claim or correct an existing listing instead of submitting it again. Existing orders and submission commitments remain valid. Overdue paid orders are handled manually by the owner; no automatic refunds.'}
      </p>
    </main>
  );
}
