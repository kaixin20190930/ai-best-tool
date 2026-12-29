import type { TaskPageEvidence, TaskPageModel } from './taskPageReadModel';

const sourceLabels: Record<string, [string, string]> = {
  'https://otter.ai/pricing': ['Basic plan allowances', 'Basic 套餐额度'],
  'https://help.fathom.video/en/articles/5290881': ['Free and Premium summary limits', '免费与 Premium 摘要限制'],
  'https://fathom.video/pricing': ['Summary and action-item plans', '摘要与行动项套餐'],
  'https://help.otter.ai/hc/en-us/articles/360047538094-Conversation-import-and-app-limits-on-the-Basic-free-plan': [
    'Basic transcription and history limits',
    'Basic 转录与历史记录限制',
  ],
  'https://help.otter.ai/hc/en-us/articles/9156381229079-Meeting-Summary-Overview': [
    'Summary emails and sharing setup',
    '摘要邮件与共享设置',
  ],
  'https://guide.fireflies.ai/articles/4027724828-learn-about-the-fireflies-free-plan': [
    'Free auto-join, credits and storage',
    '免费自动入会、额度与存储',
  ],
  'https://fireflies.ai/pricing': ['Summary and download plans', '摘要与下载套餐'],
};

// Exact URL grouping retains every distinct verification window; no date is refreshed or inferred.
export function meetingNotesSources(evidence: TaskPageEvidence[], chinese: boolean) {
  const groups = new Map<string, { sourceUrl: string; label: string; windows: TaskPageEvidence[] }>();
  evidence.forEach((entry) => {
    const group = groups.get(entry.sourceUrl) || {
      sourceUrl: entry.sourceUrl,
      label: sourceLabels[entry.sourceUrl]?.[chinese ? 1 : 0] || new URL(entry.sourceUrl).hostname,
      windows: [],
    };
    if (
      !group.windows.some(
        (window) => window.verifiedAt === entry.verifiedAt && window.reviewDueAt === entry.reviewDueAt,
      )
    ) {
      group.windows.push(entry);
    }
    groups.set(entry.sourceUrl, group);
  });
  return Array.from(groups.values());
}

export function meetingNotesConstraints(model: TaskPageModel, chinese: boolean): string[] {
  const urls = new Set(model.tools.flatMap((tool) => tool.evidence.map((item) => item.sourceUrl)));
  const checks: [string, string, string][] = [
    [
      'https://help.fathom.video/en/articles/5290881',
      'Fathom Free offers preset templates for the first five calls each month. After that, only General/Enhanced remains. The individual Premium plan lists AI action items.',
      'Fathom 免费版每月前 5 场可用预设模板，之后只提供 General/Enhanced。个人 Premium 套餐列有 AI 行动项。',
    ],
    [
      'https://otter.ai/pricing',
      'Otter Basic lists 30 minutes per conversation and access to the 25 most recent conversations. Check both limits for long meetings.',
      'Otter Basic 列明每段转录 30 分钟，可查看最近 25 段对话。长会或需要回查时请先核对。',
    ],
    [
      'https://guide.fireflies.ai/articles/4027724828-learn-about-the-fireflies-free-plan',
      'Fireflies Free includes 400 minutes of storage shared by the team. Transcript downloads require a paid plan.',
      'Fireflies 免费版每个团队共享 400 分钟存储空间。下载转录文件需要付费套餐。',
    ],
    [
      'https://help.otter.ai/hc/en-us/articles/9156381229079-Meeting-Summary-Overview',
      'For Otter summary emails, record in Otter, sync the calendar event and check which guests can receive notes.',
      '如需 Otter 摘要邮件，先用 Otter 录制并同步日历事件，再确认与日历来宾共享的范围。',
    ],
  ];
  return checks.filter(([url]) => urls.has(url)).map((row) => row[chinese ? 2 : 1]);
}
