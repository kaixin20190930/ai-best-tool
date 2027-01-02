import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Client, Pool } from 'pg';
import ts from 'typescript';

import { returnSubmissionReview, reviewSnapshot, type ReviewReturn } from '../lib/services/admin/submissionFeedback';
import {
  productIdentity,
  publicationSourceEligible,
  record,
  STANDARD_LISTING,
  SUBMISSION_POLICY_VERSION,
} from '../lib/services/submissionPolicy';
import {
  changeOwnedIntent,
  normalizePrecheckInput,
  ownerDraftRow,
  precheckMaterialsFromRow,
  precheckView,
  preparePrecheckSave,
  runOwnedPrecheck,
} from '../lib/services/submissionPrecheck';
import type { PrecheckMaterials } from '../lib/services/submissionPrecheckRules';
import { submissionPrecheckWeekly } from '../lib/services/submissionPrecheckWeekly';

const connectionString = process.env.TEST_DATABASE_URL;
assert.ok(connectionString?.includes('127.0.0.1:49489/'), 'Use the controller isolated local DB only');
const schema = `submission_p1_${randomBytes(6).toString('hex')}`,
  setup = new Client({ connectionString }),
  pool = new Pool({ connectionString, max: 8, options: `-c search_path=${schema},pg_catalog` });
const english = {
  summary:
    'A source-backed AI assistant turns structured meeting transcripts into organized action items for small teams, with human review before sharing.',
  detail:
    'This product accepts meeting transcripts, identifies follow-up tasks and produces editable action lists for a team workspace. Users review generated output before sharing it. Source permissions, usage limits, pricing and the sensitivity of input material require separate checks; the workflow has not been tested with production accounts.',
};
const chinese = {
  summary:
    '这是一个根据会议记录整理行动事项的人工智能工具，适合需要人工复核输出的小型团队，仍须核对权限、费用和材料敏感性。',
  detail:
    '用户提供会议记录后，工具会整理任务与后续事项，并生成可编辑的团队清单。实际使用前需要人工核对生成内容、连接权限、计费限制和敏感资料处理方式。本站尚未登录账号实测，也未比较性能、可靠性或成本优胜。',
  task: '从会议记录整理行动事项',
  bestFor: '需要人工审核的小型团队',
  notFor: '不适合未经许可的敏感资料',
  limitations: '存在模型错误及用量限制',
  pricingNotes: '按官方当前套餐核对费用',
  untested: '尚未登录账号实际测试',
};
function good(host = 'product.example'): PrecheckMaterials {
  return {
    website: 'Shadow meeting product',
    url: `https://${host}/product`,
    categoryId: 'category',
    description: english.summary,
    detail: english.detail,
    tags: 'automation, meetings',
    pricing: 'paid',
    imageUrl: `https://${host}/logo.png`,
    thumbnailUrl: `https://${host}/screen.png`,
    officialSources: `https://${host}/docs\nhttps://${host}/pricing`,
    pricingSourceUrl: `https://${host}/pricing`,
    pricingNotes: 'Paid plans with published usage limits; current account-specific entitlements were not tested.',
    aiFunction: 'AI converts meeting transcripts into structured and editable action items.',
    task: 'Prepare a reviewed team follow-up list from a meeting transcript.',
    bestFor: 'Small teams reviewing generated notes before sharing.',
    notFor: 'Unconsented private recordings or sensitive unattended workflows.',
    limitations: 'Model output may be wrong; plan limits and source permissions must be checked.',
    untested: 'No account login, speed, reliability or cost comparison was performed.',
    rightsStatement: 'The owner authorizes these original product logo and real screenshot assets for this preview.',
    rightsSourceUrl: `https://${host}/media-rights`,
    translations: {
      cn: { ...chinese },
      tw: {
        ...chinese,
        summary:
          '這是根據會議記錄整理行動事項的人工智慧工具，適合需要人工複核輸出的小型團隊，仍須核對權限、費用及材料敏感性。',
        detail:
          '使用者提供會議記錄後，工具會整理任務及後續事項，並產生可編輯的團隊清單。實際使用前需要人工核對產出、連線權限、計費限制及敏感資料處理方式。本站尚未登入帳號實測，也未比較效能、可靠性或成本優勢。',
      },
    },
  };
}
async function insert(id: string, userId: string, input = good(`${id}.example`), legacy = false) {
  const extra = normalizePrecheckInput(input);
  const base: any = {
    id,
    title: { en: input.website },
    url: input.url,
    content: { en: input.description },
    detail: { en: input.detail },
    category_id: input.categoryId,
    tags: (input.tags || '').split(',').map((x) => x.trim()),
    pricing: input.pricing,
    image_url: input.imageUrl,
    thumbnail_url: input.thumbnailUrl,
    status: 'draft',
    submitted_by: userId,
    created_at: legacy ? '2026-11-01T00:00:00Z' : new Date().toISOString(),
    features: {
      submission: legacy
        ? { submittedByEmail: 'legacy@fixture.invalid', commercial: { plan: 'free' }, materials: { input: extra } }
        : {
            source: 'user',
            originalIdentity: productIdentity(input.url),
            policyVersion: SUBMISSION_POLICY_VERSION,
            submittedByEmail: 'shadow@fixture.invalid',
            materials: { input: extra },
            commercial: { ...STANDARD_LISTING, status: 'draft_only', paymentConfirmed: false },
          },
    },
  };
  const materials = precheckMaterialsFromRow(base);
  base.features.submission.precheck = { ...preparePrecheckSave(undefined, materials), newUserPolicy: !legacy };
  await setup.query(
    `INSERT INTO ${schema}.tools(id,title,url,content,detail,category_id,tags,pricing,image_url,thumbnail_url,status,submitted_by,created_at,features) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
    [
      id,
      base.title,
      base.url,
      base.content,
      base.detail,
      base.category_id,
      base.tags,
      base.pricing,
      base.image_url,
      base.thumbnail_url,
      base.status,
      userId,
      base.created_at,
      base.features,
    ],
  );
  return base;
}
async function row(id: string) {
  return (await setup.query(`SELECT * FROM ${schema}.tools WHERE id=$1`, [id])).rows[0];
}
async function setPrecheck(id: string, p: any) {
  await setup.query(`UPDATE ${schema}.tools SET features=jsonb_set(features,'{submission,precheck}',$2) WHERE id=$1`, [
    id,
    JSON.stringify(p),
  ]);
}
async function invoke(id: string, userId: string, fetcher: any, requestId = randomUUID(), hash?: string) {
  const saved = await row(id),
    client = await pool.connect();
  try {
    return await runOwnedPrecheck(
      client,
      { id: userId, email: 'personal@fixture.invalid' },
      id,
      hash || record(record(record(saved.features).submission).precheck).snapshotHash || 'unavailable',
      requestId,
      fetcher,
    );
  } finally {
    client.release();
  }
}
async function clientRetry() {
  const text = readFileSync('app/[locale]/(with-footer)/submit/SubmitForm.tsx', 'utf8');
  const ast = ts.createSourceFile('form.tsx', text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let fn: ts.FunctionDeclaration | undefined;
  const visit = (n: ts.Node) => {
    if (ts.isFunctionDeclaration(n) && n.name?.text === 'checkSaved') fn = n;
    ts.forEachChild(n, visit);
  };
  visit(ast);
  assert(fn);
  const errors: string[] = [],
    keys: string[] = [],
    applied: any[] = [];
  const revision = { current: 1 };
  const key = { current: undefined as any };
  let fail = true;
  const deps = {
    trackFlow: () => {},
    entry: 'new',
    setShown: () => {},
    editRevision: revision,
    checkKey: key,
    locale: 'en',
    crypto: { randomUUID: () => randomUUID() },
    setError: (e: string) => errors.push(e),
    setPrecheck: (p: any) => applied.push(p),
    focusResult: () => {},
    precheckOwnSubmission: async (_id: string, _hash: string, k: string) => {
      keys.push(k);
      if (fail) throw Error('offline');
      return { success: true, precheck: { snapshotHash: 'A' } };
    },
  };
  const js = ts.transpileModule(fn!.getText(ast), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const check = new Function(...Object.keys(deps), js + ';return checkSaved')(...Object.values(deps));
  await check('own', { snapshotHash: 'A' }, 1);
  assert(errors.at(-1)?.includes('interrupted'));
  fail = false;
  await check('own', { snapshotHash: 'A' }, 1);
  assert.equal(keys[0], keys[1]);
  assert.equal(errors.at(-1), '');
  assert.equal(applied.length, 1);
  revision.current = 2;
  await check('own', { snapshotHash: 'A' }, 1);
  assert.equal(keys.length, 2);
}
async function main() {
  await clientRetry();
  await setup.connect();
  try {
    await setup.query(
      `CREATE SCHEMA ${schema}; CREATE TABLE ${schema}.tools(id text PRIMARY KEY,title jsonb,url text,content jsonb,detail jsonb,category_id text,tags text[],pricing text,image_url text,thumbnail_url text,status text,submitted_by text,created_at timestamptz,features jsonb,updated_at timestamptz); CREATE TABLE ${schema}.collection_candidates(id text,tool_id text,normalized_url text,raw_payload jsonb,status text)`,
    );

    let calls = 0;
    function fetcher(challenge: string, ownership = true) {
      return async (url: string, kind: string) => {
        calls++;
        return {
          url,
          finalUrl: url,
          status: 200,
          checkedAt: new Date().toISOString(),
          contentType: kind === 'image' ? 'image/png' : 'text/html',
          sha256: 'synthetic-hash',
          width: kind === 'image' ? 512 : undefined,
          height: kind === 'image' ? 512 : undefined,
          text: url.includes('.well-known')
            ? ownership
              ? challenge
              : 'no proof'
            : 'AI meeting assistant official pricing documentation',
        };
      };
    }
    for (const ownership of [true, false]) {
      const id = randomUUID(),
        user = randomUUID(),
        input = good(id + '.example');
      delete input.translations;
      const r = await insert(id, user, input);
      const key = randomUUID();
      const before = calls;
      const result = await invoke(id, user, fetcher(r.features.submission.precheck.ownershipChallenge, ownership), key);
      assert(calls > before);
      assert.equal(result.state, 'review_hold');
      assert.equal(result.result.englishRemoteChecked, true);
      assert(result.result.holds.some((i: any) => i.code === 'translation_pending'));
      assert.equal(
        result.result.holds.some((i: any) => i.code === 'ownership_unverified'),
        !ownership,
      );
      assert.equal(result.result.publicationApproved, false);
      await assert.rejects(async () => {
        const c = await pool.connect();
        try {
          await changeOwnedIntent(c, user, id, result.snapshotHash, 'confirm');
        } finally {
          c.release();
        }
      }, /complete/);
      const count = calls;
      await invoke(id, user, fetcher(r.features.submission.precheck.ownershipChallenge), key);
      assert.equal(calls, count);
      assert.equal((await row(id)).features.submission.precheck.usage.length, 1);
    }
    const owner = randomUUID(),
      tool = randomUUID();
    const draft = await insert(tool, owner);
    assert(!publicationSourceEligible(draft));
    assert(publicationSourceEligible(await insert(randomUUID(), randomUUID(), good('legacy.example'), true)));
    const mock = fetcher(draft.features.submission.precheck.ownershipChallenge);
    await assert.rejects(invoke(tool, randomUUID(), mock), /unavailable/);
    const checked = await invoke(tool, owner, mock);
    assert.equal(checked.state, 'precheck_complete');
    const change = async (op: 'confirm' | 'cancel') => {
      const c = await pool.connect();
      try {
        return await changeOwnedIntent(c, owner, tool, checked.snapshotHash, op);
      } finally {
        c.release();
      }
    };
    assert.equal((await change('confirm')).intent.amountCents, 900);
    assert.equal((await change('cancel')).intent.active, false);
    const active = await change('confirm');
    assert.equal(active.checkoutEnabled, false);
    assert.equal(active.publicationApproved, false);
    const data = await row(tool);
    const hash = (k: string) => createHash('sha256').update(k).digest('hex');
    const times = active.events.find((e: any) => e.kind === 'check_received');
    const offer = {
      timestamp: times.at,
      metadata: {
        step: 'interest_visible',
        session: 'test',
        account: hash('submission-account:' + owner),
        snapshot: hash('offer:' + tool + ':' + active.snapshotHash),
      },
    };
    const report = submissionPrecheckWeekly(
      [data],
      new Date(Date.now() + 86400000 + 8 * 3600000).toISOString().slice(0, 10),
      undefined,
      [
        offer,
        offer,
        { timestamp: times.at, metadata: { step: 'check_click', attempt: times.attempt, session: 'test' } },
        { timestamp: times.at, metadata: { step: 'result_shown', attempt: times.attempt, session: 'test' } },
      ],
    );
    assert.deepEqual(report.currentWeek.submissionFlow?.stillActiveAtReadAfterView, {
      numerator: 1,
      denominator: 1,
      rate: 1,
    });
    assert.equal(report.currentWeek.submissionFlow?.shownAfterReceived.rate, 1);
    assert(!JSON.stringify(report).includes(owner));
    assert(!publicationSourceEligible(data));
    assert.equal(
      preparePrecheckSave(data, { ...precheckMaterialsFromRow(data), description: 'Changed' }).intent.active,
      false,
    );
    await invoke(tool, owner, mock);
    await invoke(tool, owner, mock);
    await assert.rejects(
      invoke(tool, owner, mock),
      (e) => e instanceof Error && (e as any).code === 'entity_recheck_limit',
    );
    await setPrecheck(tool, { ...active, expiresAt: '2026-01-01T00:00:00Z' });
    await assert.rejects(change('confirm'), /complete/);
    // Isolated reviewer, snapshots and local browser events only.
    process.env.ADMIN_EMAILS = 'reviewer@fixture.invalid';
    const reviewer = {
      id: randomUUID(),
      email: 'reviewer@fixture.invalid',
      email_confirmed_at: new Date().toISOString(),
    };
    const original = await insert(randomUUID(), randomUUID());
    const uid = original.submitted_by;
    const initial = await invoke(original.id, uid, fetcher(original.features.submission.precheck.ownershipChallenge));
    const submission = async (
      input: ReviewReturn,
      actor = reviewer,
      delivery?: Parameters<typeof returnSubmissionReview>[3],
    ) => {
      const client = await pool.connect();
      try {
        return await returnSubmissionReview(client, actor, input, delivery);
      } finally {
        client.release();
      }
    };
    const feedback: ReviewReturn = {
      ownerId: uid,
      toolId: original.id,
      reviewerId: reviewer.id,
      identity: productIdentity(original.url),
      snapshotHash: initial.snapshotHash,
      rulesVersion: initial.rulesVersion,
      checkedAt: initial.checkedAt,
      expiresAt: initial.expiresAt,
      reportSha256: hash('synthetic-review'),
      confirmDisclosure: true,
      round: 1,
      outcome: 'needs_changes',
      issues: [
        { code: 'fact_scope', locale: 'cn' },
        { code: 'media_rights', locale: 'en' },
      ],
    };
    const interest = async (op: 'confirm' | 'cancel' | 'withdraw', current = initial) => {
      const client = await pool.connect();
      try {
        return await changeOwnedIntent(client, uid, original.id, current.snapshotHash, op);
      } finally {
        client.release();
      }
    };
    await interest('confirm');
    const beforeReturn = await row(original.id);
    assert.equal(reviewSnapshot(beforeReturn, reviewer.id)?.snapshotHash, feedback.snapshotHash);
    assert.equal(reviewSnapshot(beforeReturn, uid), null);
    const trial = {
      rollback: true,
      qaActor: 'collaboration-agent:/test/fixture',
      disclosureSha256: hash('synthetic-disclosure'),
      expectedRowHash: hash(JSON.stringify(beforeReturn)),
    };
    await assert.rejects(submission(feedback, reviewer, { ...trial, expectedRowHash: hash('stale') }), /changed/);
    assert.equal((await submission(feedback, reviewer, trial)).rolledBack, true);
    assert.deepEqual(await row(original.id), beforeReturn);
    for (const change of [
      { ownerId: randomUUID() },
      { reportSha256: 'x' },
      { checkedAt: 'stale' },
      { rulesVersion: 'old' },
      { snapshotHash: hash('stale') },
      { identity: 'other' },
      { reviewerId: randomUUID() },
      { confirmDisclosure: false },
      { issues: [{ code: 'private', locale: 'en' }] },
    ])
      await assert.rejects(submission({ ...feedback, ...change } as ReviewReturn));
    await assert.rejects(submission(feedback, { ...reviewer, email: 'unauthorized@fixture.invalid' }));
    await assert.rejects(submission({ ...feedback, reviewerId: uid }, { ...reviewer, id: uid }));
    const replay = await Promise.all([submission(feedback), submission(feedback)]);
    assert.equal(replay.filter((x) => x.applied).length, 1);
    const passed: ReviewReturn = { ...feedback, outcome: 'passed', issues: [], reportSha256: hash('other') };
    await assert.rejects(submission(passed), /conflict/);
    const returned = await row(original.id);
    const saved = returned.features.submission.precheck;
    const view = precheckView(ownerDraftRow(returned).features.submission.precheck);
    assert.equal(saved.state, 'precheck_complete');
    assert.equal(view.state, 'needs_changes');
    assert.equal(view.feedback.issues.length, 2);
    assert(!view.intent.active && view.canCancelInterest && !view.checkoutEnabled && !view.publicationApproved);
    assert(!JSON.stringify(ownerDraftRow(returned)).includes(reviewer.id));
    assert(!JSON.stringify(view).includes(feedback.reportSha256));
    const countBefore = calls;
    assert.equal((await invoke(original.id, uid, mock)).state, 'needs_changes');
    assert.equal(calls, countBefore);
    await assert.rejects(interest('confirm'), /complete/);
    const weeklyEnd = new Date(Date.now() + 32 * 3600000).toISOString().slice(0, 10);
    const reportAfter = submissionPrecheckWeekly([returned], weeklyEnd, undefined, [
      {
        timestamp: new Date().toISOString(),
        metadata: {
          session: 'synthetic',
          step: 'corrections_visible',
          review: hash('review:' + original.id + ':' + saved.snapshotHash + ':' + initial.checkedAt + ':1'),
        },
      },
    ]);
    assert.equal(reportAfter.currentWeek.reviewReturns.visibleInWindow?.numerator, 1);
    assert.equal(reportAfter.currentWeek.reviewReturns.sevenDayRecheck.rate, null);
    const priorWeek = structuredClone(returned);
    const daysAgo = (days: number) => new Date(Date.now() - days * 86400000).toISOString();
    const reviewEvent = saved.events.find((e: any) => e.kind === 'review_returned');
    priorWeek.features.submission.precheck.events = [
      { ...reviewEvent, at: daysAgo(9) },
      { at: daysAgo(6), key: 'edit', kind: 'draft_saved', snapshotHash: 'changed' },
      { at: daysAgo(5), key: 'check', kind: 'remote_completed', snapshotHash: 'changed' },
    ];
    const followup = submissionPrecheckWeekly([priorWeek], weeklyEnd);
    assert.deepEqual(followup.previousWeek.reviewReturns.sevenDayRecheck, { numerator: 1, denominator: 1, rate: 1 });
    assert.equal(followup.currentWeek.reviewReturns.correctionRounds, 0);
    assert.equal(reportAfter.currentWeek.newPolicyConfirmedDuringPeriodStillActiveAtRead, 0);
    assert.equal(reportAfter.currentWeek.newPolicyConfirmedDuringPeriodWithCurrentReviewPass, 0);
    await submission({ ...passed, round: 2 });
    const revised = precheckView((await row(original.id)).features.submission.precheck);
    assert.equal(revised.state, 'precheck_complete');
    assert(revised.canCancelInterest && revised.intent.requiresReconfirmation && !revised.intent.active);
    assert.equal((await interest('confirm')).intent.active, true);
    assert.equal((await interest('cancel')).canCancelInterest, false);
    const old = await row(original.id),
      updated = precheckMaterialsFromRow(old);
    updated.translations!.cn!.limitations += ' 已核对期限起算点。';
    const revision = preparePrecheckSave(old, updated);
    assert.notEqual(revision.snapshotHash, feedback.snapshotHash);
    assert(!revision.feedback && !revision.intent.active && !revision.result);
    old.features.submission.materials.input = normalizePrecheckInput(updated);
    old.features.submission.precheck = revision;
    await setup.query(`UPDATE ${schema}.tools SET features=$1 WHERE id=$2`, [old.features, original.id]);
    await assert.rejects(submission({ ...passed, round: 2 }), /eligible/);
    const second = await invoke(original.id, uid, fetcher(revision.ownershipChallenge));
    assert.equal(second.state, 'precheck_complete');
    assert(!second.intent.active);
    const next = {
      ...passed,
      snapshotHash: second.snapshotHash,
      checkedAt: second.checkedAt,
      expiresAt: second.expiresAt,
    };
    await submission(next);
    const accepted = await interest('confirm', second);
    assert(!accepted.publicationApproved && !accepted.checkoutEnabled);
    const acceptedReport = submissionPrecheckWeekly([await row(original.id)], weeklyEnd);
    assert.equal(acceptedReport.currentWeek.newPolicyConfirmedDuringPeriodWithCurrentReviewPass, 1);
    assert.equal(acceptedReport.currentWeek.reviewReturns.distinctOriginalDrafts, 1);
    await interest('withdraw', second);
    await assert.rejects(submission(next), /eligible/);
    const withdrawn = await row(original.id);
    const restored = preparePrecheckSave(withdrawn, updated);
    assert.equal(restored.state, 'draft');
    assert(!restored.feedback && !restored.intent.active && !restored.result);
    assert.equal(withdrawn.features.submission.reviewFeedbackHistory.length, 3);
    const expired = { ...second, expiresAt: '2026-12-01T00:00:00Z' };
    await setPrecheck(original.id, expired);
    await assert.rejects(submission({ ...next, expiresAt: expired.expiresAt }), /eligible/);
    assert.equal(precheckView(expired).state, 'archived');
    assert.equal(preparePrecheckSave(await row(original.id), updated).state, 'draft');
    assert(!publicationSourceEligible(withdrawn));
    const bad = good('logo.example');
    delete bad.translations;
    bad.imageUrl = 'https://logo.example/favicon.ico';
    const r = await insert(randomUUID(), randomUUID(), bad);
    const n = calls;
    const fail = await invoke(r.id, r.submitted_by, fetcher('x'));
    assert.equal(calls, n);
    assert.equal(fail.state, 'needs_changes');
    assert.equal(fail.result.issues.filter((i: any) => i.field === 'imageUrl').length, 1);
    const summary = submissionPrecheckWeekly(
      [0, 1, 2, 3].map((n) => ({
        id: 's' + n,
        submitted_by: 'u' + n,
        created_at: n < 2 ? '2026-11-01T00:00:00Z' : '2026-12-19T00:00:00Z',
        status: n < 2 ? 'published' : 'draft',
        features: {
          submission: {
            source: n < 2 ? undefined : 'user',
            policyVersion: n < 2 ? undefined : SUBMISSION_POLICY_VERSION,
            precheck: {
              snapshotHash: 'a'.repeat(64),
              rulesVersion: 'historical-version-retained',
              events: [
                { kind: 'draft_saved', key: 'k' + n, at: '2026-12-19T10:00:00Z' },
                ...(n === 2 ? [{ kind: 'remote_completed', key: 'r' + n, at: '2026-12-19T11:00:00Z' }] : []),
              ],
            },
          },
        },
      })),
      '2026-12-21',
      '2026-12-15T08:27:06Z',
    );
    assert.equal(summary.currentWeek.accountCount, 4);
    assert.equal(summary.currentWeek.cohorts.new_policy_new_draft.savedAccounts, 2);
    assert.equal(summary.currentWeek.cohorts.legacy_edit.savedAccounts, 2);
    assert.equal(summary.currentWeek.cohorts.new_policy_new_draft.visibilityClicksReceived, null);
    assert.equal(summary.currentWeek.cohorts.new_policy_new_draft.englishRemoteAccounts, null);
    assert.equal(summary.currentWeek.cohorts.new_policy_new_draft.unknownHistoricalRemoteAccounts, 1);
    const unknown = submissionPrecheckWeekly(
      [
        {
          id: 'unknown',
          submitted_by: 'u',
          created_at: '2026-12-19T00:00:00Z',
          status: 'draft',
          features: {
            submission: {
              source: 'user',
              policyVersion: SUBMISSION_POLICY_VERSION,
              precheck: { events: [{ kind: 'draft_saved', key: 'x', at: '2026-12-19T10:00:00Z' }] },
            },
          },
        },
      ],
      '2026-12-21',
      '2026-12-15T08:27:06Z',
    );
    assert.equal(unknown.currentWeek.cohorts.unknown.savedAccounts, 1);
    assert.equal(unknown.currentWeek.cohorts.new_policy_new_draft, undefined);
    console.log(
      JSON.stringify({
        status: 'PASS',
        scope:
          'one-time USD9 intent and withdrawal, current eligibility, expiry, ownership, usage cap, telemetry, translation-only with/without ownership, original request replay once, favicon local no fetch, no incomplete intent, 2old+2new cohort, historical rules retained',
        reviewReturn:
          'synthetic only: concurrent replay, conflict, authority, private fields, translation edit, one original, updated intent, expiry, withdrawal',
        network: 'mocked',
        database: 'isolated local schema',
      }),
    );
  } finally {
    await setup.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await setup.end();
    await pool.end();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
