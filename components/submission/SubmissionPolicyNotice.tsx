export default function SubmissionPolicyNotice({ locale }: { locale: string }) {
  const zh = locale === 'cn' || locale === 'tw',
    tw = locale === 'tw';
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
      className='space-y-3 rounded border border-cyan-200 bg-cyan-50 p-4'
      aria-label='Free precheck and price-interest policy'
    >
      <h2 className='text-xl font-semibold'>
        {zh
          ? tw
            ? '免費預檢與 USD $9 標價意向'
            : '免费预检与 USD $9 标价意向'
          : 'Free precheck and proposed USD $9 publishing interest'}
      </h2>
      <p>
        {zh
          ? '先免费检查和补齐材料，预览实际英文、简体中文和繁体中文原稿。拟议服务为单个合格产品的一份三语目录资料、稳定页面、官网入口及站内分类/检索入口；当前尚未开售，USD $9 仅用于意向验证，不是有效报价，不可结账。'
          : 'Check and repair materials for free, then preview actual English, Simplified Chinese and Traditional Chinese drafts. The proposed one-time USD $9 service would cover one qualified product’s three-language directory listing, stable page, official-site link and category/search access. Publishing is not open: this is price-interest validation, not a valid quote or checkout approval.'}
      </p>
      <p>
        {zh
          ? '仅对完整预检快照提供站内“Notify me here when $9 publishing opens”，可以撤回，不扣款、不默认订阅邮件，也不代表独立 QA 或发布已批准。无前排、排名、流量、dofollow、Google 收录或24小时/自动退款承诺。旧投稿和已付订单权益保留，逾期已付订单由站长人工处理。'
          : 'A complete precheck snapshot can record cancellable on-site interest with “Notify me here when $9 publishing opens”. No charge or email subscription is created; independent QA and publication are still unapproved. No featured placement, ranking, traffic, dofollow, Google indexing, 24-hour delivery or automatic-refund promise. Legacy commitments and paid orders remain valid; overdue paid orders are handled manually by the owner.'}
      </p>
      <p>
        {zh
          ? '匿名仅进行本地材料检查；登录并验证邮箱后才能明确触发有界公开网址预检。保存不扣次数，缺翻译或内部 QA 会如实暂缓。'
          : 'Anonymous visitors get local material checks only. Verified accounts explicitly start bounded public-URL checks. Saving uses no allowance; missing translations or internal QA remain honest holds.'}
      </p>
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
