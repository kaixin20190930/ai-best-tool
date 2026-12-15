import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Client } from 'pg';

import { entityIdentitySql, productIdentity } from '../lib/services/submissionPolicy';

// Exercise the exact transaction lock statement used by submitTool, with two real sessions.
const source = readFileSync('app/actions/submitTool.ts', 'utf8');
const lockSql = source.match(/client\.query\('([^']*pg_advisory_xact_lock[^']*)'/)?.[1];
assert.ok(lockSql, 'The submit action must acquire an entity transaction lock');
assert.ok(
  source.indexOf(lockSql) < source.indexOf('if (input.toolId)'),
  'Both edit and create lock before reading rows',
);
const connectionString = process.env.TEST_DATABASE_URL;
assert.ok(connectionString?.includes('127.0.0.1:49489/'), 'Run only on the controller isolated local database');
const first = new Client({ connectionString });
const second = new Client({ connectionString });
const schema = `p0_draft_concurrency_${randomBytes(6).toString('hex')}`;
const canonical = productIdentity('https://www.example.com:443/product/?utm_source=fixture');
const lockKey = `tool-submission:${canonical}`;
let schemaCreated = false;
async function test() {
  await Promise.all([first.connect(), second.connect()]);
  try {
    await first.query(`CREATE SCHEMA ${schema}`);
    schemaCreated = true;
    await first.query(`CREATE TABLE ${schema}.tools (id text, submitted_by text, status text, url text)`);
    await Promise.all([
      first.query(`SET search_path=${schema},pg_catalog`),
      second.query(`SET search_path=${schema},pg_catalog`),
    ]);
    await first.query('BEGIN');
    await first.query(lockSql!, [lockKey]);
    const absent = await first.query(
      `SELECT id,submitted_by,status FROM tools WHERE ${entityIdentitySql('url')}=$1 LIMIT 1`,
      [canonical],
    );
    assert.equal(absent.rowCount, 0);
    const firstPid = (await first.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
    const secondPid = (await second.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
    await second.query('BEGIN');
    // The second account starts saving before the first transaction inserts or commits.
    let loserResult: 'blocked_existing_record' | 'duplicate_insert' | undefined;
    const loser = (async () => {
      await second.query(lockSql!, [`tool-submission:${productIdentity('https://example.com/product')}`]);
      const existing = await second.query(
        `SELECT id,submitted_by,status FROM tools WHERE ${entityIdentitySql('url')}=$1 LIMIT 1`,
        [canonical],
      );
      if (existing.rowCount) {
        assert.equal(existing.rows[0].submitted_by, 'account-one');
        loserResult = 'blocked_existing_record';
        await second.query('ROLLBACK');
        return;
      }
      await second.query("INSERT INTO tools VALUES ('second','account-two','draft','https://example.com/product')");
      await second.query('COMMIT');
      loserResult = 'duplicate_insert';
    })();
    let blocked = false;
    for (let attempt = 0; attempt < 30 && !blocked; attempt++) {
      blocked = (await first.query('SELECT $1::int = ANY(pg_blocking_pids($2::int)) AS blocked', [firstPid, secondPid]))
        .rows[0].blocked;
      if (!blocked) await new Promise((resolve) => setTimeout(resolve, 5));
    }
    assert.equal(blocked, true, 'The competing save must wait on the first transaction before checking existence');
    await first.query("INSERT INTO tools VALUES ('first','account-one','draft','https://www.example.com/product/')");
    await first.query('COMMIT');
    await loser;
    assert.equal(loserResult, 'blocked_existing_record');
    assert.equal((await first.query('SELECT COUNT(*)::int AS count FROM tools')).rows[0].count, 1);
    // Original-record repair takes the same lock, then the owner-bound row lock.
    await first.query('BEGIN');
    await first.query(lockSql!, [lockKey]);
    assert.equal(
      (await first.query('SELECT id FROM tools WHERE id=$1 AND submitted_by=$2 FOR UPDATE', ['first', 'account-one']))
        .rowCount,
      1,
    );
    assert.equal(
      (await first.query('SELECT id FROM tools WHERE id=$1 AND submitted_by=$2 FOR UPDATE', ['first', 'account-two']))
        .rowCount,
      0,
    );
    await first.query('ROLLBACK');
    console.log('Submission draft concurrent first-save and original-record owner lock checks passed');
  } finally {
    await Promise.all([
      first.query('ROLLBACK').catch(() => undefined),
      second.query('ROLLBACK').catch(() => undefined),
    ]);
    if (schemaCreated) await first.query(`DROP SCHEMA ${schema} CASCADE`);
    await Promise.all([first.end(), second.end()]);
  }
}
test().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
