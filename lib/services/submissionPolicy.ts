/** P0 compatibility boundary, not the deployment timestamp. New markers always win. */
export const SUBMISSION_POLICY_VERSION = 'owner-draft-2026-12-15';
export const LEGACY_SUBMISSION_CUTOFF = '2026-12-15T06:00:00.000Z';
// The trial records revocable interest only. Never reuse the legacy paid-review product.
export const STANDARD_LISTING = { plan: 'listing_once', amountCents: 900, currency: 'USD' } as const;
export const NEW_LISTING_SALES_ENABLED = false;
export const NEW_FEATURED_SALES_ENABLED = false;
export const record = (value: unknown): Record<string, any> =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, any>) : {};
export function productIdentity(value: string): string {
  const url = new URL(value);
  if (url.username || url.password) throw new Error('Website URLs cannot include credentials');
  if (!['https:', 'http:'].includes(url.protocol)) throw new Error('Use an HTTP(S) website URL');
  return url.host.toLowerCase().replace(/^www\./, '') + url.pathname.replace(/\/+$/, '');
}
export function hasReviewPayment(commercial: Record<string, unknown>): boolean {
  return commercial.plan === 'standard_paid' && commercial.paymentConfirmed === true;
}
export function hasFeaturedPayment(commercial: Record<string, unknown>): boolean {
  return (
    commercial.featuredPaymentConfirmed === true &&
    typeof commercial.featuredTransactionId === 'string' &&
    commercial.featuredTransactionId.length > 0
  );
}
export function publicationSourceEligible(tool: {
  features?: unknown;
  submitted_by?: unknown;
  created_at?: unknown;
}): boolean {
  const features = record(tool.features),
    submission = record(features.submission),
    commercial = record(submission.commercial);
  const source = record(features.publicationSource);
  const userOrigin = Boolean(tool.submitted_by || submission.submittedByEmail || submission.source === 'user');
  if (userOrigin) {
    if ('policyVersion' in submission || features.publicationSource !== undefined || 'source' in submission)
      return false;
    if (!['free', 'standard_paid'].includes(commercial.plan)) return false;
    const created = new Date(String(tool.created_at || '')).getTime();
    const requested = new Date(String(commercial.requestedAt || tool.created_at || '')).getTime();
    return (
      created < Date.parse(LEGACY_SUBMISSION_CUTOFF) &&
      requested < Date.parse(LEGACY_SUBMISSION_CUTOFF) &&
      (commercial.plan === 'free' || hasReviewPayment(commercial))
    );
  }
  if ('policyVersion' in submission || 'source' in submission) return false;
  if (
    Object.keys(commercial).length &&
    (!['free', 'standard_paid'].includes(commercial.plan) ||
      (commercial.plan === 'standard_paid' && !hasReviewPayment(commercial)))
  )
    return false;
  const legacy = new Date(String(tool.created_at || '')).getTime() < Date.parse(LEGACY_SUBMISSION_CUTOFF);
  if (features.publicationSource !== undefined && !source.type) return false;
  if (source.type)
    return (
      source.type === 'independent_editorial' &&
      source.policyVersion === SUBMISSION_POLICY_VERSION &&
      Boolean(source.candidateId && source.independenceCheckedAt)
    );
  return legacy && Boolean(features.editorial || features.collection || features.evidence);
}
export function entityIdentitySql(url: string): string {
  const raw = `regexp_replace(split_part(split_part(COALESCE(${url}, ''), '?', 1), '#', 1), '^https?://', '', 'i')`;
  const host = `regexp_replace(lower(regexp_replace(split_part(${raw}, '/', 1), '^.*@', '')), '^www[.]', '')`;
  const authority = `CASE WHEN ${url} ~* '^https://' THEN regexp_replace(${host}, ':443$', '') WHEN ${url} ~* '^http://' THEN regexp_replace(${host}, ':80$', '') ELSE ${host} END`;
  return `((${authority}) || regexp_replace(COALESCE(substring(${raw} from '/.*$'), ''), '/+$', ''))`;
}
/** Same policy in every batch / internal bridge; table alias must be a trusted constant. */
export function publicationSourceEligibleSql(alias = 'tools'): string {
  const f = `${alias}.features`,
    c = `${f} #>> '{submission,commercial,plan}'`;
  const user = `COALESCE((${alias}.submitted_by IS NOT NULL OR NULLIF(${f} #>> '{submission,submittedByEmail}', '') IS NOT NULL OR ${f} #>> '{submission,source}' = 'user'), false)`;
  const legacy = `${alias}.created_at < '${LEGACY_SUBMISSION_CUTOFF}'::timestamptz`;
  const marker = `(NOT (COALESCE(${f}->'submission','{}'::jsonb) ? 'policyVersion') AND NOT (COALESCE(${f}->'submission','{}'::jsonb) ? 'source'))`;
  const base = `CASE WHEN ${user} THEN
    ${marker} AND ${f}->'publicationSource' IS NULL AND ${legacy}
    AND CASE WHEN ${f} #>> '{submission,commercial,requestedAt}' IS NULL THEN ${legacy}
      WHEN ${f} #>> '{submission,commercial,requestedAt}' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}[T ][0-9:.]+(Z|[+-][0-9:]+)$' THEN (${f} #>> '{submission,commercial,requestedAt}')::timestamptz < '${LEGACY_SUBMISSION_CUTOFF}'::timestamptz ELSE false END
    AND (${c} = 'free' OR (${c} = 'standard_paid' AND ${f} #> '{submission,commercial,paymentConfirmed}' = 'true'::jsonb))
    ELSE ${marker} AND (${c} IS NULL OR ${c} = 'free' OR (${c} = 'standard_paid' AND ${f} #> '{submission,commercial,paymentConfirmed}' = 'true'::jsonb)) AND (
      (${f} #>> '{publicationSource,type}' = 'independent_editorial' AND ${f} #>> '{publicationSource,policyVersion}' = '${SUBMISSION_POLICY_VERSION}' AND NULLIF(${f} #>> '{publicationSource,candidateId}', '') IS NOT NULL AND NULLIF(${f} #>> '{publicationSource,independenceCheckedAt}', '') IS NOT NULL)
      OR (${f}->'publicationSource' IS NULL AND ${legacy} AND (${f} ? 'editorial' OR ${f} ? 'collection' OR ${f} ? 'evidence'))
    ) END`;
  // Earlier independent catalog records remain independent. Later editorial copies cannot wash a user record.
  return `COALESCE((${base}), false) AND NOT EXISTS (SELECT 1 FROM tools origin WHERE origin.id <> ${alias}.id
    AND (origin.submitted_by IS NOT NULL OR NULLIF(origin.features #>> '{submission,submittedByEmail}', '') IS NOT NULL)
    AND (${entityIdentitySql('origin.url')} = ${entityIdentitySql(`${alias}.url`)} OR ${entityIdentitySql("origin.features #>> '{indexIdentity,officialUrl}'")} = ${entityIdentitySql(`${alias}.url`)} OR ${entityIdentitySql('origin.url')} = ${entityIdentitySql(`${f} #>> '{indexIdentity,officialUrl}'`)} OR origin.id::text = ${f} #>> '{publicationSource,linkedToolId}' OR EXISTS (SELECT 1 FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(origin.features #> '{indexIdentity,aliases}')='array' THEN origin.features #> '{indexIdentity,aliases}' ELSE '[]'::jsonb END) origin_alias WHERE ${entityIdentitySql('origin_alias')} = ${entityIdentitySql(`${alias}.url`)}))
    AND COALESCE(NULLIF(${f} #>> '{publicationSource,candidateCreatedAt}', '')::timestamptz, ${alias}.created_at) >= origin.created_at
    AND NOT (${user}) )`;
}
export async function assertIndependentEditorial(
  client: { query: (...args: any[]) => Promise<any> },
  urls: string[],
  candidateCreatedAt: unknown,
): Promise<void> {
  const identities = Array.from(new Set(urls.filter(Boolean).map(productIdentity)));
  const conflicts = await client.query(
    `SELECT id FROM tools WHERE (submitted_by IS NOT NULL OR NULLIF(features #>> '{submission,submittedByEmail}', '') IS NOT NULL)
    AND (${entityIdentitySql('url')} = ANY($1::text[]) OR ${entityIdentitySql("features #>> '{indexIdentity,officialUrl}'")} = ANY($1::text[]) OR EXISTS (SELECT 1 FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(features #> '{indexIdentity,aliases}')='array' THEN features #> '{indexIdentity,aliases}' ELSE '[]'::jsonb END) origin_alias WHERE ${entityIdentitySql('origin_alias')} = ANY($1::text[]))) AND created_at <= $2::timestamptz LIMIT 1`,
    [identities, candidateCreatedAt],
  );
  if (conflicts.rows.length)
    throw new Error('User-origin product cannot be repackaged as independent editorial; resume the original record.');
}
