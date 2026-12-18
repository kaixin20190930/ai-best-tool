import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import isVerified from '../lib/services/intelligence/claimVerification';
import { extractProductEvidence } from '../lib/services/intelligence/evidenceExtractor';
import type { ExtractedPricingPlanCandidate } from '../lib/services/intelligence/types';

const plans = (html: string) =>
  extractProductEvidence({ url: 'https://example.test/pricing', pageType: 'pricing', html })
    .claims.filter((c) => c.claimType === 'pricing_plan')
    .map((c) => c.claimValue as ExtractedPricingPlanCandidate);
const card = (text: string) => `<main><section><h2>Pro</h2>${text}</section></main>`;
if (process.argv.includes('--regions-only')) {
  assert.equal(
    plans('<main><div><section><h2>Pro</h2><p>No public pricing</p></section><section>$99/month</section></div></main>')
      .length,
    0,
  );
  assert.equal(
    plans('<main><div><div><h2>Pro</h2><p>No public pricing</p></div><div>$99/month</div></div></main>').length,
    0,
  );
  assert.equal(plans('<main><div><div role="region"><h2>Pro</h2></div><div>$99/month</div></div></main>').length, 0);
  assert.equal(
    plans('<main><section><div><h2>Pro</h2></div><p>€20/month</p></section></main>')[0].offers[0].amount,
    '20',
  );
  console.log('PASS: 4 local-plan-region boundary assertions.');
  process.exit(0);
}

assert.equal(plans('<main><div><h2>Pro</h2></div><section><h2>Other</h2>$99/month</section></main>').length, 1);
assert.equal(plans(card('<p><span>$0</span><span>500 credits</span></p>'))[0]?.priceText, null);
assert.equal(plans(card('<p><span>€</span><span>20</span>/month</p>'))[0].offers[0].amount, '20');
assert.equal(plans(card('<p>$1,200.50 per year</p>'))[0].offers[0].amount, '1200.50');
assert.equal(plans(card('<p><del>$99/month</del>$20/month</p>'))[0].offers.length, 1);
assert.equal(plans(card('<p hidden>$1/month</p><p>$20/month</p>'))[0].offers[0].amount, '20');
assert.equal(plans(card('<p>$20/month billed annually</p>'))[0].priceText, null);
assert.equal(plans(card('<p>$10 first month, then $20/month</p>'))[0].priceText, null);
assert.deepEqual(
  plans(card('<p>$10 first month, then $20/month</p>'))[0].offers.map((o) => o.kind),
  ['promotional', 'renewal'],
);
assert.equal(plans(card('<p>$20 per seat per month, minimum 3 seats</p>'))[0].offers[0].minimumSeats, 3);
assert.equal(plans(card('<p>$20 per month</p>'))[0].offers[0].currency, null);
assert.equal(plans(card('<p>Contact sales</p>'))[0].priceText, null);
assert.equal(plans(card('<p>$20/month, no free trial</p>'))[0].trial, false);
assert.equal(plans(card('<p>$20/month</p>') + '<footer>Free trial for everyone</footer>')[0].trial, null);
assert.equal(plans(card('<p>$20/month; feature free trial</p>'))[0].trial, null);
assert.equal(plans(card('<p>$20/month</p><button><span>Start free trial</span></button>'))[0].trial, null);
assert.equal(plans(card('<p>$20/month</p><span>Start free trial</span>'))[0].trial, null);
assert.equal(plans(card('<p>$20/month. Includes a 14-day free trial.</p>'))[0].trial, true);
assert.equal(plans(card('<p>$20/month billed yearly</p>'))[0].priceText, null);
assert.equal(
  plans('<main><section><h2>Pro</h2><p>No public pricing</p></section><footer>$99/month</footer></main>').length,
  0,
);
assert.equal(plans(card('<p>1 299 € per month</p>'))[0]?.priceText, null);
assert.equal(plans(card('<p>First 3 months $10/month</p>'))[0].priceText, null);
assert.equal(plans(card('<p>$20/month</p>'))[0].candidateOnly, true);
assert.equal(
  isVerified({
    verificationStatus: 'verified',
    conflictStatus: 'none',
    claimValue: plans(card('<p>$20/month</p>'))[0],
  } as any),
  false,
);
assert(
  plans('<main><section><h2>Pro</h2>$12/month</section><section><h2>Pro</h2>$27/month</section></main>').every(
    (p) => p.priceText === null,
  ),
);
assert.equal(plans(card('<p>€20,50/month</p>'))[0]?.priceText, null);
// Read only the explicitly supplied public HTML and expected annotations. No model scripts or credentials.
async function replayFrozenFixtures() {
  const source = process.env.PRICING_FIXTURES_DIR;
  const baseline = process.env.PRICING_BASELINE_FILE;
  if (!source || !baseline) {
    console.log('PASS: 26 pricing boundaries; fixed-set replay requires explicit local fixture/baseline paths.');
    return;
  }
  const { extractProductEvidence: original } = (await import(baseline)) as {
    extractProductEvidence: typeof extractProductEvidence;
  };
  const synthetic = JSON.parse(fs.readFileSync(path.join(source, 'synthetic.json'), 'utf8'));
  const cases = [
    ...JSON.parse(fs.readFileSync(path.join(source, 'cases.json'), 'utf8')),
    ...JSON.parse(fs.readFileSync(path.join(source, 'holdout/cases.json'), 'utf8')),
  ];
  const rows = cases.map((item: any) => {
    const file =
      item.kind === 'synthetic'
        ? null
        : path.join(
            source,
            fs.existsSync(path.join(source, 'public', item.id + '.html')) ? 'public' : 'holdout/public',
            item.id + '.html',
          );
    const html = file ? fs.readFileSync(file, 'utf8') : synthetic[item.id];
    const result = extractProductEvidence({ url: item.url, html, pageType: 'pricing' });
    const old = original({ url: item.url, html, pageType: 'pricing' });
    const target = result.claims
      .filter((c) => c.claimType === 'pricing_plan')
      .map((c) => c.claimValue as ExtractedPricingPlanCandidate)
      .filter((p) => p.name.toLowerCase() === item.prompt.plan.toLowerCase());
    const oldTarget = old.claims
      .filter((c) => c.claimType === 'pricing_plan')
      .map((c) => c.claimValue as { name: string; priceText: string })
      .filter((p) => p.name.toLowerCase() === item.prompt.plan.toLowerCase());
    const expected = item.expected;
    const matching = target.filter(
      (p) =>
        p.priceText &&
        p.offers.length === 1 &&
        Number(p.offers[0].amount) === expected.amount &&
        p.offers[0].symbol === expected.currency,
    );
    const fieldMatch = matching.some((p) => {
      const o = p.offers[0];
      return (
        o.period === (expected.billing === 'once' ? 'one_time' : expected.billing) &&
        (expected.per_seat ? o.unit === 'seat' : o.unit !== 'seat') &&
        p.trial === expected.trial
      );
    });
    return {
      id: item.id,
      kind: item.kind,
      htmlSha256: createHash('sha256').update(html).digest('hex'),
      originalTargetValues: oldTarget.map((p) => p.priceText),
      newTargetValues: target.map((p) => p.priceText),
      amountSymbolMatch: matching.length > 0,
      strictKnownFieldsMatch: fieldMatch,
      abstained: !target.some((p) => p.priceText),
      reasons: target.flatMap((p) => p.reasons),
      originalLabel: item.base,
      originalExpected: expected,
    };
  });
  const stats = (kind: string) => {
    const a = rows.filter((x) => x.kind === kind);
    return {
      total: a.length,
      originalLabels: Object.fromEntries(
        Array.from(new Set(a.map((x) => x.originalLabel))).map((label) => [
          label,
          a.filter((x) => x.originalLabel === label).length,
        ]),
      ),
      amountSymbolMatch: a.filter((x) => x.amountSymbolMatch).length,
      strictKnownFieldsMatch: a.filter((x) => x.strictKnownFieldsMatch).length,
      abstained: a.filter((x) => x.abstained).length,
      selected: a.filter((x) => !x.abstained).length,
    };
  };
  const out = {
    status: 'PASS',
    directBoundaryAssertions: 26,
    real: stats('public'),
    synthetic: stats('synthetic'),
    notes:
      'Original-label and corrected-known-field views retained separately; strict requires explicitly evidenced trial and units, unknown is abstention not false. Candidate-only values never verified/public. No model, network or production writes.',
    rows,
  };
  fs.writeFileSync(
    '.local/gsc/operations/submission-r1-regression-2026-12-18.json',
    JSON.stringify(out, null, 2) + '\n',
  );
  console.log(
    JSON.stringify({ status: out.status, directBoundaryAssertions: 26, real: out.real, synthetic: out.synthetic }),
  );
}
replayFrozenFixtures().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
