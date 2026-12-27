import { getNoindexMetadata } from '@/lib/seo/indexing';
import { record } from '@/lib/services/submissionPolicy';
import { precheckView } from '@/lib/services/submissionPrecheck';
import { effectivePrecheckState } from '@/lib/services/submissionPrecheckRules';
import { issueLabelForState } from '@/components/submission/flow';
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
          ? '普通新稿仅提供一次性 US$9 收录，暂未开放付款。预检和原稿补件免费。旧投稿和已付订单权益保留，逾期由站长人工处理。'
          : 'New listings cost US$9 once per product. Checkout is closed. Prechecks are free. Continue corrections on the original record without a paid upgrade. Legacy commitments and paid orders remain valid; contact the owner for manual handling of overdue paid orders.'}
      </p>
      {!result.success ? (
        <p role='alert'>{result.error}</p>
      ) : (
        result.tools.map((tool) => {
          const title = record(tool.title);
          const saved = record(record(tool.features).submission).precheck;
          const precheck = saved && precheckView(saved);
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
                  {precheck?.intent?.active && effectivePrecheckState(precheck) === 'precheck_complete'
                    ? zh
                      ? '查看已登記意向 / 編輯'
                      : 'View recorded interest / edit'
                    : precheck?.result?.issues?.some((i: any) => i.field === 'imageUrl')
                      ? zh
                        ? '更換 Logo'
                        : 'Replace logo'
                      : precheck?.result?.holds?.some((i: any) => i.code === 'ownership_unverified')
                        ? zh
                          ? '驗證官網歸屬 / 查看結果'
                          : 'Verify ownership / view result'
                        : precheck?.result?.englishRemoteChecked
                          ? zh
                            ? '查看英文結果與平台待辦'
                            : 'View English results and platform tasks'
                          : zh
                            ? '繼續編輯 / 檢查英文資料'
                            : 'Continue editing / check English materials'}
                </Link>
              ) : (
                <Link href={`/ai/${tool.name}`}>{zh ? '查看公开页' : 'View listing'}</Link>
              )}
              {precheck ? (
                <p>
                  {issueLabelForState(effectivePrecheckState(precheck), locale)} ·{' '}
                  {zh ? '预览到期：' : 'Preview expiry: '}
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
