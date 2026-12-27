import { Link } from '@/app/navigation';

export default function SubmissionPolicyNotice({ locale, entry = false }: { locale: string; entry?: boolean }) {
  const zh = locale !== 'en',
    tw = locale === 'tw';
  const t = (en: string, cn: string, traditional: string) => (tw ? traditional : zh ? cn : en);
  const examples = [
    {
      lang: 'en',
      name: 'Fictional meeting helper — example only',
      summary:
        'An AI meeting helper turns consented transcripts into editable follow-up lists for small teams. A person reviews every generated action before sharing it.',
      detail:
        'Provide the official homepage and a complementary documentation page, plus the current pricing source. Explain the AI function, concrete task, suitable and unsuitable audience, limitations and untested claims. Supply a logo and real screenshot that you are authorized to use. This example has no real product, account test or verified price.',
      fit: 'Small teams reviewing generated notes; not sensitive or unconsented recordings.',
      limits:
        'Generated output may be wrong. Usage limits and fees must be checked against the product’s official pricing source.',
    },
    {
      lang: 'zh-Hans',
      name: '虚构会议助手——仅作示例',
      summary:
        '这个人工智能会议助手把经过许可的会议记录整理成可编辑的后续清单，适合需要人工核对产出的小型团队。分享前须人工检查每项生成内容。',
      detail:
        '材料应提供官网和互补文档两处来源，以及当前定价出处。说明实际人工智能功能、具体任务、适合与不适合的用户、主要限制及未实测项，并提供有权使用的标志和真实截图。本示例没有真实产品、账号实测或已核验价格，不能作为实际投稿提交。',
      fit: '适合人工复核会议记录的小团队；不适合未经许可的敏感录音。',
      limits: '模型可能出错；额度、费用和商业使用条件以工具官方资料为准。',
    },
    {
      lang: 'zh-Hant',
      name: '虛構會議助手——僅作示例',
      summary:
        '這個人工智慧會議助手把經過許可的會議記錄整理成可編輯的後續清單，適合需要人工核對產出的小型團隊。分享前須人工檢查每項產生的內容。',
      detail:
        '材料應提供官網及互補文件兩處來源，以及目前定價出處。說明實際人工智慧功能、具體任務、適合與不適合的使用者、主要限制及未實測項，並提供有權使用的標誌及真實截圖。本示例沒有真實產品、帳號實測或已核驗價格，不能當成實際投稿提交。',
      fit: '適合人工複核會議記錄的小團隊；不適合未經許可的敏感錄音。',
      limits: '模型可能出錯；額度、費用及商業使用條件以工具官方資料為準。',
    },
  ];
  return (
    <section
      className='space-y-3 rounded-xl border border-cyan-200 bg-cyan-50 p-5 text-slate-900'
      aria-labelledby='listing-plan'
    >
      <h2 id='listing-plan' className='text-xl font-semibold'>
        {t(
          'Standard listing · US$9 once per product',
          '标准收录 · 每个产品一次性 US$9',
          '標準收錄 · 每個產品一次性 US$9',
        )}
      </h2>
      <p>
        {t(
          'New submissions require payment to publish. Save, check and correct your draft for free. Checkout is closed. You can register interest after a complete precheck without being charged.',
          '普通新投稿仅提供付费收录。保存、预检和补件免费。暂未开放付款，完整预检通过后可登记意向，不扣款。',
          '一般新投稿僅提供付費收錄。儲存、預檢及補件免費。暫未開放付款，完整預檢通過後可登記意向，不扣款。',
        )}
      </p>
      <p>
        {t(
          'The plan covers a verified English, Simplified Chinese and Traditional Chinese profile, an official website link, on-site search and category access, and corrections.',
          '方案包含英文、简中、繁中三版资料页、官网入口、站内搜索及分类展示和资料更正。',
          '方案包含英文、簡中、繁中三版資料頁、官網入口、站內搜尋及分類展示和資料更正。',
        )}{' '}
        <Link className='underline' href='/ai/meshy'>
          {t('View an independent editorial example', '查看独立选品样页', '查看獨立選品範例')}
        </Link>
      </p>
      {entry && (
        <nav className='flex flex-wrap items-center gap-4 py-1'>
          <Link className='rounded-lg bg-cyan-900 px-4 py-2 font-semibold text-white' href='/submit'>
            {t('Start a free precheck', '免费预检新产品', '免費預檢新產品')}
          </Link>
          <Link className='underline' href='/profile/submissions'>
            {t('Resume a draft or order', '继续原稿或查看订单', '繼續原稿或查看訂單')}
          </Link>
          <Link className='underline' href='/developer/listing#claim-form'>
            {t('Claim or correct a listing', '认领或纠错', '認領或更正')}
          </Link>
        </nav>
      )}
      <details>
        <summary className='cursor-pointer font-medium'>
          {t('Review, coverage and existing rights', '审核、服务范围与存量权益', '審核、服務範圍與既有權益')}
        </summary>
        <p className='mt-2'>
          {t(
            'Independent review and a final preview must precede payment. You can withdraw interest at any time. It creates no order or email subscription. No guaranteed recommendation, ranking, traffic, dofollow link or Google indexing. Existing orders and submissions retain their original terms. Claims and corrections are free. The owner handles overdue payments manually without automatic refunds.',
            '付款前须完成独立审核并确认最终预览。意向可撤回，不创建订单或订阅邮件。不承诺推荐、排名、流量、dofollow 或 Google 收录。原订单和旧投稿按原权益处理，认领及纠错免费。已付款未按期交付由站长人工处理，不自动退款。',
            '付款前須完成獨立審核並確認最終預覽。意向可撤回，不建立訂單或訂閱郵件。不承諾推薦、排名、流量、dofollow 或 Google 收錄。原訂單和舊投稿按原權益處理，認領及更正免費。已付款未按期交付由站長人工處理，不自動退款。',
          )}
        </p>
      </details>
      <details id='material-example'>
        <summary>
          {zh
            ? '查看完整三语材料示例（虚构，不抓网、不自动提交）'
            : 'View complete three-language material example (fictional; no fetch or submission)'}
        </summary>
        <p className='mt-3 break-all'>
          Official sources: https://example.invalid/ + https://example.invalid/docs · Pricing source:
          https://example.invalid/pricing · Logo / real screenshot: owner-authorized assets required; example has none.
        </p>
        {examples.map((item) => (
          <article key={item.lang} lang={item.lang} className='space-y-2 border-t py-3'>
            <h3 className='font-semibold'>{item.name}</h3>
            <p>{item.summary}</p>
            <p>{item.detail}</p>
            <p>{item.fit}</p>
            <p>{item.limits}</p>
          </article>
        ))}
      </details>
    </section>
  );
}
