import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Client, Pool } from 'pg';
import ts from 'typescript';

import { submissionMaterialGaps } from '../lib/services/submissionMaterials';
import * as sourcePolicy from '../lib/services/submissionPolicy';
import * as precheckService from '../lib/services/submissionPrecheck';
import { effectivePrecheckState } from '../lib/services/submissionPrecheckRules';

function actualFunction(path: string, name: string, deps: Record<string, any>) {
  const text = readFileSync(path, 'utf8'),
    ast = ts.createSourceFile(
      path,
      text,
      ts.ScriptTarget.Latest,
      true,
      path.endsWith('tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
    );
  let found: ts.FunctionDeclaration | undefined;
  const visit = (node: ts.Node) => {
    if (ts.isFunctionDeclaration(node) && node.name?.text === name) found = node;
    ts.forEachChild(node, visit);
  };
  visit(ast);
  assert.ok(found, `${name} exists in actual source`);
  const js = ts.transpileModule(found!.getText(ast).replace(/^export\s+/, ''), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React },
  }).outputText;
  return new Function(...Object.keys(deps), js + `;return ${name};`)(...Object.values(deps));
}
function deferred<T>() {
  let resolve!: (value: T) => void, reject!: (error: Error) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}
async function clientNegatives() {
  const requestKey = { current: undefined as any },
    activeRunKey = { current: undefined as string | undefined },
    currentSnapshot = { current: 'A' };
  let next = 0;
  const calls: any[] = [];
  const changes: any[] = [];
  const requests: any[] = [];
  const runFor = (hash: string) =>
    actualFunction('components/submission/SubmissionPrecheckPanel.tsx', 'run', {
      precheck: { snapshotHash: hash },
      id: 'own-draft',
      requestKey,
      activeRunKey,
      currentSnapshot,
      crypto: { randomUUID: () => `key-${++next}` },
      zh: false,
      setBusy: () => {},
      setError: () => {},
      setNextAt: () => {},
      onChange: (value: any) => changes.push(value),
      precheckOwnSubmission: async (id: string, snapshot: string, key: string) => {
        calls.push({ id, snapshot, key });
        const gate = deferred<any>();
        requests.push(gate);
        return gate.promise;
      },
    });
  const first = runFor('A')();
  requests[0].reject(new Error('network interrupted after server may have completed'));
  await first;
  const retry = runFor('A')();
  assert.equal(calls[0].key, calls[1].key, 'Same snapshot network retry reuses key');
  requests[1].reject(new Error('network interrupted'));
  await retry;
  currentSnapshot.current = 'B';
  const changed = runFor('B')();
  assert.notEqual(calls[2].key, calls[0].key, 'Changed snapshot gets a fresh request key');
  requests[2].resolve({ success: true, precheck: { snapshotHash: 'B' } });
  await changed;
  // A delayed success cannot clear B's still-in-flight key or replace B's state.
  currentSnapshot.current = 'A';
  const old = runFor('A')();
  const oldIndex = requests.length - 1;
  currentSnapshot.current = 'B';
  const fresh = runFor('B')();
  const freshIndex = requests.length - 1,
    freshKey = requestKey.current.key;
  requests[oldIndex].resolve({ success: true, precheck: { snapshotHash: 'A' } });
  await old;
  assert.equal(requestKey.current.key, freshKey);
  assert.equal(currentSnapshot.current, 'B');
  requests[freshIndex].resolve({ success: true, precheck: { snapshotHash: 'B' } });
  await fresh;
  assert.equal(requestKey.current, undefined);
  assert.ok(changes.every((value) => value.snapshotHash === 'B'));
  assert.match(
    readFileSync('components/submission/SubmissionPrecheckPanel.tsx', 'utf8'),
    /currentSnapshot\.current\s*=\s*precheck\.snapshotHash/,
  );
  // Execute the actual save callback: edit B while save A awaits, then receive A.
  const state: any = {
      values: { website: 'A', url: 'https://example.com/product' },
      dirty: false,
      precheck: { snapshotHash: 'before' },
      message: '',
    },
    editRevision = { current: 0 },
    gate = deferred<any>();
  const saveDeps = (submit: any) => ({
    values: state.values,
    authenticated: true,
    localId: null,
    zh: false,
    locale: 'en',
    editRevision,
    setBusy: () => {},
    setError: () => {},
    setMessage: (value: any) => {
      state.message = value;
    },
    setDirty: (value: any) => {
      state.dirty = value;
    },
    setValues: (fn: any) => {
      state.values = fn(state.values);
    },
    setPrecheck: (value: any) => {
      state.precheck = value;
    },
    submitTool: submit,
    window: { history: { replaceState: () => {} } },
  });
  const save = actualFunction(
    'app/[locale]/(with-footer)/submit/SubmitForm.tsx',
    'save',
    saveDeps(async () => gate.promise),
  );
  const pending = save({ preventDefault: () => {}, nativeEvent: {} });
  state.values = { ...state.values, website: 'B' };
  editRevision.current++;
  state.dirty = true;
  gate.resolve({
    success: true,
    toolId: 'original',
    status: 'draft',
    precheck: { snapshotHash: 'A', state: 'precheck_complete' },
  });
  await pending;
  assert.equal(state.values.website, 'B');
  assert.equal(state.values.toolId, 'original');
  assert.equal(state.dirty, true);
  assert.equal(state.precheck.snapshotHash, 'before');
  assert.match(state.message, /later edits are still unsaved/);
  assert.match(readFileSync('app/[locale]/(with-footer)/submit/SubmitForm.tsx', 'utf8'), /editRevision\.current\+\+/);
  const savedB = actualFunction(
    'app/[locale]/(with-footer)/submit/SubmitForm.tsx',
    'save',
    saveDeps(async () => ({ success: true, toolId: 'original', status: 'draft', precheck: { snapshotHash: 'B' } })),
  );
  await savedB({ preventDefault: () => {}, nativeEvent: {} });
  assert.equal(state.dirty, false);
  assert.equal(state.precheck.snapshotHash, 'B');
}
const connectionString = process.env.TEST_DATABASE_URL;
assert.ok(connectionString?.includes('127.0.0.1:49489/'), 'Use isolated local PG only');
const schema = `submission_p1_revision_${randomBytes(6).toString('hex')}`,
  setup = new Client({ connectionString }),
  pool = new Pool({ connectionString, max: 8, options: `-c search_path=${schema},pg_catalog` });
function material(host: string): any {
  const zh = {
    summary:
      '这个人工智能工具为团队整理会议记录，提供需要人工复核的可编辑任务清单，适合注重权限、费用和输入材料边界的小型团队。',
    detail:
      '团队可以使用经过授权的会议记录整理后续任务，并在分享前人工检查每一项生成结果。实际使用需要核对官方资料、权限、计费限制、适合与不适合的工作流程以及模型出错的可能。本案例仅为测试材料，不是账号实测或独立质量批准。',
    task: '会议记录整理为后续任务',
    bestFor: '人工复核的小型团队',
    notFor: '未经授权的敏感资料',
    limitations: '存在模型错误及用量限制',
    pricingNotes: '按官方定价核对当前费用',
    untested: '尚未登录账号实际测试',
  };
  return {
    website: 'Revision fixture tool',
    url: `https://${host}/product`,
    categoryId: 'category',
    description:
      'An AI meeting assistant turns consented transcripts into editable follow-up lists for small teams with human review before sharing.',
    detail:
      'Users supply authorized meeting transcripts and review generated action items before sharing them with a team. Official sources describe plan limits, fees and connection permissions. Sensitive data and model mistakes require separate evaluation. No account login, speed, reliability or cost superiority was tested.',
    tags: 'meetings, automation',
    pricing: 'paid',
    imageUrl: `https://${host}/logo.png`,
    thumbnailUrl: `https://${host}/screen.png`,
    officialSources: `https://${host}/docs\nhttps://${host}/pricing`,
    pricingSourceUrl: `https://${host}/pricing`,
    pricingNotes: 'Paid plans with current usage limits; no account-specific benefits were tested.',
    aiFunction: 'AI creates editable action items from authorized meeting transcripts.',
    task: 'Prepare reviewed follow-up tasks from meeting transcripts.',
    bestFor: 'Small teams reviewing generated notes before sharing.',
    notFor: 'Sensitive or unconsented source recordings.',
    limitations: 'Model output may be wrong; plan limits and source permissions need checking.',
    untested: 'No account login, performance or cost comparison was performed.',
    rightsStatement: 'The owner authorizes these original product logo and real screenshot assets for the preview.',
    rightsSourceUrl: `https://${host}/rights`,
    translations: {
      cn: { ...zh },
      tw: {
        ...zh,
        summary:
          '這個人工智慧工具為團隊整理會議記錄，提供需要人工複核的可編輯任務清單，適合注重權限、費用及輸入材料邊界的小型團隊。',
      },
    },
  };
}
async function insert(id: string, user: string, state = 'draft', legacy = false) {
  const input = material(`${id}.example`),
    extra = precheckService.normalizePrecheckInput(input),
    r: any = {
      id,
      title: { en: input.website },
      url: input.url,
      content: { en: input.description },
      detail: { en: input.detail },
      category_id: 'category',
      tags: ['meetings', 'automation'],
      pricing: 'paid',
      image_url: input.imageUrl,
      thumbnail_url: input.thumbnailUrl,
      status: 'draft',
      submitted_by: user,
      created_at: legacy ? '2026-11-01T00:00:00Z' : new Date().toISOString(),
      features: {
        submission: legacy
          ? { submittedByEmail: 'legacy@fixture.invalid', commercial: { plan: 'free' }, materials: { input: extra } }
          : {
              source: 'user',
              policyVersion: sourcePolicy.SUBMISSION_POLICY_VERSION,
              submittedByEmail: 'test@fixture.invalid',
              commercial: { plan: 'free' },
              materials: { input: extra },
            },
      },
    };
  r.features.submission.precheck = {
    ...precheckService.preparePrecheckSave(undefined, precheckService.precheckMaterialsFromRow(r)),
    state,
    newUserPolicy: !legacy,
  };
  await setup.query(
    `INSERT INTO ${schema}.tools(id,title,url,content,detail,category_id,tags,pricing,image_url,thumbnail_url,status,submitted_by,created_at,features)VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
    [
      id,
      r.title,
      r.url,
      r.content,
      r.detail,
      r.category_id,
      r.tags,
      r.pricing,
      r.image_url,
      r.thumbnail_url,
      r.status,
      user,
      r.created_at,
      r.features,
    ],
  );
  return r;
}
async function row(id: string) {
  return (await setup.query(`SELECT * FROM ${schema}.tools WHERE id=$1`, [id])).rows[0];
}
function saveAction(user: string, connect = () => pool.connect()) {
  return actualFunction('app/actions/submitTool.ts', 'submitTool', {
    getPool: () => ({ connect }),
    requireAuth: async () => ({
      id: user,
      email: 'test@fixture.invalid',
      email_confirmed_at: new Date().toISOString(),
    }),
    ...sourcePolicy,
    ...precheckService,
    effectivePrecheckState,
    submissionMaterialGaps,
    revalidatePath: () => {},
  });
}
async function databaseNegatives() {
  await setup.connect();
  let releaseClaim: () => void = () => {};
  try {
    await setup.query(
      `CREATE SCHEMA ${schema};CREATE TABLE ${schema}.categories(id text);INSERT INTO ${schema}.categories VALUES('category');CREATE TABLE ${schema}.tools(id text PRIMARY KEY DEFAULT gen_random_uuid()::text,name text,title jsonb,url text,content jsonb,detail jsonb,category_id text,tags text[],pricing text,image_url text,thumbnail_url text,status text,submitted_by text,created_at timestamptz DEFAULT NOW(),features jsonb,updated_at timestamptz);CREATE TABLE ${schema}.collection_candidates(id text,tool_id text,normalized_url text,raw_payload jsonb,status text)`,
    );
    await insert('active-one', 'capacity');
    await insert('active-two', 'capacity');
    for (const state of ['rejected', 'duplicate']) {
      const r = await insert(`inactive-${state}`, 'capacity', state),
        input = precheckService.precheckMaterialsFromRow(r);
      const save = saveAction('capacity');
      const before = await row(r.id);
      const unchanged = await save({ ...input, toolId: r.id });
      assert.equal(unchanged.success, true, 'An unchanged inactive original does not consume a new slot');
      assert.equal(unchanged.precheck.state, state);
      const repaired = await save({
        ...input,
        toolId: r.id,
        description: input.description + ' A newly provided workflow detail.',
      });
      assert.equal(repaired.success, false);
      assert.match(repaired.error, /At most two unfinished/);
      assert.deepEqual(
        (await row(r.id)).features.submission.precheck,
        before.features.submission.precheck,
        'Capacity failure must not reopen the inactive record',
      );
    }
    const active = await row('active-one'),
      normal = await saveAction('capacity')({
        ...precheckService.precheckMaterialsFromRow(active),
        toolId: active.id,
        description: active.content.en + ' Updated material.',
      });
    assert.equal(normal.success, true, 'Normal occupied-slot edits remain allowed');
    const legacy = await insert('legacy', 'capacity', 'rejected', true);
    assert.equal(
      (
        await saveAction('capacity')({
          ...precheckService.precheckMaterialsFromRow(legacy),
          toolId: legacy.id,
          description: legacy.content.en + ' New legacy correction.',
        })
      ).success,
      true,
      'Legacy corrections do not acquire a new-policy slot',
    );
    // Actual concurrent aliases plus competing new canonical creation share one short claim lock.
    const a = await insert('alias-a', 'alias-owner-a'),
      b = await insert('alias-b', 'alias-owner-b');
    let mains = 0;
    const networkGate = deferred<void>(),
      firstClaim = deferred<number>(),
      secondClaim = deferred<number>(),
      thirdClaim = deferred<number>(),
      claimGate = deferred<void>();
    releaseClaim = () => claimGate.resolve();
    let claims = 0;
    function fetchFor(challenge: string) {
      return async (url: string, kind: string) => {
        if (url.endsWith('/product')) {
          mains++;
          if (mains === 2) networkGate.resolve();
          await networkGate.promise;
        }
        const parsed = new URL(url);
        parsed.hostname = 'canonical.example';
        return {
          url,
          finalUrl: parsed.toString(),
          status: 200,
          contentType: kind === 'image' ? 'image/png' : 'text/html',
          bytes: 100,
          sha256: 'f'.repeat(64),
          checkedAt: new Date().toISOString(),
          ...(kind === 'image'
            ? { width: 640, height: 480 }
            : {
                text: url.endsWith('aibesttool-verification.txt')
                  ? challenge
                  : 'AI meeting product with published fees and human review.',
              }),
        };
      };
    }
    const connectClaim = async () => {
      const db = await pool.connect();
      return {
        release: () => db.release(),
        query: async (sql: string, params?: any[]) => {
          const claim = sql === precheckService.accountLockSql && params?.[0] === precheckService.ENTITY_CLAIM_KEY;
          const n = claim ? ++claims : 0;
          const pending = db.query(sql, params);
          if (n === 2) secondClaim.resolve((db as any).processID);
          if (n === 3) thirdClaim.resolve((db as any).processID);
          const result = await pending;
          if (n === 1) {
            firstClaim.resolve((db as any).processID);
            await claimGate.promise;
          }
          return result;
        },
      };
    };
    const check = async (r: any) => {
      const client = await connectClaim();
      try {
        return await precheckService.runOwnedPrecheck(
          client as any,
          { id: r.submitted_by },
          r.id,
          r.features.submission.precheck.snapshotHash,
          randomUUID(),
          fetchFor(r.features.submission.precheck.ownershipChallenge) as any,
        );
      } finally {
        client.release();
      }
    };
    const calls = [check(a), check(b)];
    const holder = await firstClaim.promise;
    assert.equal(mains, 2, 'Both remote checks complete before claiming; network is not globally serialized');
    const waiter = await secondClaim.promise;
    const newCanonical = material('canonical.example');
    const saving = saveAction('canonical-creator', connectClaim as any)(newCanonical);
    const creator = await thirdClaim.promise;
    for (const pid of [waiter, creator]) {
      let blocked = false;
      for (let attempt = 0; attempt < 30 && !blocked; attempt++) {
        blocked = (await setup.query('SELECT $1::int=ANY(pg_blocking_pids($2::int)) AS blocked', [holder, pid])).rows[0]
          .blocked;
        if (!blocked) await new Promise((resolve) => setTimeout(resolve, 5));
      }
      assert.equal(blocked, true, 'Both competing final alias and new creation wait on the same claim owner');
    }
    releaseClaim();
    const results = await Promise.all(calls);
    const created = await saving;
    assert.deepEqual(results.map((x) => x.state).sort(), ['duplicate', 'precheck_complete']);
    assert.equal(created.success, false);
    assert.match(created.error, /already has a record/);
    const persisted = await Promise.all([row(a.id), row(b.id)]);
    assert.equal(
      persisted.filter((r) =>
        r.features.submission.precheck.entityAliases?.some(
          (url: string) => url === 'https://canonical.example/product',
        ),
      ).length,
      1,
      'Only accepted final alias is persisted',
    );
    assert.equal(
      (
        await setup.query(
          `SELECT COUNT(*)::int AS count FROM ${schema}.tools WHERE url='https://canonical.example/product'`,
        )
      ).rows[0].count,
      0,
    );
    const policyClient = await pool.connect();
    try {
      await assert.rejects(
        () =>
          sourcePolicy.assertIndependentEditorial(
            policyClient,
            ['https://canonical.example/product'],
            new Date(Date.now() + 1000).toISOString(),
          ),
        /User-origin/,
      );
    } finally {
      policyClient.release();
    }
  } finally {
    releaseClaim();
    await pool.end();
    await setup.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await setup.end();
  }
}
async function main() {
  await clientNegatives();
  await databaseNegatives();
  console.log(
    'P1 revision PASS: snapshot-bound request retry, edited-during-save protection, inactive-slot capacity, concurrent canonical alias/new-creation claim. No production or external HTTP.',
  );
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
