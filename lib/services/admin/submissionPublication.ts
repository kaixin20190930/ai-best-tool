import { publicationSourceEligible, publicationSourceEligibleSql } from '@/lib/services/submissionPolicy';
import { getPaidListingPublishGate } from '@/lib/services/toolQuality';

export const DEFAULT_SUBMISSION_REVIEW_SLA_HOURS = 120;

export function getSubmissionReviewSlaHours(features: unknown): number {
  const record = features && typeof features === 'object' ? (features as Record<string, unknown>) : {};
  const submission =
    record.submission && typeof record.submission === 'object' ? (record.submission as Record<string, unknown>) : {};
  const commercial =
    submission.commercial && typeof submission.commercial === 'object'
      ? (submission.commercial as Record<string, unknown>)
      : {};
  const value = commercial.targetReviewSlaHours;
  const hours =
    typeof value === 'number' || (typeof value === 'string' && /^[0-9]{1,3}$/.test(value)) ? Number(value) : NaN;
  return Number.isInteger(hours) && hours >= 1 && hours <= 720 ? hours : DEFAULT_SUBMISSION_REVIEW_SLA_HOURS;
}

export function getSubmissionOwnershipLabel(submittedBy: string | null, claimStatus: string | null): string {
  if (claimStatus === 'claimed') return 'Owner claimed';
  return submittedBy ? 'Submitter linked · Ownership unverified' : 'Ownership unverified';
}

export const submissionReviewSlaHoursSql = `CASE
  WHEN COALESCE(features->'submission'->'commercial'->>'targetReviewSlaHours', '') ~ '^[0-9]{1,3}$'
  THEN CASE
    WHEN (features->'submission'->'commercial'->>'targetReviewSlaHours')::int BETWEEN 1 AND 720
    THEN (features->'submission'->'commercial'->>'targetReviewSlaHours')::int
    ELSE ${DEFAULT_SUBMISSION_REVIEW_SLA_HOURS}
  END
  ELSE ${DEFAULT_SUBMISSION_REVIEW_SLA_HOURS}
END`;

type PublicationTool = Parameters<typeof getPaidListingPublishGate>[0] & {
  url?: string | null;
  features?: unknown;
  submitted_by?: unknown;
  created_at?: unknown;
};

export function isMonitorPaymentEligible(commercial: Record<string, unknown>): boolean {
  return commercial.plan === 'free' || (commercial.plan === 'standard_paid' && commercial.paymentConfirmed === true);
}

export function getMonitorPublicationBlockers(tool: PublicationTool): string[] {
  const blockers = [...getPaidListingPublishGate(tool).blockers];
  if (tool.pricing && !['free', 'freemium', 'paid'].includes(tool.pricing)) blockers.push('Pricing');
  if (tool.tags?.length && !tool.tags.some((tag) => typeof tag === 'string' && tag.trim())) blockers.push('Tags');
  try {
    const url = new URL(tool.url || '');
    if (!['http:', 'https:'].includes(url.protocol) || !url.hostname.includes('.')) {
      blockers.unshift('Website URL');
    }
  } catch {
    blockers.unshift('Website URL');
  }
  const features = tool.features && typeof tool.features === 'object' ? (tool.features as Record<string, unknown>) : {};
  const submission =
    features.submission && typeof features.submission === 'object'
      ? (features.submission as Record<string, unknown>)
      : {};
  const commercial =
    submission.commercial && typeof submission.commercial === 'object'
      ? (submission.commercial as Record<string, unknown>)
      : {};
  // Unknown is not free: ordinary monitor entries need explicit localized pricing context.
  // Paid listings still require the original complete pricing/payment gate.
  const decision =
    features.decision && typeof features.decision === 'object' ? (features.decision as Record<string, unknown>) : {};
  const summary =
    decision.pricingSummary && typeof decision.pricingSummary === 'object'
      ? (decision.pricingSummary as Record<string, unknown>)
      : {};
  const hasPricingContext = [summary.en, summary.cn || summary.zh, summary.tw].every(
    (value) => typeof value === 'string' && value.trim().length >= 20,
  );
  if (tool.pricing === null && commercial.plan !== 'standard_paid' && hasPricingContext) {
    const pricingBlocker = blockers.indexOf('Pricing');
    if (pricingBlocker !== -1) blockers.splice(pricingBlocker, 1);
  }
  if (!publicationSourceEligible(tool)) blockers.push('Submission source / publication policy');
  if (commercial.plan && !isMonitorPaymentEligible(commercial)) {
    blockers.push('Priority review payment');
  }
  return blockers;
}

export function buildReadyDraftMonitorPublishSql(
  evidenceReadyDraftSql: string,
  bridgeAudit = false,
  agentQaAudit = false,
): string {
  return `
    UPDATE tools
    SET status = 'published',
        page_quality_status = 'monitor',
        next_review_date = CASE
          WHEN next_review_date > CURRENT_DATE THEN next_review_date
          ELSE CURRENT_DATE + 30
        END,
        features = COALESCE(features, '{}'::jsonb) || jsonb_build_object(
          'submission',
          COALESCE(features->'submission', '{}'::jsonb) || jsonb_build_object(
            'review',
            COALESCE(features->'submission'->'review', '{}'::jsonb) || jsonb_build_object(
              'approvedAt', NOW()::text,
              'reviewer', $2::text,
              'publishMode', 'monitor_noindex'
              ${bridgeAudit ? ", 'qaReference', $3::text, 'preimageHash', $4::text, 'nextReviewDate', (CASE WHEN next_review_date > CURRENT_DATE THEN next_review_date ELSE CURRENT_DATE + 30 END)::text" : ''}
              ${agentQaAudit ? ", 'qaReportHash', $5::text, 'developmentActor', $6::text, 'qaReviewedAt', $7::text" : ''}
            )
          )
        ),
        updated_at = NOW()
    WHERE id::text = ANY($1::text[])
      AND ${evidenceReadyDraftSql}
      AND ${publicationSourceEligibleSql()}
    RETURNING name
  `;
}

export function getMonitorReviewDate(existing: string | null | undefined, proposed?: string | null): string {
  const today = new Date();
  const future = [existing, proposed].find(
    (value) => value && /^\d{4}-\d{2}-\d{2}$/.test(value) && new Date(`${value}T00:00:00Z`).getTime() > today.getTime(),
  );
  if (future) return future;
  today.setUTCDate(today.getUTCDate() + 30);
  return today.toISOString().slice(0, 10);
}

export function withMonitorPublicationReview(
  features: Record<string, unknown>,
  reviewer: string,
): Record<string, unknown> {
  const submission =
    features.submission && typeof features.submission === 'object'
      ? (features.submission as Record<string, unknown>)
      : {};
  const review =
    submission.review && typeof submission.review === 'object' ? (submission.review as Record<string, unknown>) : {};
  return {
    ...features,
    submission: {
      ...submission,
      review: { ...review, approvedAt: new Date().toISOString(), reviewer, publishMode: 'monitor_noindex' },
    },
  };
}
