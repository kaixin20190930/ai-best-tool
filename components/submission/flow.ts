// Best effort only. No draft text, URLs, credentials or email in events.
export function trackFlow(
  step: string,
  entry: string,
  request?: string,
  elapsed?: number,
  offer?: { id: string; hash: string; round?: number; checkedAt?: string },
) {
  try {
    if (document.querySelector('[data-skip-submission-flow="true"]')) return;
    let tab = sessionStorage.getItem('listing:tab');
    if (!tab) {
      tab = crypto.randomUUID();
      sessionStorage.setItem('listing:tab', tab);
    }
    fetch('/api/analytics/commerce-view', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      referrerPolicy: 'no-referrer',
      keepalive: true,
      body: JSON.stringify({
        language: location.pathname.match(/^\/(cn|tw)\//)?.[1] || 'en',
        device: window.innerWidth < 768 ? 'small' : 'large',
        eventType: 'submission_flow',
        step,
        entry,
        tab,
        request,
        elapsed,
        offer,
      }),
    }).catch(() => {});
  } catch {
    /* Storage restrictions cannot block a submission. */
  }
}

export function whenVisible(element: HTMLElement | null, report: () => void) {
  if (!element || typeof IntersectionObserver === 'undefined') return;
  let timer: ReturnType<typeof setTimeout>;
  const visibilityChange = () => {
    clearTimeout(timer);
    observer.unobserve(element);
    if (document.visibilityState === 'visible') observer.observe(element);
  };
  const observer = new IntersectionObserver(
    ([event]) => {
      clearTimeout(timer);
      if (event.intersectionRatio >= 0.5 && document.visibilityState === 'visible')
        timer = setTimeout(() => {
          if (document.visibilityState === 'visible') {
            document.removeEventListener('visibilitychange', visibilityChange);
            report();
            observer.disconnect();
          }
        }, 1000);
    },
    { threshold: 0.5 },
  );
  document.addEventListener('visibilitychange', visibilityChange);
  observer.observe(element);
  return () => {
    document.removeEventListener('visibilitychange', visibilityChange);
    clearTimeout(timer);
    observer.disconnect();
  };
}

export const evidenceLabels: Record<string, [string, string, string]> = {
  officialSources: [
    '2–4 complementary official URLs, one per line',
    '2 至 4 个互补的官方来源网址，每行一个',
    '2 至 4 個互補的官方來源網址，每行一個',
  ],
  pricingSourceUrl: ['Official pricing URL', '官方定价网址', '官方定價網址'],
  pricingNotes: [
    'Fees, usage limits and unknowns (15+ characters)',
    '费用、用量限制和未知项（至少 15 字符）',
    '費用、用量限制及未知項（至少 15 字元）',
  ],
  aiFunction: [
    'AI function backed by sources (20+ characters)',
    '有来源支持的 AI 功能（至少 20 字符）',
    '有來源支持的 AI 功能（至少 20 字元）',
  ],
  task: ['Specific task (15+ characters)', '具体任务（至少 15 字符）', '實際任務（至少 15 字元）'],
  bestFor: ['Best suited to (15+ characters)', '适用场景（至少 15 字符）', '適用情境（至少 15 字元）'],
  notFor: ['Not suited to (15+ characters)', '不适用场景（至少 15 字符）', '不適用情境（至少 15 字元）'],
  limitations: ['Key limitations (20+ characters)', '主要限制（至少 20 字符）', '主要限制（至少 20 字元）'],
  untested: [
    'Untested or unknown claims (10+ characters)',
    '未实测或未知项（至少 10 字符）',
    '未實測或未知項（至少 10 字元）',
  ],
  rightsStatement: [
    'Your rights to use the logo and screenshot (20+ characters)',
    '使用 Logo 和截图的授权说明（至少 20 字符）',
    '使用 Logo 和截圖的授權說明（至少 20 字元）',
  ],
  rightsSourceUrl: ['Public URL for media rights or authorization', '公开的素材授权网址', '公開的素材授權網址'],
  factConflict: ['Conflicting prices or claims (optional)', '定价或事实冲突（可选）', '定價或事實衝突（選填）'],
};
export function issueLabel(field: string, locale: string) {
  const names: Record<string, string[]> = {
    ...evidenceLabels,
    website: ['Product name', '产品名称', '產品名稱'],
    url: ['Website', '官网', '官網'],
    categoryId: ['Category', '分类', '分類'],
    description: ['English summary (80+ characters)', '英文摘要（至少 80 字符）', '英文摘要（至少 80 字元）'],
    detail: ['English details (160+ characters)', '英文详情（至少 160 字符）', '英文詳情（至少 160 字元）'],
    tags: ['Tags', '标签', '標籤'],
    pricing: ['Product pricing', '工具定价', '工具定價'],
    imageUrl: ['Logo', 'Logo', 'Logo'],
    thumbnailUrl: ['Screenshot', '产品截图', '產品截圖'],
    ownership: ['Website ownership', '官网归属', '官網歸屬'],
    cn: ['Simplified Chinese', '简体版本', '簡體版本'],
    tw: ['Traditional Chinese', '繁体版本', '繁體版本'],
    qa: ['Independent review', '独立审核', '獨立審核'],
    media: ['Images', '图片', '圖片'],
  };
  return (names[field] || ['Review', '核查', '核查'])[locale === 'tw' ? 2 : locale === 'cn' ? 1 : 0];
}

export function issueLabelForState(state: string, locale: string) {
  const labels: Record<string, string[]> = {
    draft: ['Draft', '草稿', '草稿'],
    needs_changes: ['Corrections needed', '请补充材料', '請補充資料'],
    review_hold: ['Pending verification', '有待核查项', '有待核對項目'],
    precheck_complete: ['Precheck complete, pending review', '预检完成，待独立审核', '預檢完成，待獨立審核'],
    withdrawn: ['Withdrawn', '已撤回', '已撤回'],
    archived: ['Expired', '已过期', '已過期'],
    duplicate: ['Duplicate', '重复记录', '重複記錄'],
    rejected: ['Rejected', '未通过', '未通過'],
  };
  return (labels[state] || labels.draft)[locale === 'tw' ? 2 : locale === 'cn' ? 1 : 0];
}

export function focusField(id: string) {
  const target = document.getElementById(id);
  const details = target?.closest('details');
  if (details) details.open = true;
  target?.scrollIntoView({ block: 'center' });
  target?.focus({ preventScroll: true });
}
