import { parseToolEntryContext } from '@/lib/claims/toolEntry';
import { getNoindexMetadata } from '@/lib/seo/indexing';
import ClaimListingForm from '@/components/developer/ClaimListingForm';
import SubmissionPolicyNotice from '@/components/submission/SubmissionPolicyNotice';
import { Link } from '@/app/navigation';

export const metadata = {
  title: 'Claim Listing | AI Best Tool',
  description: 'Claim or correct an existing listing without a paid upgrade. Existing orders remain valid.',
  ...getNoindexMetadata(),
};

export default function Page({
  params: { locale },
  searchParams = {},
}: {
  params: { locale: string };
  searchParams?: Record<string, string | string[] | undefined>;
}) {
  const zh = locale === 'cn' || locale === 'tw';
  return (
    <main className='mx-auto max-w-3xl space-y-6 px-4 py-12'>
      <h1 className='text-3xl font-bold'>{zh ? '投稿与现有权益' : 'Submissions and existing entitlements'}</h1>
      <p>
        {zh
          ? '可免费保存工具材料、检查和在原记录补件。新的付费收录、优先审核、前排展示与组合包暂不销售；新稿不进入免费公开队列。'
          : 'You can save, check and repair product materials for free. New paid listing, priority review, featured placement and bundle sales are paused. New drafts do not enter a free publication queue.'}
      </p>
      <p>
        {zh
          ? '已有公开条目、旧投稿承诺及已付订单不受此停售影响。认领和事实更正不要求付费升级。发布、排名、流量、Google 收录或 dofollow 均不作付费承诺。'
          : 'Existing listings, legacy submission commitments and paid orders remain valid. Claiming and factual corrections do not require a paid upgrade. Payment does not promise publication, ranking, traffic, Google indexing or dofollow links.'}
      </p>
      <p>
        {zh
          ? '逾期已付订单由站长人工处理，不自动退款。'
          : 'Overdue paid orders are handled manually by the owner; refunds are never automatic.'}
      </p>
      <SubmissionPolicyNotice locale={locale} />
      <section id='claim-form'>
        <h2>{zh ? '认领与事实更正' : 'Claim or correct a listing'}</h2>
        <ClaimListingForm
          locale={locale}
          sourcePath={`${locale === 'en' ? '' : `/${locale}`}/developer/listing`}
          toolContext={parseToolEntryContext(searchParams, locale)}
          initialIntent='claim'
        />
      </section>
      <div className='flex gap-5'>
        <Link href='/submit'>{zh ? '保存 / 补齐材料' : 'Save / complete materials'}</Link>
        <Link href='/profile/submissions'>{zh ? '我的提交与旧订单' : 'My submissions and existing orders'}</Link>
        <Link href='/contact'>{zh ? '联系站长' : 'Contact owner'}</Link>
      </div>
    </main>
  );
}
