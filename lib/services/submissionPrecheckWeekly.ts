import { createHash } from 'node:crypto';

import { LEGACY_SUBMISSION_CUTOFF, record, SUBMISSION_POLICY_VERSION } from './submissionPolicy';
import { currentFeedback, effectivePrecheckState, PRECHECK_RULES_VERSION } from './submissionPrecheckRules';

export function submissionPrecheckWeekly(
  rows: any[],
  end: string,
  liveSince?: string,
  flow: any[] = [],
  editorial: any[] = [],
) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(end)) throw new Error('Use --end YYYY-MM-DD (exclusive Asia/Shanghai midnight).');
  const endAt = Date.parse(`${end}T00:00:00+08:00`);
  if (!Number.isFinite(endAt) || new Date(`${end}T00:00:00Z`).toISOString().slice(0, 10) !== end)
    throw new Error('Invalid period end');
  const digest = (id: string) => createHash('sha256').update(`submission-account:${id}`).digest('hex');
  function cohort(row: any) {
    const submission = record(record(row.features).submission);
    if (record(record(row.features).publicationSource).type === 'independent_editorial') return 'independent_editorial';
    const created = Date.parse(row.created_at);
    if (!Number.isFinite(created)) return 'unknown';
    if (created < Date.parse(LEGACY_SUBMISSION_CUTOFF)) return 'legacy_edit';
    if (submission.policyVersion !== SUBMISSION_POLICY_VERSION || submission.source !== 'user') return 'unknown';
    if (!/^[a-f0-9]{64}$/i.test(record(submission.precheck).snapshotHash || '')) return 'unknown';
    return liveSince && created < Date.parse(liveSince) ? 'transition_draft' : 'new_policy_new_draft';
  }
  const followupThrough = Math.min(endAt, Date.now());
  function period(days: number, until = endAt) {
    const start = until - days * 86400000,
      accounts = new Set<string>(),
      entities = new Set<string>(),
      intentAccounts = new Set<string>(),
      states: Record<string, number> = {},
      reasons: Record<string, number> = {},
      events: Record<string, number> = {},
      seen = new Set<string>();
    const cohorts: Record<
      string,
      {
        savedAccounts: Set<string>;
        resultAccounts: Set<string>;
        englishRemoteAccounts: Set<string>;
        events: Record<string, number>;
        publicationStates: Record<string, number>;
        unknownRemoteAccounts: Set<string>;
      }
    > = {};
    const ui = flow.filter((item) => Date.parse(item.timestamp) >= start && Date.parse(item.timestamp) < until);
    const sessions = (step: string, guest?: boolean) =>
      new Set(
        ui
          .filter((x) => x.metadata.step === step && (guest === undefined || (x.metadata.entry === 'guest') === guest))
          .map((x) => x.metadata.session),
      );
    const actions = (step: string) =>
      new Set(ui.filter((x) => x.metadata.step === step && x.metadata.attempt).map((x) => x.metadata.attempt));
    const received = new Set<string>(),
      exposed = new Set<string>(),
      confirmed = new Set<string>(),
      active = new Set<string>();
    const displayed = actions('result_shown'),
      clicked = actions('check_click');
    const offerViews = new Map<string, number>();
    for (const { metadata: m, timestamp } of ui)
      if (m.step === 'interest_visible' && m.account && m.snapshot) {
        const k = m.account + ':' + m.snapshot;
        offerViews.set(k, Math.min(offerViews.get(k) ?? Infinity, Date.parse(timestamp)));
      }
    function ratio(base: Set<string>, next: Set<string>) {
      const n = Array.from(base).filter((x) => next.has(x)).length;
      return { numerator: n, denominator: base.size, rate: base.size ? n / base.size : null };
    }
    const currentInterest = new Set<string>(),
      reviewedInterest = new Set<string>(),
      saved = new Set<string>(),
      loginSaves = new Set<string>();
    const savedOnClient = actions('save_succeeded');
    const corrections = new Set<string>(),
      visible = new Set<string>(),
      mature = new Set<string>(),
      rechecked = new Set<string>(),
      reviewedDrafts = new Set<string>();
    const seenReview = new Set(
      ui.filter((x) => x.metadata.step === 'corrections_visible' && x.metadata.review).map((x) => x.metadata.review),
    );
    let missingSaveKey = 0;
    const uiGroups: Record<string, Record<string, Set<string>>> = {};
    for (const { metadata: m } of ui) {
      const key =
        m.version === 'abt-0102' && ['en', 'cn', 'tw'].includes(m.language) && ['small', 'large'].includes(m.device)
          ? [m.version, m.language, m.device, m.entry].join('/')
          : 'previous_or_unknown';
      const group = (uiGroups[key] ||= {});
      (group[m.step] ||= new Set()).add(m.session);
    }
    const originalEditorial = editorial.filter(
      (item) => Date.parse(item.created_at) >= start && Date.parse(item.created_at) < until,
    );
    let chargedRemoteAttempts = 0;
    for (const row of rows) {
      const p = record(record(record(row.features).submission).precheck);
      if (!Array.isArray(p.events)) continue; // Retain original event versions; never silently filter old rules.
      const name = cohort(row);
      cohorts[name] ||= {
        savedAccounts: new Set(),
        resultAccounts: new Set(),
        englishRemoteAccounts: new Set(),
        events: {},
        publicationStates: {},
        unknownRemoteAccounts: new Set(),
      };
      const group = cohorts[name];
      let included = false;
      const account = digest(String(row.submitted_by));
      const isNew = name === 'new_policy_new_draft';
      const offerKey = (hash: string) =>
        account +
        ':' +
        createHash('sha256')
          .update('offer:' + row.id + ':' + hash)
          .digest('hex');
      if (isNew) {
        const intent = p.intent;
        if (
          intent?.active &&
          !intent.requiresReconfirmation &&
          intent.rulesVersion === PRECHECK_RULES_VERSION &&
          intent.snapshotHash === p.snapshotHash &&
          effectivePrecheckState(p) === 'precheck_complete' &&
          Date.parse(intent.confirmedAt) >= start &&
          Date.parse(intent.confirmedAt) < until
        ) {
          currentInterest.add(account);
          if (row.status === 'draft' && currentFeedback(p)?.outcome === 'passed') reviewedInterest.add(account);
        }
        const matching = offerViews.get(offerKey(p.snapshotHash));
        if (matching !== undefined) exposed.add(account);
        if (
          intent?.active &&
          !intent.requiresReconfirmation &&
          intent.rulesVersion === PRECHECK_RULES_VERSION &&
          intent.snapshotHash === p.snapshotHash &&
          effectivePrecheckState(p) === 'precheck_complete' &&
          Date.parse(intent.confirmedAt) >= (matching ?? Infinity) &&
          Date.parse(intent.confirmedAt) < until
        )
          active.add(account);
      }
      for (const event of p.events || []) {
        const at = Date.parse(event.at);
        if (
          at < start ||
          at >= until ||
          (liveSince && at < Date.parse(liveSince)) ||
          seen.has(`${row.id}:${event.key}`)
        )
          continue;
        if (!Number.isFinite(at)) continue;
        if (isNew && event.kind === 'draft_saved') {
          if (event.attempt) saved.add(event.attempt);
          else missingSaveKey++;
          if (event.loginAttempt) loginSaves.add(event.loginAttempt);
        }
        if (isNew && event.kind === 'review_returned') {
          reviewedDrafts.add(row.id);
          if (event.outcome === 'needs_changes') {
            const key = createHash('sha256')
              .update('review:' + row.id + ':' + event.snapshotHash + ':' + event.checkedAt + ':' + event.round)
              .digest('hex');
            corrections.add(key);
            if (seenReview.has(key)) visible.add(key);
            const deadline = at + 7 * 86400000;
            if (deadline <= followupThrough) {
              mature.add(key);
              const edited = new Set<string>();
              for (const next of p.events) {
                const t = Date.parse(next.at);
                if (!(t > at && t <= deadline) || next.snapshotHash === event.snapshotHash) continue;
                if (next.kind === 'draft_saved') edited.add(next.snapshotHash);
                if (edited.has(next.snapshotHash) && ['local_check', 'remote_completed'].includes(next.kind))
                  rechecked.add(key);
              }
            }
          }
        }
        if (isNew && event.attempt && event.kind === 'check_received') received.add(event.attempt);
        if (isNew && event.snapshotHash) {
          const seenAt = offerViews.get(offerKey(event.snapshotHash));
          if (seenAt !== undefined) {
            exposed.add(account);
            if (event.kind === 'intent_confirmed' && seenAt <= at) confirmed.add(account);
          }
        }
        included = true;
        seen.add(`${row.id}:${event.key}`);
        group.events[event.kind] = (group.events[event.kind] || 0) + 1;
        if (event.kind === 'draft_saved') group.savedAccounts.add(account);
        if (['local_check', 'remote_completed', 'platform_failure'].includes(event.kind))
          group.resultAccounts.add(account);
        if (event.englishRemoteChecked === true) group.englishRemoteAccounts.add(account);
        if (event.kind === 'remote_completed' && typeof event.englishRemoteChecked !== 'boolean')
          group.unknownRemoteAccounts.add(account);
        accounts.add(account);
        entities.add(createHash('sha256').update(`product:${row.id}`).digest('hex'));
        events[event.kind] = (events[event.kind] || 0) + 1;
        for (const code of event.codes || []) reasons[code] = (reasons[code] || 0) + 1;
        if (event.charged) chargedRemoteAttempts++;
        if (event.kind === 'intent_confirmed') intentAccounts.add(account);
      }
      if (included)
        group.publicationStates[row.status || 'unknown'] = (group.publicationStates[row.status || 'unknown'] || 0) + 1;
      if (p.createdAt && Date.parse(p.createdAt) >= start && Date.parse(p.createdAt) < until) {
        const state = effectivePrecheckState(p, Math.min(until, Date.now()));
        states[state] = (states[state] || 0) + 1;
      }
    }
    return {
      startInclusive: new Date(start).toISOString(),
      endExclusive: new Date(until).toISOString(),
      windowComplete: until <= Date.now(),
      // UI signals start at deployment. No backfill, and current validity is not a historical snapshot.
      reviewReturns: {
        distinctOriginalDrafts: reviewedDrafts.size,
        correctionRounds: corrections.size,
        visibleInWindow: ui.length ? ratio(corrections, visible) : null,
        followupThrough: new Date(followupThrough).toISOString(),
        sevenDayRecheck: ratio(mature, rechecked),
        waitingForWindow: corrections.size - mature.size,
        basis:
          'Retained in-app review events by draft and checked version. Visibility is measured, not proof of reading. The first-ten roster remains in the private ledger.',
      },
      savedVersions: {
        withAttempt: saved.size,
        withoutAttempt: missingSaveKey,
        matchedClientReceipts: ui.length ? ratio(saved, savedOnClient) : null,
      },
      submissionFlow: ui.length
        ? {
            firstObservedAt: ui[0].timestamp,
            sessionsByStep: Object.fromEntries(
              Array.from(new Set(ui.map((x) => String(x.metadata.step)))).map((step) => [step, sessions(step).size]),
            ),
            observedTabsByVersionLanguageViewportEntry: Object.fromEntries(
              Object.entries(uiGroups).map(([key, group]) => [
                key,
                Object.fromEntries(Object.entries(group).map(([step, ids]) => [step, ids.size])),
              ]),
            ),
            startedAfterArrival: ratio(sessions('arrived'), sessions('started')),
            visibleAfterArrival: ratio(sessions('arrived'), sessions('visible')),
            loginReturnAfterStart: ratio(actions('sign_in'), actions('login_return')),
            restoredAfterReturn: ratio(actions('login_return'), actions('restored')),
            changedDraftAfterRestore: ratio(actions('restored'), loginSaves),
            clientReceiptWithChangedDraft: ratio(savedOnClient, saved),
            primaryAfterVisible: ratio(sessions('visible', false), sessions('primary', false)),
            signInAfterVisible: ratio(sessions('visible', true), sessions('sign_in', true)),
            receivedAfterCheck: ratio(clicked, received),
            shownAfterReceived: ratio(received, displayed),
            intentConfirmedAfterView: ratio(exposed, confirmed),
            stillActiveAtReadAfterView: ratio(exposed, active),
            basis:
              'Within-window tab and attempt matches only. Saved versions exclude unchanged saves. Missing client events, anonymous internal traffic and cross-window returns remain uncertain. No sellable exposure.',
          }
        : null,
      independentEditorialCreated: {
        markedRecords: originalEditorial.length,
        currentlyPublished: originalEditorial.filter((r) => r.status === 'published').length,
        basis: 'Creation cohort, not verified weekly deliveries',
      },
      accountCount: accounts.size,
      entityCount: entities.size,
      chargedRemoteAttempts,
      onSiteInterestAccounts: intentAccounts.size,
      newPolicyConfirmedDuringPeriodStillActiveAtRead: currentInterest.size,
      newPolicyConfirmedDuringPeriodWithCurrentReviewPass: reviewedInterest.size,
      events,
      currentRetainedStatesForCreatedCohort: states,
      reasonCounts: reasons,
      cohorts: Object.fromEntries(
        Object.entries(cohorts).map(([name, group]) => {
          const numerator = Array.from(group.resultAccounts).filter((a) => group.savedAccounts.has(a)).length;
          return [
            name,
            {
              savedAccounts: group.savedAccounts.size,
              resultAccounts: group.resultAccounts.size,
              englishRemoteAccounts: group.unknownRemoteAccounts.size ? null : group.englishRemoteAccounts.size,
              knownEnglishRemoteAccounts: group.englishRemoteAccounts.size,
              unknownHistoricalRemoteAccounts: group.unknownRemoteAccounts.size,
              resultAfterSave: {
                numerator,
                denominator: group.savedAccounts.size,
                rate: group.savedAccounts.size ? numerator / group.savedAccounts.size : null,
              },
              events: group.events,
              publicationStates: group.publicationStates,
              visibilityClicksReceived:
                name === 'new_policy_new_draft' && ui.length
                  ? { matchedReceivedAttempts: ratio(clicked, received).numerator }
                  : null,
              qualificationExposures: name === 'new_policy_new_draft' && exposed.size ? exposed.size : null,
            },
          ];
        }),
      ),
    };
  }
  return {
    schemaVersion: 1,
    policy:
      'Standard Listing USD 9 once per product. Free self-service precheck, interest only, no free user publication.',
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
      qualifiedPriceExposure: { value: null, reason: 'no sellable offer, interest visibility only' },
      merchantRevenue: {
        value: null,
        reason: 'P1 does not charge and production merchant reconciliation is outside this report',
      },
      ownerMinutes: { value: null, reason: 'not timed' },
      allHumanMinutes: { value: null, reason: 'not timed' },
      independentQa: { value: null, reason: 'review returns do not establish the full private first-ten roster' },
      history:
        'bounded per-object audit history; pre-save anonymous abandonment, capacity blocks and rejected pre-save duplicate attempts are unavailable',
    },
    limits:
      'Interest is not a quote, order, sale or growth. No raw email, user id, URL, text, payment reference, IP or material is output.',
  };
}
