import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Client } from 'pg';

import { safeAuthReturnPath } from '../lib/navigation/localizedPaths';
import { notifyOwnersOfOverduePaidOrders } from '../lib/services/admin/overduePaidOrders';
import {
  buildReadyDraftMonitorPublishSql,
  getMonitorPublicationBlockers,
  getMonitorReviewDate,
  getSubmissionOwnershipLabel,
  getSubmissionReviewSlaHours,
  isMonitorPaymentEligible,
  submissionReviewSlaHoursSql,
  withMonitorPublicationReview,
} from '../lib/services/admin/submissionPublication';
import { createStripeCheckoutSession, verifyExistingListingPayment } from '../lib/services/stripe';
import { submissionMaterialGaps } from '../lib/services/submissionMaterials';
import {
  assertIndependentEditorial,
  entityIdentitySql,
  productIdentity,
  publicationSourceEligible,
  publicationSourceEligibleSql,
  SUBMISSION_POLICY_VERSION,
} from '../lib/services/submissionPolicy';
import { evaluateToolIndexReview, type IndexReviewInput } from '../lib/services/toolIndexReview';

const complete = {
  submitted_by: 'owner',
  created_at: '2026-12-01T00:00:00.000Z',
  url: 'https://example.com/product',
  category_id: 'category-id',
  image_url: 'https://example.com/logo.png',
  thumbnail_url: 'https://example.com/screenshot.png',
  content: { en: 'A useful AI product with a clear audience and a concrete workflow. '.repeat(2) },
  detail: {
    en: 'This detailed description explains what the product does, how its main workflow works, what a user can expect, and which tasks it helps complete. '.repeat(
      2,
    ),
  },
  pricing: 'freemium',
  tags: ['productivity'],
  features: { submission: { commercial: { plan: 'free', targetReviewSlaHours: 120 } } },
};

assert.deepEqual(
  getMonitorPublicationBlockers(complete),
  [],
  'Core complete submission can publish without editorial evidence',
);
assert.ok(getMonitorPublicationBlockers({ ...complete, thumbnail_url: null }).includes('Screenshot'));
assert.ok(
  getMonitorPublicationBlockers({
    ...complete,
    image_url: 'https://www.google.com/s2/favicons?domain=example.com',
  }).includes('Logo'),
);
assert.ok(getMonitorPublicationBlockers({ ...complete, url: 'javascript:alert(1)' }).includes('Website URL'));
assert.ok(getMonitorPublicationBlockers({ ...complete, pricing: 'unknown' }).includes('Pricing'));
assert.ok(getMonitorPublicationBlockers({ ...complete, tags: ['  '] }).includes('Tags'));
assert.deepEqual(
  getMonitorPublicationBlockers({
    ...complete,
    features: { mediaReview: { needed: true }, submission: { commercial: { plan: 'free' } } },
  }),
  [],
  'Current complete media can clear a stale media-needed flag',
);
assert.ok(
  getMonitorPublicationBlockers({
    ...complete,
    features: { submission: { commercial: { plan: 'standard_paid', paymentConfirmed: false } } },
  }).includes('Priority review payment'),
);
assert.deepEqual(
  getMonitorPublicationBlockers({
    ...complete,
    features: { submission: { commercial: { plan: 'standard_paid', paymentConfirmed: true } } },
  }),
  [],
);
assert.equal(isMonitorPaymentEligible({ plan: 'free' }), true);
assert.equal(isMonitorPaymentEligible({ plan: 'standard_paid' }), false);
assert.equal(isMonitorPaymentEligible({ plan: 'standard_paid', paymentConfirmed: 'true' }), false);
assert.equal(isMonitorPaymentEligible({ plan: 'standard_paid', paymentConfirmed: true }), true);

assert.equal(getSubmissionReviewSlaHours(complete.features), 120);
assert.equal(getSubmissionReviewSlaHours({ submission: { commercial: { targetReviewSlaHours: 48 } } }), 48);
for (const value of [0, -1, 721, 'infinity', null]) {
  assert.equal(getSubmissionReviewSlaHours({ submission: { commercial: { targetReviewSlaHours: value } } }), 120);
}
assert.match(submissionReviewSlaHoursSql, /targetReviewSlaHours/);
assert.match(submissionReviewSlaHoursSql, /ELSE 120/);
assert.equal(getSubmissionOwnershipLabel('account-id', null), 'Submitter linked · Ownership unverified');
assert.equal(getSubmissionOwnershipLabel('account-id', 'pending'), 'Submitter linked · Ownership unverified');
assert.equal(getSubmissionOwnershipLabel('account-id', 'claimed'), 'Owner claimed');

const next = withMonitorPublicationReview(complete.features, 'admin@example.com');
const review = (next.submission as { review: { approvedAt: string; reviewer: string; publishMode: string } }).review;
assert.equal(review.reviewer, 'admin@example.com');
assert.equal(review.publishMode, 'monitor_noindex');
assert.ok(Number.isFinite(Date.parse(review.approvedAt)));
assert.equal(getMonitorReviewDate('2099-01-01'), '2099-01-01');
assert.ok(getMonitorReviewDate(null) > new Date().toISOString().slice(0, 10));

const indexInput: IndexReviewInput = {
  published: true,
  monitor: true,
  qualityScore: 100,
  mediaComplete: true,
  marketValidated: false,
  officialSourceCount: 0,
  independentSignalCount: 0,
  decisionContentComplete: false,
  editorialDatesComplete: false,
  canonicalUnique: true,
  intentUnique: true,
  automatedSeoPassed: true,
  observationComplete: true,
  gscSnapshotDate: '2026-10-03',
  asOfDate: '2026-10-03',
  siteSearchHealth: 'healthy',
  policyPaused: false,
  quotaAvailable: true,
};
assert.equal(evaluateToolIndexReview(indexInput).decision, 'repair_monitor', 'Publication must not grant indexing');

const actions = readFileSync('app/actions/admin/tools.ts', 'utf8');
const publishReady = actions.slice(
  actions.indexOf('export async function publishReadyTools('),
  actions.indexOf('export async function markPendingFollowedUp('),
);
assert.match(
  publishReady,
  /pool\.query\(buildReadyDraftMonitorPublishSql\(evidenceReadyDraftSql\),\s*\[\s*ids,\s*reviewer\.email \|\| reviewer\.id,\s*\]\)/,
);
const batchSql = buildReadyDraftMonitorPublishSql("status = 'draft'");
assert.match(batchSql, /id::text = ANY\(\$1::text\[\]\)/);
assert.match(batchSql, /'reviewer', \$2::text/);
assert.match(batchSql, /page_quality_status = 'monitor'/);
assert.match(batchSql, /next_review_date = CASE/);
assert.match(batchSql, /'publishMode', 'monitor_noindex'/);
assert.match(batchSql, /paymentConfirmed/);
assert.match(batchSql, /owner-draft-2026-12-15/);
assert.match(batchSql, /AND status = 'draft'/);
const approve = actions.slice(
  actions.indexOf('export async function approveTool('),
  actions.indexOf('export async function rejectTool('),
);
assert.match(approve, /getMonitorPublicationBlockers/);
assert.match(approve, /page_quality_status = 'monitor'/);
assert.match(approve, /withMonitorPublicationReview/);
assert.doesNotMatch(approve, /getEvidencePublishGateError|getMarketValidationPublishGateError|continue_index/);
assert.match(actions, /getMonitorPublicationBlockers\(\{ \.\.\.prospectiveTool, features: nextFeaturesForUpdate \}\)/);
assert.match(actions, /created_at <= NOW\(\) - \(\$\{submissionReviewSlaHoursSql\} \* INTERVAL '1 hour'\)/);

async function testBatchPublicationSql() {
  const connectionString = process.env.TEST_DATABASE_URL;
  if (!connectionString) {
    console.log('SKIP PostgreSQL behavior test: TEST_DATABASE_URL is not set');
    return;
  }
  const db = new Client({ connectionString });
  let inTransaction = false;
  try {
    await db.connect();
    await db.query('BEGIN');
    inTransaction = true;
    await db.query('SET LOCAL search_path = pg_temp, pg_catalog');
    await db.query(`CREATE TEMP TABLE tools (
      id text PRIMARY KEY, name text, status text, page_quality_status text,
      next_review_date date, features jsonb, updated_at timestamptz, submitted_by text, created_at timestamptz, url text
    ) ON COMMIT DROP`);
    for (const url of ['https://WWW.Example.com:443/a/', 'http://Example.com:80/a', 'https://Example.com:8443/A?x=1']) {
      const result = await db.query(`SELECT ${entityIdentitySql('$1::text')} AS identity`, [url]);
      assert.equal(result.rows[0].identity, productIdentity(url));
    }
    const legacy = {
      created_at: '2026-12-01T00:00:00Z',
      submitted_by: 'owner',
      features: { submission: { commercial: { plan: 'free' } } },
    };
    const source = {
      type: 'independent_editorial',
      policyVersion: SUBMISSION_POLICY_VERSION,
      candidateId: 'candidate',
      candidateCreatedAt: '2026-12-15T07:00:00Z',
      independenceCheckedAt: '2026-12-15T07:01:00Z',
    };
    const editorial = {
      created_at: '2026-12-15T07:00:00Z',
      submitted_by: null,
      features: { publicationSource: source, editorial: {}, collection: {} },
    };
    const cases: any[] = [
      { id: 'free', ...legacy, expected: true },
      {
        id: 'paid',
        ...legacy,
        features: { submission: { commercial: { plan: 'standard_paid', paymentConfirmed: true } } },
        expected: true,
      },
      {
        id: 'unpaid',
        ...legacy,
        features: { submission: { commercial: { plan: 'standard_paid', paymentConfirmed: false } } },
      },
      {
        id: 'string-paid',
        ...legacy,
        features: { submission: { commercial: { plan: 'standard_paid', paymentConfirmed: 'true' } } },
      },
      {
        id: 'unknown',
        ...legacy,
        features: { submission: { commercial: { plan: 'invented', paymentConfirmed: true } } },
      },
      {
        id: 'new-marker',
        ...legacy,
        features: {
          submission: { source: 'user', policyVersion: SUBMISSION_POLICY_VERSION, commercial: { plan: 'free' } },
        },
      },
      { id: 'after-cutoff', ...legacy, created_at: '2026-12-15T06:00:01Z' },
      {
        id: 'offset-before',
        ...legacy,
        features: { submission: { commercial: { plan: 'free', requestedAt: '2026-12-15T13:59:00+08:00' } } },
        expected: true,
      },
      {
        id: 'offset-after',
        ...legacy,
        features: { submission: { commercial: { plan: 'free', requestedAt: '2026-12-15T14:01:00+08:00' } } },
      },
      { id: 'bad-time', ...legacy, features: { submission: { commercial: { plan: 'free', requestedAt: 'unknown' } } } },
      {
        id: 'legacy-editorial',
        created_at: legacy.created_at,
        submitted_by: null,
        features: { editorial: {}, collection: {}, submission: { review: {} } },
        expected: true,
      },
      { id: 'new-editorial', ...editorial, expected: true },
      { id: 'unknown-source', ...editorial, features: { publicationSource: { type: 'user' } } },
      {
        id: 'unowned-unpaid',
        created_at: legacy.created_at,
        submitted_by: null,
        features: { editorial: {}, submission: { commercial: { plan: 'standard_paid' } } },
      },
      { id: 'empty-source-marker', ...legacy, features: { submission: { source: '', commercial: { plan: 'free' } } } },
      {
        id: 'empty-policy-marker',
        ...legacy,
        features: { submission: { policyVersion: '', commercial: { plan: 'free' } } },
      },
      { id: 'null-source-marker', ...legacy, features: { submission: { source: null, commercial: { plan: 'free' } } } },
      {
        id: 'empty-source',
        ...legacy,
        features: { publicationSource: {}, submission: { commercial: { plan: 'free' } } },
      },
      { id: 'user-origin', ...legacy, created_at: '2026-12-15T06:01:00Z', url: 'https://shared.example/one' },
      { id: 'washed', ...editorial, url: 'https://www.shared.example/one/?a=1' },
      { id: 'distinct-product', ...editorial, url: 'https://shared.example/two', expected: true },
      {
        id: 'earlier-editorial',
        ...editorial,
        url: 'https://shared.example/one',
        features: {
          ...editorial.features,
          publicationSource: { ...source, candidateCreatedAt: '2026-11-01T00:00:00Z' },
        },
        expected: true,
      },
      {
        id: 'alias-origin',
        ...legacy,
        url: 'https://original.example',
        features: {
          submission: { source: 'user', policyVersion: SUBMISSION_POLICY_VERSION, commercial: { plan: 'free' } },
          indexIdentity: { aliases: ['https://renamed.example/product'] },
        },
      },
      { id: 'alias-washed', ...editorial, url: 'https://renamed.example/product' },
    ];
    for (const item of cases) {
      const same = {
        ...item,
        url: item.url || `https://${item.id}.example`,
        features: {
          ...item.features,
          submission: { ...item.features.submission, review: { previousNote: 'retained' } },
        },
      };
      if (!['washed', 'alias-washed'].includes(item.id))
        assert.equal(publicationSourceEligible(same), Boolean(item.expected), `TS source: ${item.id}`);
      await db.query(
        `INSERT INTO tools (id,name,status,page_quality_status,next_review_date,features,submitted_by,created_at,url)
        VALUES ($1,$1,'draft','continue_index',CURRENT_DATE+60,$2,$3,$4,$5)`,
        [item.id, JSON.stringify(same.features), same.submitted_by, same.created_at, same.url],
      );
    }
    await assert.rejects(
      () => assertIndependentEditorial(db, ['https://shared.example/one'], '2026-12-15T07:00:00Z'),
      /User-origin/,
    );
    await assertIndependentEditorial(db, ['https://shared.example/two'], '2026-12-15T07:00:00Z');
    const result = await db.query(batchSql, [cases.map((item) => item.id), 'reviewer@example.com']);
    assert.deepEqual(
      result.rows.map((row) => row.name).sort(),
      cases
        .filter((item) => item.expected)
        .map((item) => item.id)
        .sort(),
    );
    const rows = await db.query(
      'SELECT id, status, page_quality_status, next_review_date, features FROM tools ORDER BY id',
    );
    for (const row of rows.rows) {
      const published = Boolean(cases.find((item) => item.id === row.id).expected);
      assert.equal(row.status, published ? 'published' : 'draft');
      assert.equal(row.page_quality_status, published ? 'monitor' : 'continue_index');
      assert.equal(row.features.submission.review.previousNote, 'retained');
      if (published) {
        assert.equal(row.features.submission.review.reviewer, 'reviewer@example.com');
        assert.equal(row.features.submission.review.publishMode, 'monitor_noindex');
        assert.ok(Number.isFinite(Date.parse(row.features.submission.review.approvedAt)));
      }
    }
    const retry = await db.query(batchSql, [cases.map((item) => item.id), 'reviewer@example.com']);
    assert.equal(retry.rowCount, 0);
  } finally {
    if (inTransaction) await db.query('ROLLBACK').catch(() => undefined);
    await db.end().catch(() => undefined);
  }
}

async function testP0Boundaries() {
  assert.equal(productIdentity('https://www.example.com/a/?x=1'), 'example.com/a');
  assert.notEqual(productIdentity('https://example.com/a'), productIdentity('https://example.com/b'));
  assert.notEqual(productIdentity('https://example.com/A'), productIdentity('https://example.com/a'));
  assert.equal(productIdentity('https://WWW.Example.com:443/a/'), 'example.com/a');
  assert.throws(() => productIdentity('https://user:pass@example.com/a'), /credentials/);
  assert.equal(safeAuthReturnPath('/admin/tools'), '/admin/tools');
  for (const path of [
    '//evil.example',
    '/\\evil.example',
    '/%2f%2fevil.example',
    '/submit%5cfoo',
    'https://evil.example',
    '/api/payments/stripe/checkout?toolId=x',
  ])
    assert.equal(safeAuthReturnPath(path), undefined, path);
  assert.equal(safeAuthReturnPath('/cn/submit?draft=own-id'), '/cn/submit?draft=own-id');
  assert.equal(safeAuthReturnPath('/profile/submissions'), '/profile/submissions');
  const materials = {
    website: 'Example',
    url: 'https://example.com',
    categoryId: 'category',
    description: 'Specific product capability and intended audience. '.repeat(3),
    detail: 'Detailed workflow, limitations and material preparation for a particular product. '.repeat(3),
    tags: 'automation',
    pricing: 'paid',
    imageUrl: 'https://example.com/logo.png',
    thumbnailUrl: 'https://example.com/screenshot.png',
  };
  assert.deepEqual(submissionMaterialGaps(materials), []);
  assert.ok(submissionMaterialGaps({ ...materials, thumbnailUrl: '' }).includes('Screenshot'));
  assert.ok(
    submissionMaterialGaps({ ...materials, description: 'Coming soon '.repeat(20) }).some((gap) =>
      gap.startsWith('Summary'),
    ),
  );
  await assert.rejects(
    () =>
      createStripeCheckoutSession({
        toolId: 'tool',
        toolTitle: 'Tool',
        toolName: 'tool',
        featuredDays: 0,
        fastTrack: false,
        paymentStage: 'review',
        successUrl: 'https://example.com/success',
        cancelUrl: 'https://example.com/cancel',
      }),
    /sales are paused/,
  );
  const originalFetch = globalThis.fetch,
    originalKey = process.env.STRIPE_SECRET_KEY;
  process.env.STRIPE_SECRET_KEY = 'sk_test_fixture';
  const session: any = {
    id: 'cs_test_fixture',
    payment_status: 'paid',
    currency: 'usd',
    amount_total: 900,
    metadata: { tool_id: 'tool', payment_stage: 'review', featured_days: '14', fast_track: 'true' },
  };
  globalThis.fetch = async () => new Response(JSON.stringify(session), { status: 200 });
  try {
    assert.deepEqual(await verifyExistingListingPayment('cs_test_fixture', 'tool'), {
      stage: 'review',
      featuredDays: 14,
    });
    session.metadata.payment_stage = 'featured';
    session.amount_total = 3000;
    assert.deepEqual(await verifyExistingListingPayment('cs_test_fixture', 'tool'), {
      stage: 'featured',
      featuredDays: 14,
    });
    session.amount_total = 900;
    await assert.rejects(() => verifyExistingListingPayment('cs_test_fixture', 'tool'), /amount/);
    session.amount_total = 3000;
    session.metadata.tool_id = 'other';
    await assert.rejects(() => verifyExistingListingPayment('cs_test_fixture', 'tool'), /identity/);
    session.metadata.tool_id = 'tool';
    session.payment_status = 'unpaid';
    await assert.rejects(() => verifyExistingListingPayment('cs_test_fixture', 'tool'), /status/);
    await assert.rejects(() => verifyExistingListingPayment('arbitrary', 'tool'), /session/);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = originalKey;
  }
}

async function testOverdueNotificationSql() {
  if (!process.env.TEST_DATABASE_URL) return;
  const db = new Client({ connectionString: process.env.TEST_DATABASE_URL });
  await db.connect();
  try {
    await db.query('SET search_path=pg_temp,pg_catalog');
    await db.query(
      `CREATE TEMP TABLE tools (id text,name text,status text,features jsonb,created_at timestamptz,updated_at timestamptz); CREATE TEMP TABLE notifications(user_id text,type text,title text,content text,link text,read boolean,created_at timestamptz)`,
    );
    for (const [id, paymentConfirmed, age] of [
      ['overdue', true, 72],
      ['recent', true, 1],
      ['unpaid', false, 200],
    ] as const)
      await db.query(`INSERT INTO tools VALUES($1,$1,'pending',$2,NOW()-($3*INTERVAL '1 hour'),NOW())`, [
        id,
        JSON.stringify({
          submission: {
            commercial: { plan: 'standard_paid', paymentConfirmed, targetReviewSlaHours: 48 },
            protected: 'unchanged',
          },
        }),
        age,
      ]);
    const deps = {
      adminIds: ['real-owner-fixture'],
      connect: async () => ({ query: db.query.bind(db), release: () => {} }),
    };
    assert.deepEqual(await notifyOwnersOfOverduePaidOrders(deps), { success: true, notified: 1 });
    assert.deepEqual(await notifyOwnersOfOverduePaidOrders(deps), { success: true, notified: 0 });
    const notice = await db.query('SELECT * FROM notifications');
    assert.equal(notice.rowCount, 1);
    assert.equal(notice.rows[0].user_id, 'real-owner-fixture');
    assert.match(notice.rows[0].content, /No automatic refund/);
    const row = (await db.query("SELECT features FROM tools WHERE id='overdue'")).rows[0];
    assert.ok(row.features.submission.manualOverdueNotifiedAt);
    assert.equal(row.features.submission.protected, 'unchanged');
    await db.query(
      "DELETE FROM notifications; UPDATE tools SET features=features #- '{submission,manualOverdueNotifiedAt}' WHERE id='overdue'",
    );
    const failDeps = {
      ...deps,
      connect: async () => ({
        query: async (sql: string, params?: any[]) => {
          if (sql.startsWith('INSERT INTO notifications')) throw new Error('fixture delivery failure');
          return db.query(sql, params);
        },
        release: () => {},
      }),
    };
    assert.equal((await notifyOwnersOfOverduePaidOrders(failDeps)).success, false);
    assert.equal(
      (
        await db.query(
          "SELECT features #>> '{submission,manualOverdueNotifiedAt}' AS marker FROM tools WHERE id='overdue'",
        )
      ).rows[0].marker,
      null,
      'Failed delivery must not mark notified',
    );
  } finally {
    await db.end();
  }
}
Promise.all([testBatchPublicationSql(), testP0Boundaries(), testOverdueNotificationSql()]).then(
  () => console.log('Submission monitor publication checks passed'),
  (error) => {
    console.error(error);
    process.exitCode = 1;
  },
);
