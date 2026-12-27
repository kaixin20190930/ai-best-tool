import { config } from 'dotenv';

import { getPool } from '../db/neon/client';
import { getAdminEmails } from '../lib/auth/admin';
import { submissionPrecheckWeekly } from '../lib/services/submissionPrecheckWeekly';

config({ path: '.env.local', quiet: true });
config({ path: '.env', quiet: true });
async function main() {
  const args = process.argv.slice(2).filter((arg) => arg !== '--');
  let end = '',
    liveSince: string | undefined;
  for (let index = 0; index < args.length; index++) {
    if (args[index] === '--end') end = args[++index];
    else if (args[index] === '--tz') {
      if (args[++index] !== 'Asia/Shanghai') throw new Error('Only Asia/Shanghai is supported.');
    } else if (args[index] === '--live-since') {
      liveSince = args[++index];
      if (!Number.isFinite(Date.parse(liveSince))) throw new Error('Use the exact verified deployment timestamp.');
    } else if (args[index] !== '--json') throw new Error(`Unknown argument ${args[index]}`);
  }
  if (!end) throw new Error('Required: --end YYYY-MM-DD');
  const pool = getPool(),
    client = await pool.connect();
  try {
    await client.query('BEGIN TRANSACTION READ ONLY');
    const result = await client.query(
      `SELECT id,submitted_by,created_at,status,jsonb_build_object('publicationSource',features->'publicationSource','submission',jsonb_build_object('source',features #> '{submission,source}','policyVersion',features #> '{submission,policyVersion}','precheck',features #> '{submission,precheck}')) AS features
  FROM tools WHERE submitted_by IS NOT NULL AND features #> '{submission,precheck}' IS NOT NULL
  AND lower(COALESCE(features #>> '{submission,submittedByEmail}',''))<>ALL($1::text[])
  AND lower(COALESCE(features #>> '{submission,submittedByEmail}','')) !~ '(test|qa|@example[.]|localhost)' ORDER BY created_at DESC LIMIT 5001`,
      [getAdminEmails()],
    );
    const flow = await client.query(
      `SELECT timestamp,metadata FROM analytics WHERE event_type='submission_flow' AND metadata->>'flow'='listing-v1'
      AND timestamp >= $1::timestamptz - interval '28 days' AND timestamp < $1::timestamptz ORDER BY timestamp LIMIT 10001`,
      [end + 'T00:00:00+08:00'],
    );
    const editorial = await client.query(
      `SELECT created_at,status FROM tools WHERE submitted_by IS NULL
      AND features #>> '{publicationSource,type}'='independent_editorial'
      AND created_at >= $1::timestamptz - interval '28 days' AND created_at < $1::timestamptz`,
      [end + 'T00:00:00+08:00'],
    );
    await client.query('COMMIT');
    const report = {
      ...submissionPrecheckWeekly(
        result.rows.slice(0, 5000),
        end,
        liveSince,
        flow.rows.length > 10000 ? [] : flow.rows,
        editorial.rows,
      ),
      coverage: {
        maximumRows: 5000,
        flowTruncated: flow.rows.length > 10000,
        truncated: result.rows.length > 5000,
        knownInternalEmailsExcluded: true,
        otherAccountIndependence: 'unavailable',
      },
    };
    console.log(JSON.stringify(report, null, 2));
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}
main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
