import { createHash } from 'node:crypto';

import { record } from './submissionPolicy';
import { effectivePrecheckState, PRECHECK_RULES_VERSION } from './submissionPrecheckRules';

export function submissionPrecheckWeekly(rows: any[], end: string, liveSince?: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(end)) throw new Error('Use --end YYYY-MM-DD (exclusive Asia/Shanghai midnight).');
  const endAt = Date.parse(`${end}T00:00:00+08:00`);
  if (!Number.isFinite(endAt) || new Date(`${end}T00:00:00Z`).toISOString().slice(0, 10) !== end)
    throw new Error('Invalid period end');
  const digest = (id: string) => createHash('sha256').update(`submission-account:${id}`).digest('hex');
  function period(days: number, until = endAt) {
    const start = until - days * 86400000,
      accounts = new Set<string>(),
      entities = new Set<string>(),
      intentAccounts = new Set<string>(),
      states: Record<string, number> = {},
      reasons: Record<string, number> = {},
      events: Record<string, number> = {},
      seen = new Set<string>();
    let chargedRemoteAttempts = 0;
    for (const row of rows) {
      const p = record(record(record(row.features).submission).precheck);
      if (p.rulesVersion !== PRECHECK_RULES_VERSION) continue;
      const account = digest(String(row.submitted_by));
      for (const event of p.events || []) {
        const at = Date.parse(event.at);
        if (
          at < start ||
          at >= until ||
          (liveSince && at < Date.parse(liveSince)) ||
          seen.has(`${row.id}:${event.key}`)
        )
          continue;
        seen.add(`${row.id}:${event.key}`);
        accounts.add(account);
        entities.add(createHash('sha256').update(`product:${row.id}`).digest('hex'));
        events[event.kind] = (events[event.kind] || 0) + 1;
        for (const code of event.codes || []) reasons[code] = (reasons[code] || 0) + 1;
        if (event.charged) chargedRemoteAttempts++;
        if (event.kind === 'intent_confirmed') intentAccounts.add(account);
      }
      if (p.createdAt && Date.parse(p.createdAt) >= start && Date.parse(p.createdAt) < until) {
        const state = effectivePrecheckState(p, until);
        states[state] = (states[state] || 0) + 1;
      }
    }
    return {
      startInclusive: new Date(start).toISOString(),
      endExclusive: new Date(until).toISOString(),
      windowComplete: until <= Date.now(),
      accountCount: accounts.size,
      entityCount: entities.size,
      chargedRemoteAttempts,
      onSiteInterestAccounts: intentAccounts.size,
      events,
      currentRetainedStatesForCreatedCohort: states,
      reasonCounts: reasons,
    };
  }
  return {
    schemaVersion: 1,
    policy: 'P1 noncharging preview and interest',
    rulesVersion: PRECHECK_RULES_VERSION,
    timezone: 'Asia/Shanghai',
    actualLiveSince: liveSince || null,
    liveSinceSource: liveSince
      ? 'explicit coordinator deployment evidence parameter'
      : 'No verified deployment time supplied; rules date is not a launch time',
    dataAsOf: new Date().toISOString(),
    newCheckoutEnabled: false,
    automaticPublishingEnabled: false,
    currentWeek: period(7),
    previousWeek: period(7, endAt - 7 * 86400000),
    rolling28Days: period(28),
    unknowns: {
      independentBuyers: { value: null, reason: 'account independence not established' },
      qualifiedPriceExposure: { value: null, reason: 'no sellable offer or exposure instrumentation' },
      merchantRevenue: {
        value: null,
        reason: 'P1 does not charge and production merchant reconciliation is outside this report',
      },
      ownerMinutes: { value: null, reason: 'not timed' },
      allHumanMinutes: { value: null, reason: 'not timed' },
      independentQa: { value: null, reason: 'no first-ten real snapshot QA represented' },
      history:
        'bounded per-object audit history; pre-save anonymous abandonment, capacity blocks and rejected pre-save duplicate attempts are unavailable',
    },
    limits:
      'Interest is not a quote, order, sale or growth. No raw email, user id, URL, text, payment reference, IP or material is output.',
  };
}
