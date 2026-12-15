import { getNoindexMetadata } from '@/lib/seo/indexing';
import { record } from '@/lib/services/submissionPolicy';
import { effectivePrecheckState } from '@/lib/services/submissionPrecheckRules';
import { getMySubmittedTools } from '@/app/actions/submissions';
import { Link } from '@/app/navigation';

export const metadata = {
  title: 'My Submissions - AI Tools',
  description: 'Track your submitted AI tools and review status',
  ...getNoindexMetadata(),
};

export default async function MySubmissions({ params: { locale } }: { params: { locale: string } }) {
  const result = await getMySubmittedTools();
  const zh = locale === 'cn' || locale === 'tw';
  return (
    <main className='mx-auto max-w-4xl space-y-5 px-4 py-10'>
      <h1 className='text-3xl font-bold'>{zh ? '我的提交' : 'My submissions'}</h1>
      <p>
        {zh
          ? '新稿只保存材料，不进入免费公开队列。补件在原记录继续，不需要付费升级。旧投稿和已付订单保留原权益；逾期付款订单请联系站长人工处理。'
          : 'New drafts save materials without entering a free publication queue. Continue corrections on the original record without a paid upgrade. Legacy commitments and paid orders remain valid; contact the owner for manual handling of overdue paid orders.'}
      </p>
      {!result.success ? (
        <p role='alert'>{result.error}</p>
      ) : (
        result.tools.map((tool) => {
          const title = record(tool.title);
          const precheck = record(record(tool.features).submission).precheck;
          const commercial = record(record(tool.features).submission).commercial || {};
          return (
            <article key={tool.id} className='space-y-2 rounded border p-4'>
              <h2 className='font-semibold'>
                {typeof tool.title === 'string' ? tool.title : String(title[locale] || title.en || tool.name)}
              </h2>
              <p>
                {tool.status} · {tool.url}
              </p>
              {['draft', 'pending', 'rejected'].includes(tool.status) ? (
                <Link href={`/submit?draft=${tool.id}`}>
                  {zh ? '继续补件 / 编辑原记录' : 'Resume / edit original record'}
                </Link>
              ) : (
                <Link href={`/ai/${tool.name}`}>{zh ? '查看公开页' : 'View listing'}</Link>
              )}
              {precheck ? (
                <p>
                  {effectivePrecheckState(precheck)} · {zh ? '预览到期：' : 'Preview expiry: '}
                  {precheck.expiresAt || 'unavailable'}
                  {precheck.intent?.active && effectivePrecheckState(precheck) === 'precheck_complete'
                    ? zh
                      ? ' · 已记录 $9 站内意向（不是订单）'
                      : ' · $9 on-site interest recorded (not an order)'
                    : null}
                </p>
              ) : null}
              {commercial.paymentConfirmed === true ? (
                <p>{zh ? '历史审核付款已确认。' : 'Legacy review payment confirmed.'}</p>
              ) : null}
              {commercial.featuredUntil ? (
                <p>
                  {zh ? '既有展示到期：' : 'Existing placement until: '}
                  {String(commercial.featuredUntil)}
                </p>
              ) : null}
            </article>
          );
        })
      )}
      <Link href='/submit'>{zh ? '准备新工具材料' : 'Prepare a new draft'}</Link>
    </main>
  );
}
