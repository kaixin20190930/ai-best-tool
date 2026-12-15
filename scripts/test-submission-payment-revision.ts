import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Client, Pool } from 'pg';
import ts from 'typescript';

import { safeAuthReturnPath } from '../lib/navigation/localizedPaths';
import { buildListingPaymentConfirmation } from '../lib/services/stripe';
import { hasFeaturedPayment } from '../lib/services/submissionPolicy';

// Compile only the actual functions under review; substitute external Stripe/auth/cache dependencies.
const raw = readFileSync('app/actions/admin/tools.ts', 'utf8');
const ast = ts.createSourceFile('tools.ts', raw, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
const names = [
  'getRecord',
  'getCommercialFeature',
  'getFeaturedDurationDays',
  'buildCommercialStateForCurrentStatus',
  'activateCommercialPlacementBySystem',
  'markCommercialPaymentFailedBySystem',
];
const functions = ast.statements.filter(
  (node) => ts.isFunctionDeclaration(node) && names.includes(node.name?.text || ''),
);
assert.equal(functions.length, names.length);
const compiled = ts.transpileModule(functions.map((node) => node.getText(ast).replace(/^export\s+/, '')).join('\n'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText;
const factory = new Function(
  'getPool',
  'verifyExistingListingPayment',
  'requireAdmin',
  'hasFeaturedPayment',
  'revalidateAdminToolPaths',
  'revalidatePublicToolPaths',
  compiled + '\nreturn {activate:activateCommercialPlacementBySystem,fail:markCommercialPaymentFailedBySystem};',
);

async function run() {
  for (const path of [
    '/submit/../api/payments/stripe/checkout?toolId=x',
    '/submit/%2e%2e/api/payments/stripe/checkout?toolId=x',
    '/cn/submit/.%2e/api/monitor/x',
    '/profile/./submissions',
  ])
    assert.equal(safeAuthReturnPath(path), undefined, path);
  assert.equal(safeAuthReturnPath('/cn/submit?draft=own-id&intent=repair'), '/cn/submit?draft=own-id&intent=repair');
  assert.equal(safeAuthReturnPath('/admin/tools'), '/admin/tools');
  const connectionString = process.env.TEST_DATABASE_URL;
  assert.ok(connectionString?.includes('127.0.0.1:49489/'), 'Use the controller isolated local DB only');
  const setup = new Client({ connectionString });
  await setup.connect();
  const schema = `p0_payment_revision_${randomBytes(6).toString('hex')}`;
  const pool = new Pool({ connectionString, max: 4, options: `-c search_path=${schema},pg_catalog` });
  let firstReadResolve: () => void = () => {};
  const firstRead = new Promise<void>((resolve) => {
    firstReadResolve = resolve;
  });
  let releaseFirst: () => void = () => {};
  const firstGate = new Promise<void>((resolve) => {
    releaseFirst = resolve;
  });
  let holdFirst = true,
    updates = 0,
    readAttempts = 0,
    firstPid = 0;
  let secondAttemptResolve: (pid: number) => void = () => {};
  const secondAttempt = new Promise<number>((resolve) => {
    secondAttemptResolve = resolve;
  });
  let holdFailedRead = false;
  let failedReadResolve: () => void = () => {};
  let releaseFailedRead: () => void = () => {};
  let failedGate = Promise.resolve();
  const depsPool = {
    query: async (sql: string, params?: any[]) => {
      const result = await pool.query(sql, params);
      if (sql.startsWith('SELECT features FROM tools') && holdFailedRead) {
        holdFailedRead = false;
        failedReadResolve();
        await failedGate;
      }
      return result;
    },
    connect: async () => {
      const db = await pool.connect();
      return {
        release: () => db.release(),
        query: async (sql: string, params?: any[]) => {
          const isRead = sql.includes('SELECT name, status, features');
          const attempt = isRead ? ++readAttempts : 0;
          const pending = db.query(sql, params);
          if (attempt === 1) firstPid = (db as any).processID;
          if (attempt === 2) secondAttemptResolve((db as any).processID);
          const result = await pending;
          if (sql.includes('SELECT name, status, features') && holdFirst) {
            holdFirst = false;
            firstReadResolve();
            await firstGate;
          }
          if (sql.startsWith('UPDATE tools SET features')) updates++;
          return result;
        },
      };
    },
  };
  const verify = async (transactionId: string) => ({
    stage: transactionId.startsWith('cs_featured') ? 'featured' : 'review',
    featuredDays: transactionId.startsWith('cs_featured') ? 7 : 0,
  });
  const { activate, fail } = factory(
    () => depsPool,
    verify,
    async () => ({ id: 'owner' }),
    hasFeaturedPayment,
    () => {},
    () => {},
  );
  try {
    await setup.query(`CREATE SCHEMA ${schema}`);
    await setup.query(
      `CREATE TABLE ${schema}.tools(id text,name text,status text,features jsonb,updated_at timestamptz)`,
    );
    await setup.query(`INSERT INTO ${schema}.tools VALUES ('tool','legacy-tool','published',$1,NOW())`, [
      JSON.stringify({
        protected: 'retained',
        submission: {
          commercial: {
            plan: 'standard_paid',
            paymentConfirmed: true,
            transactionId: 'cs_original_review',
            featuredDaysRequested: 7,
            isSponsoredPlacement: false,
          },
        },
      }),
    ]);
    const featured = activate('tool', 'cs_featured');
    await firstRead;
    // Review replay starts while featured owns the latest-row transaction lock.
    const review = activate('tool', 'cs_review');
    const secondPid = await secondAttempt;
    let blocked = false;
    for (let attempt = 0; attempt < 30 && !blocked; attempt++) {
      blocked = (await setup.query('SELECT $1::int = ANY(pg_blocking_pids($2::int)) AS blocked', [firstPid, secondPid]))
        .rows[0].blocked;
      if (!blocked) await new Promise((resolve) => setTimeout(resolve, 5));
    }
    assert.equal(blocked, true, 'Review callback must wait for the in-flight featured row transaction');
    releaseFirst();
    const [featuredResult, reviewResult] = await Promise.all([featured, review]);
    assert.equal(featuredResult.success, true);
    assert.equal(reviewResult.success, true);
    const read = async () =>
      (await setup.query(`SELECT features FROM ${schema}.tools WHERE id='tool'`)).rows[0].features;
    const committed = await read();
    const commercial = committed.submission.commercial;
    assert.equal(committed.protected, 'retained');
    assert.equal(commercial.paymentConfirmed, true);
    assert.equal(commercial.transactionId, 'cs_review');
    assert.equal(commercial.featuredPaymentConfirmed, true);
    assert.equal(commercial.featuredTransactionId, 'cs_featured');
    assert.equal(commercial.isSponsoredPlacement, true);
    const exactWindow = [commercial.featuredActiveFrom, commercial.featuredUntil];
    assert.ok(exactWindow.every((value) => typeof value === 'string'));
    assert.deepEqual(
      [reviewResult.entitlement.featuredActiveFrom, reviewResult.entitlement.featuredUntil],
      exactWindow,
    );
    const firstWrites = updates;
    assert.equal(firstWrites, 2);
    const replay = await Promise.all([activate('tool', 'cs_review'), activate('tool', 'cs_featured')]);
    assert.ok(replay.every((result) => result.success));
    assert.equal(updates, firstWrites, 'Idempotent replay performs no feature writes');
    const after = (await read()).submission.commercial;
    assert.deepEqual(
      [after.featuredActiveFrom, after.featuredUntil],
      exactWindow,
      'Reordered duplicates never extend or erase a window',
    );
    const reviewReceipt = buildListingPaymentConfirmation('Legacy tool', reviewResult);
    assert.match(reviewReceipt, /does not include featured placement/);
    assert.doesNotMatch(reviewReceipt, /placement is now active|will begin after approval|placement is active/);
    assert.match(buildListingPaymentConfirmation('Legacy tool', featuredResult), /approved placement is active until/);
    assert.match(
      buildListingPaymentConfirmation('Legacy tool', {
        paymentStage: 'featured',
        entitlement: { featuredPaid: true, active: false, featuredUntil: null },
      }),
      /Placement is not active/,
    );
    for (const stage of ['review', 'featured']) {
      const id = `failure-race-${stage}`;
      await setup.query(`INSERT INTO ${schema}.tools VALUES ($1,$1,'pending',$2,NOW())`, [
        id,
        JSON.stringify({
          protected: 'failure-race-retained',
          submission: { commercial: { plan: 'standard_paid', paymentConfirmed: false, featuredDaysRequested: 7 } },
        }),
      ]);
      const staleRead = new Promise<void>((resolve) => {
        failedReadResolve = resolve;
      });
      failedGate = new Promise<void>((resolve) => {
        releaseFailedRead = resolve;
      });
      holdFailedRead = true;
      const failure = fail(id, 'cs_failed', stage);
      await staleRead;
      const success = await activate(id, stage === 'featured' ? 'cs_featured_only' : 'cs_review');
      assert.equal(success.success, true);
      const committedSuccess = (await setup.query(`SELECT features FROM ${schema}.tools WHERE id=$1`, [id])).rows[0]
        .features;
      releaseFailedRead();
      assert.equal((await failure).success, true);
      const afterFailure = (await setup.query(`SELECT features FROM ${schema}.tools WHERE id=$1`, [id])).rows[0]
        .features;
      assert.deepEqual(
        afterFailure,
        committedSuccess,
        'An earlier failed-payment snapshot must not overwrite a committed review OR featured proof',
      );
    }
    console.log(
      'Submission P0 auth normalization, actual payment transaction/replay, stale-failure guard and receipt checks passed',
    );
  } finally {
    releaseFirst();
    releaseFailedRead();
    await pool.end();
    await setup.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await setup.end();
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
