import { createHash, randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';

import { SafeFetchError } from './intelligence/safeFetch';
import {
  entityIdentitySql,
  productIdentity,
  record,
  STANDARD_LISTING,
  SUBMISSION_POLICY_VERSION,
} from './submissionPolicy';
import { fetchSubmissionResource, type SubmissionResource } from './submissionPrecheckFetch';
import {
  currentFeedback,
  effectivePrecheckState,
  PRECHECK_RULES_VERSION,
  PRECHECK_WINDOW_MS,
  precheckMaterialIssues,
  PREVIEW_TTL_MS,
  translationIssues,
  type PrecheckMaterials,
} from './submissionPrecheckRules';

export class PrecheckPolicyError extends Error {
  constructor(
    message: string,
    public code: string,
    public nextAt?: string,
  ) {
    super(message);
  }
}
export const ENTITY_CLAIM_KEY = 'submission-entity-claim-v1';
export const accountLockSql = 'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))';
export function isNewUserSubmission(row: any): boolean {
  return (
    record(record(row.features).submission).source === 'user' &&
    record(record(row.features).submission).policyVersion === SUBMISSION_POLICY_VERSION
  );
}
const strings = [
  'officialSources',
  'pricingSourceUrl',
  'pricingNotes',
  'aiFunction',
  'task',
  'bestFor',
  'notFor',
  'limitations',
  'untested',
  'rightsStatement',
  'rightsSourceUrl',
  'factConflict',
] as const;
export function normalizePrecheckInput(input: PrecheckMaterials): Record<string, any> {
  const extra: Record<string, any> = {};
  for (const key of strings) {
    const value = input[key];
    if (value !== undefined && typeof value !== 'string') throw new Error(`Invalid ${key}`);
    if ((value || '').length > 4000) throw new Error(`${key} is too long`);
    extra[key] = (value || '').trim();
  }
  extra.translations = {};
  for (const locale of ['cn', 'tw'] as const) {
    const source = input.translations?.[locale] || {};
    extra.translations[locale] = {};
    for (const key of [
      'summary',
      'detail',
      'task',
      'bestFor',
      'notFor',
      'limitations',
      'pricingNotes',
      'untested',
    ] as const) {
      const value = source[key];
      if (
        (value !== undefined && typeof value !== 'string') ||
        (value || '').length > (key === 'detail' ? 20000 : 4000)
      )
        throw new Error(`Invalid ${locale} ${key}`);
      extra.translations[locale][key] = (value || '').trim();
    }
  }
  return extra;
}
const stable = (value: any): any =>
  Array.isArray(value)
    ? value.map(stable)
    : value && typeof value === 'object'
      ? Object.fromEntries(
          Object.keys(value)
            .sort()
            .map((key) => [key, stable(value[key])]),
        )
      : value;
export function snapshotHash(input: PrecheckMaterials): string {
  return createHash('sha256')
    .update(JSON.stringify(stable(input)))
    .digest('hex');
}
export function precheckMaterialsFromRow(row: any): PrecheckMaterials {
  const submission = record(record(row.features).submission),
    extra = record(record(submission.materials).input);
  const text = (value: any) => (typeof value === 'string' ? value : String(record(value).en || ''));
  return {
    website: text(row.title),
    url: row.url,
    description: text(row.content),
    detail: text(row.detail),
    categoryId: row.category_id || '',
    tags: (row.tags || []).join(', '),
    pricing: row.pricing || '',
    imageUrl: row.image_url || '',
    thumbnailUrl: row.thumbnail_url || '',
    ...normalizePrecheckInput(extra as PrecheckMaterials),
  };
}
// Local hints only. Reading a saved draft never starts a remote check or renews its preview.
export function draftMissingFields(row: any): string[] {
  if (row.status !== 'draft' || !isNewUserSubmission(row)) return [];
  const p = row.features.submission.precheck;
  if (!p || effectivePrecheckState(p) !== 'draft') return [];
  return Array.from(new Set(precheckMaterialIssues(precheckMaterialsFromRow(row)).map((issue) => issue.field)));
}
function event(p: any, kind: string, now: string, detail: Record<string, unknown> = {}) {
  if (
    kind === 'precheck_limited' &&
    (p.events || []).some(
      (entry: any) =>
        entry.kind === kind &&
        entry.snapshotHash === p.snapshotHash &&
        entry.code === detail.code &&
        entry.nextAt === detail.nextAt,
    )
  )
    return;
  p.events = [
    ...(p.events || []),
    {
      key: createHash('sha256')
        .update(`${kind}:${p.snapshotHash}:${now}:${JSON.stringify(detail)}`)
        .digest('hex'),
      kind,
      at: now,
      policyVersion: SUBMISSION_POLICY_VERSION,
      rulesVersion: PRECHECK_RULES_VERSION,
      snapshotHash: p.snapshotHash,
      role: ['remote_completed', 'platform_failure', 'local_check'].includes(kind) ? 'platform' : 'user',
      trigger: 'user',
      ...detail,
    },
  ].slice(-100);
}
export async function assertDraftCapacity(
  client: Pick<PoolClient, 'query'>,
  userId: string,
  exceptId?: string,
  now = Date.now(),
): Promise<void> {
  const result = await client.query(
    `SELECT id,features,created_at,status FROM tools WHERE submitted_by=$1 AND features #>> '{submission,source}'='user' AND features #>> '{submission,policyVersion}'=$2 AND status IN ('draft','pending','rejected')`,
    [userId, SUBMISSION_POLICY_VERSION],
  );
  const active = result.rows.filter(
    (row) =>
      row.id !== exceptId &&
      !['withdrawn', 'archived', 'rejected', 'duplicate'].includes(
        effectivePrecheckState(
          {
            ...record(record(record(row.features).submission).precheck),
            expiresAt:
              record(record(record(row.features).submission).precheck).expiresAt ||
              new Date(new Date(row.created_at).getTime() + PREVIEW_TTL_MS).toISOString(),
          },
          now,
        ),
      ),
  );
  if (active.length >= 2) {
    const next = active
      .map(
        (row) =>
          record(record(record(row.features).submission).precheck).expiresAt ||
          new Date(new Date(row.created_at).getTime() + PREVIEW_TTL_MS).toISOString(),
      )
      .sort()[0];
    throw new PrecheckPolicyError(
      `At most two unfinished new-product drafts. Resume or withdraw an original draft. Next expiry: ${next}`,
      'draft_limit',
      next,
    );
  }
}
export async function findEntityConflict(
  client: Pick<PoolClient, 'query'>,
  rowId: string | undefined,
  urls: string[],
): Promise<boolean> {
  const identities = Array.from(new Set(urls.filter(Boolean).map(productIdentity)));
  const tools = await client.query(
    `SELECT id FROM tools WHERE ($2::text IS NULL OR id::text<>$2) AND (
 ${entityIdentitySql('url')}=ANY($1::text[]) OR ${entityIdentitySql("features #>> '{indexIdentity,officialUrl}'")}=ANY($1::text[]) OR ${entityIdentitySql("features #>> '{collection,canonicalUrl}'")}=ANY($1::text[]) OR
 EXISTS (SELECT 1 FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(features #> '{submission,precheck,entityAliases}')='array' THEN features #> '{submission,precheck,entityAliases}' ELSE '[]'::jsonb END) alias WHERE ${entityIdentitySql('alias')}=ANY($1::text[])) OR
 EXISTS (SELECT 1 FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(features #> '{indexIdentity,aliases}')='array' THEN features #> '{indexIdentity,aliases}' ELSE '[]'::jsonb END) alias WHERE ${entityIdentitySql('alias')}=ANY($1::text[]))) LIMIT 1`,
    [identities, rowId || null],
  );
  if (tools.rows.length) return true;
  const candidates = await client.query(
    `SELECT id FROM collection_candidates WHERE (tool_id IS NULL OR $2::text IS NULL OR tool_id::text<>$2) AND status<>'rejected' AND (
 ${entityIdentitySql('normalized_url')}=ANY($1::text[]) OR ${entityIdentitySql("raw_payload #>> '{ops2Selection,officialUrl}'")}=ANY($1::text[]) OR ${entityIdentitySql("raw_payload #>> '{detailMetadata,canonicalUrl}'")}=ANY($1::text[]) OR
 EXISTS (SELECT 1 FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(raw_payload->'aliases')='array' THEN raw_payload->'aliases' ELSE '[]'::jsonb END) alias WHERE ${entityIdentitySql('alias')}=ANY($1::text[]))) LIMIT 1`,
    [identities, rowId || null],
  );
  return Boolean(candidates.rows.length);
}
export function preparePrecheckSave(
  existing: any,
  materials: PrecheckMaterials,
  now = new Date().toISOString(),
  flow?: { attempt?: string; login?: string },
): any {
  const previous = record(record(record(existing?.features).submission).precheck),
    hash = snapshotHash(materials);
  if (
    previous.snapshotHash === hash &&
    previous.rulesVersion === PRECHECK_RULES_VERSION &&
    !['archived', 'withdrawn'].includes(effectivePrecheckState(previous))
  )
    return previous;
  const state = {
    ...previous,
    rulesVersion: PRECHECK_RULES_VERSION,
    snapshotHash: hash,
    websiteUrl: materials.url,
    state: 'draft',
    ownershipChallenge: previous.ownershipChallenge || `aibesttool:${randomUUID()}`,
    createdAt: previous.createdAt || now,
    expiresAt: new Date(Date.parse(now) + PREVIEW_TTL_MS).toISOString(),
    result: undefined,
    checkedAt: undefined,
    feedback: undefined,
    intent: previous.intent ? { ...previous.intent, active: false, invalidatedAt: now } : undefined,
    history: [
      ...(previous.history || []),
      ...(previous.snapshotHash
        ? [{ snapshotHash: previous.snapshotHash, state: previous.state, at: previous.checkedAt || now }]
        : []),
    ].slice(-20),
  };
  const attemptKey = (s?: string) =>
    typeof s === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(s)
      ? createHash('sha256')
          .update('check:' + s)
          .digest('hex')
      : undefined;
  event(state, 'draft_saved', now, { attempt: attemptKey(flow?.attempt), loginAttempt: attemptKey(flow?.login) });
  return state;
}
export function precheckView(p: any, now = Date.now()): any {
  p = record(p);
  const feedback = currentFeedback(p, now);
  return {
    ...p,
    state: effectivePrecheckState(p, now),
    feedback,
    result: feedback
      ? { ...p.result, holds: p.result.holds.filter((x: any) => x.code !== 'independent_qa_pending') }
      : p.result,
    canCancelInterest: Boolean(p.intent?.active && p.intent.snapshotHash === p.snapshotHash),
    intent: p.intent
      ? {
          ...p.intent,
          active: Boolean(
            p.intent.active &&
              !p.intent.requiresReconfirmation &&
              p.intent.rulesVersion === PRECHECK_RULES_VERSION &&
              p.intent.snapshotHash === p.snapshotHash &&
              effectivePrecheckState(p, now) === 'precheck_complete',
          ),
        }
      : undefined,
    publicationApproved: false,
    checkoutEnabled: false,
  };
}
function usage(p: any, now: number): any[] {
  return (p.usage || [])
    .filter((entry: any) => Date.parse(entry.at) > now - PRECHECK_WINDOW_MS)
    .sort((left: any, right: any) => Date.parse(left.at) - Date.parse(right.at));
}
async function saveState(client: PoolClient, row: any, p: any) {
  const features: Record<string, any> = {
    ...record(row.features),
    submission: { ...record(record(row.features).submission), precheck: p },
  };
  // Feed accepted observed aliases to the existing publication/enqueue policy consumer too.
  if (isNewUserSubmission(row) && Array.isArray(p.entityAliases) && p.entityAliases.length) {
    const identity = record(features.indexIdentity);
    features.indexIdentity = {
      ...identity,
      aliases: Array.from(
        new Set(
          [...(Array.isArray(identity.aliases) ? identity.aliases : []), ...p.entityAliases].filter(
            (value) => typeof value === 'string',
          ),
        ),
      ),
    };
  }
  await client.query('UPDATE tools SET features=$2,updated_at=NOW() WHERE id=$1', [row.id, JSON.stringify(features)]);
  row.features = features;
}
export async function runOwnedPrecheck(
  client: PoolClient,
  user: { id: string; email?: string },
  toolId: string,
  expectedHash: string,
  requestId: string,
  fetcher = fetchSubmissionResource,
): Promise<any> {
  const now = Date.now(),
    at = new Date(now).toISOString();
  let audit: { row: any; p: any } | undefined;
  await client.query('BEGIN');
  try {
    await client.query(accountLockSql, [`submission-account:${user.id}`]);
    const initial = await client.query('SELECT * FROM tools WHERE id=$1 AND submitted_by=$2', [toolId, user.id]);
    if (!initial.rows.length) throw new Error('Original submission unavailable.');
    await client.query(accountLockSql, [`tool-submission:${productIdentity(initial.rows[0].url)}`]);
    const locked = await client.query('SELECT * FROM tools WHERE id=$1 AND submitted_by=$2 FOR UPDATE', [
      toolId,
      user.id,
    ]);
    const row = locked.rows[0];
    if (!row || !['draft', 'pending', 'rejected'].includes(row.status))
      throw new Error('This original record is not editable.');
    const materials = precheckMaterialsFromRow(row),
      p = record(record(record(row.features).submission).precheck);
    audit = { row, p };
    if (!expectedHash || p.snapshotHash !== expectedHash || snapshotHash(materials) !== expectedHash)
      throw new Error('Snapshot changed. Save the original draft and precheck its current version.');
    if (['archived', 'withdrawn'].includes(effectivePrecheckState(p, now)))
      throw new Error(
        'This preview is archived or withdrawn. Save the original record to start a new material version.',
      );
    if (currentFeedback(p)) {
      // The saved verdict stays attached until materials change. No new remote attempt on replay.
      await client.query('COMMIT');
      return precheckView(p);
    }
    const prior = [...(p.requests || []), ...(p.usage || [])].find(
      (item: any) => (item.id || item.requestId) === requestId,
    );
    if (prior) {
      if (prior.snapshotHash !== expectedHash)
        throw new Error('A precheck request key cannot be reused for a different snapshot.');
      await client.query('COMMIT');
      return precheckView(p);
    }
    if (!/^[a-f0-9-]{36}$/i.test(requestId)) throw new Error('A valid precheck request key is required.');
    const attempt = createHash('sha256')
      .update('check:' + requestId)
      .digest('hex');
    event(p, 'check_received', at, { attempt });
    let issues = precheckMaterialIssues(materials),
      holds = translationIssues(materials),
      state = 'needs_changes',
      evidence: SubmissionResource[] = [],
      charged = false,
      platformFailure = false;
    const evidenceKey = snapshotHash({
      officialSources: Array.from(
        new Set(
          (materials.officialSources || '')
            .split(/\r?\n/)
            .filter(Boolean)
            .map((url) => {
              try {
                return productIdentity(url);
              } catch {
                return url;
              }
            }),
        ),
      )
        .sort()
        .join('\n'),
      pricingSourceUrl: materials.pricingSourceUrl,
      rightsSourceUrl: materials.rightsSourceUrl,
    } as PrecheckMaterials);
    const reject = p.lastRejection && !p.lastRejection.resolvedAt ? p.lastRejection : undefined;
    if (reject?.snapshotHash === expectedHash)
      throw new Error('This rejected version cannot be rechecked without new source evidence on a changed snapshot.');
    if (reject && reject.snapshotHash !== expectedHash && reject.evidenceKey === evidenceKey)
      throw new Error(
        'A rejected version needs new source evidence before an appeal; rewriting prose alone does not reopen it.',
      );
    if (
      reject &&
      reject.snapshotHash !== expectedHash &&
      (p.appeals || []).some(
        (item: any) => item.rejection === reject.snapshotHash && Date.parse(item.at) > now - PRECHECK_WINDOW_MS,
      )
    )
      throw new Error(
        'One appeal per rejected version in seven days. Wait or provide the next necessary evidence at the shown review boundary.',
      );
    if (materials.factConflict?.trim())
      holds.push({
        code: 'fact_conflict',
        field: 'factConflict',
        responsibility: 'platform',
        message: 'Declared conflicting facts need independent review; no publication or checkout approval.',
      });
    if (await findEntityConflict(client, row.id, [row.url])) {
      state = 'duplicate';
      issues = [
        {
          code: 'duplicate',
          field: 'url',
          responsibility: 'submitter',
          message:
            'This entity already has a listing, original record, or editorial candidate. Claim/correct the existing product; private record details are not disclosed.',
        },
      ];
    } else if (!issues.length && holds.every((item) => item.code === 'translation_pending')) {
      if (isNewUserSubmission(row)) {
        const own = await client.query(
          `SELECT features FROM tools WHERE submitted_by=$1 AND features #>> '{submission,policyVersion}'=$2`,
          [user.id, SUBMISSION_POLICY_VERSION],
        );
        const all = own.rows.flatMap((item) => usage(record(record(record(item.features).submission).precheck), now));
        const products = Array.from(new Set(all.map((item) => item.entity)));
        if (!products.includes(productIdentity(row.url)) && products.length >= 2) {
          const lastByEntity = new Map<string, number>();
          for (const item of all)
            lastByEntity.set(item.entity, Math.max(lastByEntity.get(item.entity) || 0, Date.parse(item.at)));
          const nextAt = new Date(Math.min(...Array.from(lastByEntity.values())) + PRECHECK_WINDOW_MS).toISOString();
          throw new PrecheckPolicyError(
            `Two new-product prechecks in rolling seven days. Next available: ${nextAt}`,
            'product_precheck_limit',
            nextAt,
          );
        }
        const attempts = usage(p, now);
        if (attempts.length >= 3) {
          const nextAt = new Date(Date.parse(attempts[0].at) + PRECHECK_WINDOW_MS).toISOString();
          throw new PrecheckPolicyError(
            `Three remote rechecks per entity in rolling seven days. Next available: ${nextAt}`,
            'entity_recheck_limit',
            nextAt,
          );
        }
      }
      if (p.platformRetryAt && Date.parse(p.platformRetryAt) > now)
        throw new PrecheckPolicyError(
          `Platform retry available: ${p.platformRetryAt}`,
          'platform_retry',
          p.platformRetryAt,
        );
      try {
        const sources = Array.from(
          new Set(
            (materials.officialSources || '')
              .split(/\r?\n/)
              .map((x) => x.trim())
              .filter(Boolean),
          ),
        );
        if (sources.length > 4) throw new Error('Use two to four complementary official sources.');
        const verificationUrl = new URL(
          '.well-known/aibesttool-verification.txt',
          row.url.replace(/\/?$/, '/'),
        ).toString();
        const pageUrls = Array.from(
          new Set([row.url, ...sources, materials.pricingSourceUrl!, materials.rightsSourceUrl!, verificationUrl]),
        );
        if (pageUrls.length > 8) throw new Error('Use at most eight distinct public evidence URLs.');
        const budget = { deadline: Date.now() + 12000, remaining: 16, bytesRemaining: 8 * 1024 * 1024 };
        const jobs = [
          ...pageUrls.map((url) => ({ url, kind: 'page' as const })),
          ...[materials.imageUrl!, materials.thumbnailUrl!].map((url) => ({ url, kind: 'image' as const })),
        ];
        const results = await Promise.allSettled(jobs.map((job) => fetcher(job.url, job.kind, { budget })));
        const pages: SubmissionResource[] = [],
          media: SubmissionResource[] = [];
        for (let index = 0; index < results.length; index++) {
          const result = results[index],
            job = jobs[index];
          if (result.status === 'fulfilled') {
            (job.kind === 'page' ? pages : media).push(result.value);
            continue;
          }
          const error = result.reason;
          if (
            error instanceof SafeFetchError &&
            ['invalid_url', 'blocked_host', 'blocked_address', 'too_many_redirects'].includes(error.code)
          ) {
            state = 'rejected';
            issues.push({
              code: 'unsafe_public_url',
              field: job.kind === 'image' ? 'media' : 'officialSources',
              responsibility: 'submitter',
              message: 'A supplied URL or redirect is not a safe public web address. Payment cannot unlock it.',
            });
          } else if (
            error instanceof SafeFetchError &&
            ['unsupported_content', 'response_too_large'].includes(error.code)
          )
            issues.push({
              code: 'media_or_source_invalid',
              field:
                job.kind === 'image'
                  ? job.url === materials.imageUrl
                    ? 'imageUrl'
                    : 'thumbnailUrl'
                  : 'officialSources',
              responsibility: 'submitter',
              message: error.message,
            });
          else platformFailure = true;
        }
        evidence = [...pages, ...media];
        if (evidence.some((item) => item.status >= 500 || [401, 403, 429].includes(item.status)))
          platformFailure = true;
        for (const item of evidence)
          if (
            item.url !== verificationUrl &&
            (item.status < 200 || item.status >= 300) &&
            item.status < 500 &&
            ![401, 403, 429].includes(item.status)
          )
            issues.push({
              code: 'source_unavailable',
              field:
                item.url === materials.imageUrl
                  ? 'imageUrl'
                  : item.url === materials.thumbnailUrl
                    ? 'thumbnailUrl'
                    : 'officialSources',
              responsibility: 'submitter',
              message: 'A supplied public source or media URL was not found. Correct it on the original draft.',
            });
        if (platformFailure) {
          holds.push({
            code: 'platform_fetch_failed',
            field: 'platform',
            responsibility: 'platform',
            message: 'The bounded public check could not complete. No user precheck allowance was consumed.',
          });
          p.platformRetryAt = new Date(now + 10 * 60 * 1000).toISOString();
        } else {
          const main = pages.find((item) => item.url === row.url);
          const verification = pages.find((item) => item.url === verificationUrl);
          const proofSameSite = Boolean(
            main &&
              verification &&
              productIdentity(new URL('/', verification.finalUrl).toString()) ===
                productIdentity(new URL('/', main.finalUrl).toString()) &&
              new URL(verification.finalUrl).pathname === new URL(verificationUrl).pathname,
          );
          if (!proofSameSite || !verification?.text?.includes(p.ownershipChallenge))
            holds.push({
              code: 'ownership_unverified',
              field: 'ownership',
              responsibility: 'platform',
              message:
                'Place the shown challenge in the official-site verification file, or await ownership evidence review. Email host is only a signal.',
            });
          let proposedAliases: string[] | undefined;
          if (main) {
            // All networking is finished. Serialize only final conflict/claim persistence with new draft creation.
            await client.query(accountLockSql, [ENTITY_CLAIM_KEY]);
            if (await findEntityConflict(client, row.id, [row.url, main.finalUrl])) {
              state = 'duplicate';
              issues.push({
                code: 'redirect_duplicate',
                field: 'url',
                responsibility: 'submitter',
                message:
                  'The final official destination matches an existing product or candidate. No second listing or charge.',
              });
            } else proposedAliases = Array.from(new Set([row.url, main.finalUrl]));
            const host = new URL(main.finalUrl).hostname;
            for (const source of sources) {
              const sourceHost = new URL(pages.find((item) => item.url === source)?.finalUrl || source).hostname;
              if (sourceHost !== host && !sourceHost.endsWith(`.${host}`))
                holds.push({
                  code: 'source_affiliation_unverified',
                  field: 'officialSources',
                  responsibility: 'platform',
                  message: 'A source on another host needs official affiliation review.',
                });
            }
          }
          const sourceText = pages
            .filter((item) => sources.includes(item.url))
            .map((item) => item.text || '')
            .join('\n')
            .replace(/<script[\s\S]*?<\/script>/gi, '');
          if (!/\b(ai|artificial intelligence|machine learning|llm|generative)\b|人工智能|大模型/i.test(sourceText))
            holds.push({
              code: 'ai_evidence_unverified',
              field: 'aiFunction',
              responsibility: 'platform',
              message:
                'Public AI capability evidence could not be established automatically; independent factual review is required.',
            });
          if (proposedAliases && !issues.length && !holds.length && state !== 'duplicate')
            p.entityAliases = proposedAliases;
        }
        charged = true;
      } catch (error) {
        if (
          error instanceof SafeFetchError &&
          ['invalid_url', 'blocked_host', 'blocked_address', 'too_many_redirects'].includes(error.code)
        ) {
          state = 'rejected';
          issues.push({
            code: 'unsafe_public_url',
            field: 'url',
            responsibility: 'submitter',
            message: 'The supplied URL or redirect is not a safe public web address. Payment cannot unlock it.',
          });
          charged = true;
        } else if (
          error instanceof SafeFetchError &&
          ['unsupported_content', 'response_too_large'].includes(error.code)
        ) {
          issues.push({
            code: 'media_or_source_invalid',
            field: 'media',
            responsibility: 'submitter',
            message: error.message,
          });
          charged = true;
        } else {
          platformFailure = true;
          holds.push({
            code: 'platform_fetch_failed',
            field: 'platform',
            responsibility: 'platform',
            message:
              'The platform could not complete its bounded public check. No user precheck allowance was consumed.',
          });
          p.platformRetryAt = new Date(now + 10 * 60 * 1000).toISOString();
        }
      }
    }
    if (!['duplicate', 'rejected'].includes(state))
      state = issues.length ? 'needs_changes' : holds.length ? 'review_hold' : 'precheck_complete';
    if (state === 'precheck_complete')
      holds.push({
        code: 'independent_qa_pending',
        field: 'qa',
        responsibility: 'platform',
        message:
          'Materials passed the limited automated precheck only. Real independent QA for this exact snapshot is still required; no publication or checkout approval.',
      });
    p.state = state;
    p.rulesVersion = PRECHECK_RULES_VERSION;
    p.checkedAt = at;
    p.expiresAt = p.expiresAt || new Date(now + PREVIEW_TTL_MS).toISOString();
    p.result = {
      snapshotHash: expectedHash,
      rulesVersion: PRECHECK_RULES_VERSION,
      state,
      issues,
      holds,
      evidence: evidence.map(({ text, ...safe }) => safe),
      checkedAt: at,
      publicationApproved: false,
      englishRemoteChecked: charged && !platformFailure && state !== 'rejected' && evidence.length > 0,
      checkStage: charged ? (platformFailure ? 'remote_incomplete' : 'english_public_evidence') : 'local',
    };
    if (charged && !platformFailure) {
      p.usage = [...usage(p, now), { at, entity: productIdentity(row.url), snapshotHash: expectedHash, requestId }];
      p.platformRetryAt = undefined;
      if (reject && reject.snapshotHash !== expectedHash)
        p.appeals = [...(p.appeals || []), { at, rejection: reject.snapshotHash, snapshotHash: expectedHash }].slice(
          -12,
        );
    }
    if (charged && !platformFailure && reject && state !== 'rejected') p.lastRejection = { ...reject, resolvedAt: at };
    if (state === 'rejected') p.lastRejection = { snapshotHash: expectedHash, evidenceKey, at };
    p.requests = [...(p.requests || []), { id: requestId, snapshotHash: expectedHash, at }].slice(-30);
    event(p, platformFailure ? 'platform_failure' : charged ? 'remote_completed' : 'local_check', at, {
      state,
      codes: [...issues, ...holds].map((item) => item.code),
      charged: charged && !platformFailure,
      attempt,
      serverElapsedMs: Date.now() - now,
      flowVersion: 'submission-flow-2026-12-20',
      englishRemoteChecked: charged && !platformFailure && state !== 'rejected' && evidence.length > 0,
    });
    if (
      p.intent?.active &&
      (state !== 'precheck_complete' ||
        p.intent.rulesVersion !== PRECHECK_RULES_VERSION ||
        p.intent.snapshotHash !== expectedHash)
    )
      p.intent = { ...p.intent, active: false, invalidatedAt: at };
    await saveState(client, row, p);
    await client.query('COMMIT');
    return precheckView(p);
  } catch (error) {
    if (error instanceof PrecheckPolicyError && audit) {
      try {
        audit.p.nextAt = error.nextAt;
        event(audit.p, 'precheck_limited', new Date().toISOString(), {
          code: error.code,
          nextAt: error.nextAt,
          charged: false,
        });
        await saveState(client, audit.row, audit.p);
        await client.query('COMMIT');
      } catch (auditError) {
        await client.query('ROLLBACK');
        throw auditError;
      }
      throw error;
    }
    await client.query('ROLLBACK');
    throw error;
  }
}
export async function changeOwnedIntent(
  client: PoolClient,
  userId: string,
  id: string,
  hash: string,
  operation: 'confirm' | 'cancel' | 'withdraw',
  now = Date.now(),
): Promise<any> {
  await client.query('BEGIN');
  try {
    await client.query(accountLockSql, [`submission-account:${userId}`]);
    const result = await client.query('SELECT * FROM tools WHERE id=$1 AND submitted_by=$2 FOR UPDATE', [id, userId]);
    const row = result.rows[0];
    if (!row || !['draft', 'rejected'].includes(row.status)) throw new Error('Original draft unavailable.');
    const p = record(record(record(row.features).submission).precheck),
      at = new Date(now).toISOString();
    if (p.snapshotHash !== hash) throw new Error('Draft changed. Reload the current version.');
    if (operation === 'confirm' && !isNewUserSubmission(row))
      throw new Error(
        'Legacy commitments retain their original rights; no new listing-price interest is requested for this original record.',
      );
    if (
      operation === 'confirm' &&
      (p.snapshotHash !== hash ||
        snapshotHash(precheckMaterialsFromRow(row)) !== hash ||
        effectivePrecheckState(p, now) !== 'precheck_complete' ||
        p.rulesVersion !== PRECHECK_RULES_VERSION ||
        p.result?.snapshotHash !== hash ||
        p.result?.rulesVersion !== PRECHECK_RULES_VERSION ||
        p.result?.holds?.some((item: any) => item.code !== 'independent_qa_pending'))
    )
      throw new Error(
        'Only the current complete precheck snapshot can record interest. Save/recheck changes; no checkout is available.',
      );
    if ((operation === 'cancel' && !p.intent?.active) || (operation === 'withdraw' && p.state === 'withdrawn')) {
      await client.query('COMMIT');
      return precheckView(p, now);
    }
    if (operation === 'confirm') {
      if (
        !p.intent?.active ||
        p.intent.requiresReconfirmation ||
        p.intent.snapshotHash !== hash ||
        p.intent.rulesVersion !== PRECHECK_RULES_VERSION
      ) {
        p.intent = {
          active: true,
          snapshotHash: hash,
          rulesVersion: PRECHECK_RULES_VERSION,
          ...STANDARD_LISTING,
          confirmedAt: at,
          expiresAt: p.expiresAt,
        };
        event(p, 'intent_confirmed', at);
      }
    } else {
      p.intent = { ...p.intent, active: false, cancelledAt: at };
      if (operation === 'withdraw') p.state = 'withdrawn';
      event(p, operation === 'withdraw' ? 'withdrawn' : 'intent_cancelled', at);
    }
    await saveState(client, row, p);
    await client.query('COMMIT');
    return precheckView(p, now);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

// Only the owner-facing projection crosses a Server Action boundary.
export function ownerPrecheck(p: any) {
  if (!p) return p;
  const { events, usage, requests, lastRejection, appeals, history, ...view } = p;
  return view;
}
export function ownerDraftRow(row: any) {
  if (!row?.features?.submission) return row;
  const { reviewFeedbackHistory, precheck, ...submission } = row.features.submission;
  return { ...row, features: { ...row.features, submission: { ...submission, precheck: ownerPrecheck(precheck) } } };
}
