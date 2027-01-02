import { submissionMaterialGaps, type SubmissionMaterials } from './submissionMaterials';
import { productIdentity } from './submissionPolicy';

export const PRECHECK_RULES_VERSION = 'submission-precheck-2026-12-15-v1';
export const PRECHECK_ENABLED = true,
  LISTING_INTENT_ENABLED = true;
export const PRECHECK_WINDOW_MS = 7 * 24 * 60 * 60 * 1000,
  PREVIEW_TTL_MS = 14 * 24 * 60 * 60 * 1000;
export type PrecheckState =
  | 'draft'
  | 'needs_changes'
  | 'duplicate'
  | 'rejected'
  | 'review_hold'
  | 'precheck_complete'
  | 'archived'
  | 'withdrawn';
export type LocalizedSubmission = {
  summary: string;
  detail: string;
  task: string;
  bestFor: string;
  notFor: string;
  limitations: string;
  pricingNotes: string;
  untested: string;
};
export interface PrecheckMaterials extends SubmissionMaterials {
  officialSources?: string;
  pricingSourceUrl?: string;
  pricingNotes?: string;
  aiFunction?: string;
  task?: string;
  bestFor?: string;
  notFor?: string;
  limitations?: string;
  untested?: string;
  rightsStatement?: string;
  rightsSourceUrl?: string;
  factConflict?: string;
  translations?: { cn?: Partial<LocalizedSubmission>; tw?: Partial<LocalizedSubmission> };
}
export type PrecheckIssue = { code: string; field: string; responsibility: 'submitter' | 'platform'; message: string };
export function precheckMaterialIssues(input: PrecheckMaterials): PrecheckIssue[] {
  const issues: PrecheckIssue[] = submissionMaterialGaps(input).map((message) => ({
    code: 'material_missing',
    field:
      (
        {
          'Website URL': 'url',
          'Product name': 'website',
          Category: 'categoryId',
          Pricing: 'pricing',
          Tags: 'tags',
          Logo: 'imageUrl',
          Screenshot: 'thumbnailUrl',
        } as Record<string, string>
      )[message] ||
      (message.startsWith('Summary') ? 'description' : message.startsWith('Details') ? 'detail' : 'materials'),
    responsibility: 'submitter',
    message,
  }));
  for (const [field, minWords] of [
    ['description', 6],
    ['detail', 10],
  ] as const) {
    const text = (input[field] || '').trim();
    const words = new Set(text.toLowerCase().match(/[a-z]{2,}/g) || []);
    if (
      text &&
      ((text.match(/[a-z]/gi) || []).length < 30 ||
        (/[\u3400-\u9fff]/.test(text) && (text.match(/[\u3400-\u9fff]/g) || []).length / text.length > 0.2))
    )
      issues.push({
        code: 'english_required',
        field,
        responsibility: 'submitter',
        message: `Provide actual English ${field}; translated previews have separate fields.`,
      });
    else if (text && (words.size < minWords || /(.)\1{12}/.test(text)))
      issues.push({
        code: 'meaningless_text',
        field,
        responsibility: 'submitter',
        message: `Provide product-specific ${field}, not repeated filler.`,
      });
  }
  const required: Array<[keyof PrecheckMaterials, number]> = [
    ['officialSources', 10],
    ['pricingSourceUrl', 8],
    ['pricingNotes', 15],
    ['aiFunction', 20],
    ['task', 15],
    ['bestFor', 15],
    ['notFor', 15],
    ['limitations', 20],
    ['untested', 10],
    ['rightsStatement', 20],
    ['rightsSourceUrl', 8],
  ];
  for (const [field, min] of required)
    if (typeof input[field] !== 'string' || String(input[field]).trim().length < min)
      issues.push({
        code: 'evidence_missing',
        field,
        responsibility: 'submitter',
        message: `Provide ${field} with traceable product-specific information.`,
      });
  const sources = (input.officialSources || '')
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean);
  if (
    new Set(
      sources.map((value) => {
        try {
          return productIdentity(value);
        } catch {
          return value;
        }
      }),
    ).size < 2
  )
    issues.push({
      code: 'two_official_sources_required',
      field: 'officialSources',
      responsibility: 'submitter',
      message: 'Provide two complementary official source pages, not duplicate URLs.',
    });
  if (sources.length > 4)
    issues.push({
      code: 'source_limit',
      field: 'officialSources',
      responsibility: 'submitter',
      message: 'Use two to four complementary official sources.',
    });
  for (const [field, url] of [
    ...sources.map((url) => ['officialSources', url]),
    ['pricingSourceUrl', input.pricingSourceUrl || ''],
    ['rightsSourceUrl', input.rightsSourceUrl || ''],
  ]) {
    try {
      const parsed = new URL(url);
      if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) throw Error();
    } catch {
      issues.push({
        code: 'invalid_source_url',
        field,
        responsibility: 'submitter',
        message: `${field} requires an absolute credential-free HTTP(S) URL.`,
      });
    }
  }
  for (const field of [
    'aiFunction',
    'task',
    'bestFor',
    'notFor',
    'limitations',
    'pricingNotes',
    'rightsStatement',
  ] as const)
    if (/coming soon|placeholder|lorem ipsum|待补|待审核/i.test(input[field] || ''))
      issues.push({
        code: 'placeholder',
        field,
        responsibility: 'submitter',
        message: `Replace placeholder text in ${field}.`,
      });
  return issues;
}
export function translationIssues(input: PrecheckMaterials): PrecheckIssue[] {
  const issues: PrecheckIssue[] = [];
  for (const locale of ['cn', 'tw'] as const) {
    const text = input.translations?.[locale];
    if (
      !text ||
      (`${text.summary || ''}${text.detail || ''}`.match(/[\u3400-\u9fff]/g) || []).length /
        Math.max(1, `${text.summary || ''}${text.detail || ''}`.length) <
        0.25 ||
      Object.entries({
        summary: 40,
        detail: 80,
        task: 5,
        bestFor: 5,
        notFor: 5,
        limitations: 8,
        pricingNotes: 8,
        untested: 5,
      }).some(([field, min]) => String(text[field as keyof LocalizedSubmission] || '').trim().length < min)
    )
      issues.push({
        code: 'translation_pending',
        field: locale,
        responsibility: 'platform',
        message: `Actual ${locale.toUpperCase()} content is incomplete. No English fallback is counted as a translation.`,
      });
  }
  return issues;
}
export function currentFeedback(p: any, now = Date.now()) {
  const review = p?.feedback;
  if (
    !review ||
    p.state !== 'precheck_complete' ||
    !(Date.parse(p.expiresAt) > now) ||
    review.expiresAt !== p.expiresAt ||
    review.checkedAt !== p.checkedAt ||
    review.rulesVersion !== PRECHECK_RULES_VERSION ||
    p.rulesVersion !== review.rulesVersion ||
    review.snapshotHash !== p.snapshotHash ||
    p.result?.snapshotHash !== p.snapshotHash ||
    p.result?.rulesVersion !== p.rulesVersion ||
    p.result?.checkedAt !== p.checkedAt
  )
    return undefined;
  return review;
}
export function effectivePrecheckState(precheck: any, now = Date.now()): PrecheckState {
  if (precheck?.state === 'withdrawn') return 'withdrawn';
  if (precheck?.expiresAt && Date.parse(precheck.expiresAt) <= now) return 'archived';
  if (currentFeedback(precheck, now)?.outcome === 'needs_changes') return 'needs_changes';
  return precheck?.state || 'draft';
}
export const INTENT_DISCLOSURE =
  'P1 price-interest preview only: proposed one-time USD $9 for one qualified EN/CN/TW directory listing and official-site entry. Publishing is not open, this is not a valid quote or checkout approval, and no payment or email subscription is created. No featured placement, indexing, ranking, dofollow, traffic or 24-hour/automatic-refund promise. Existing paid orders remain under their original terms; overdue paid orders are handled manually by the owner.';
