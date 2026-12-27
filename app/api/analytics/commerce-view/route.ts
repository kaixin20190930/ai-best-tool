/* eslint-disable import/prefer-default-export */

import { NextRequest, NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import { query } from '@/db/neon/client';

import { SUBMISSION_POLICY_VERSION } from '@/lib/services/submissionPolicy';
import { PRECHECK_RULES_VERSION } from '@/lib/services/submissionPrecheckRules';
import { createClient } from '@/lib/supabase/server';

type CommerceViewType = 'pricing_view' | 'submit_view';

function normalizePagePath(pagePath: unknown): string {
  if (typeof pagePath !== 'string') {
    return '/';
  }

  const trimmed = pagePath.trim();
  if (!trimmed) {
    return '/';
  }

  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

function normalizeViewType(eventType: unknown): CommerceViewType | null {
  if (eventType === 'pricing_view' || eventType === 'submit_view') {
    return eventType;
  }

  return null;
}

function normalizePageType(pageType: unknown): string {
  if (typeof pageType !== 'string') {
    return 'other';
  }

  const trimmed = pageType.trim();
  return trimmed || 'other';
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    if (body?.eventType === 'submission_flow') {
      const bad = () => NextResponse.json({ ok: false }, { status: 400 });
      const { tab, entry, step, request: attempt, elapsed, offer } = body;
      const uuid = (v: unknown) => typeof v === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(v);
      if (
        request.headers.get('sec-fetch-site') !== 'same-origin' ||
        !uuid(tab) ||
        !['guest', 'restored', 'new', 'resume'].includes(entry) ||
        ![
          'visible',
          'primary',
          'save_only',
          'sign_in',
          'check_click',
          'save_failed',
          'interrupted',
          'check_failed',
          'result_shown',
          'interest_visible',
        ].includes(step) ||
        (attempt !== undefined && !uuid(attempt))
      )
        return bad();
      const digest = (s: string) => createHash('sha256').update(s).digest('hex');
      const metadata: Record<string, unknown> = { flow: 'listing-v1', entry, step, session: digest('tab:' + tab) };
      if (attempt) metadata.attempt = digest('check:' + attempt);
      if (Number.isFinite(elapsed)) metadata.elapsedMs = Math.round(Math.max(0, Math.min(elapsed, 120000)));
      if (step === 'interest_visible') {
        if (!uuid(offer?.id) || typeof offer.hash !== 'string' || !/^[a-f0-9]{64}$/.test(offer.hash)) return bad();
        const {
          data: { user },
        } = await (await createClient()).auth.getUser();
        if (!user?.email_confirmed_at) return bad();
        const owned = await query(
          `SELECT features #> '{submission,precheck}' AS p FROM tools WHERE id=$1 AND submitted_by=$2 AND status='draft'
          AND features #>> '{submission,source}'='user' AND features #>> '{submission,policyVersion}'=$3`,
          [offer.id, user.id, SUBMISSION_POLICY_VERSION],
        );
        const p = owned.rows[0]?.p;
        if (
          !p ||
          p.state !== 'precheck_complete' ||
          p.snapshotHash !== offer.hash ||
          p.result?.snapshotHash !== offer.hash ||
          p.result?.rulesVersion !== PRECHECK_RULES_VERSION ||
          !(Date.parse(p.expiresAt) > Date.now())
        )
          return bad();
        metadata.snapshot = digest('offer:' + offer.id + ':' + offer.hash);
        metadata.account = digest('submission-account:' + user.id);
      }
      await query('INSERT INTO analytics(event_type,metadata,timestamp) VALUES ($1,$2,NOW())', [
        'submission_flow',
        JSON.stringify(metadata),
      ]);
      return NextResponse.json({ ok: true });
    }
    const eventType = normalizeViewType(body?.eventType);
    const pagePath = normalizePagePath(body?.pagePath);
    const pageType = normalizePageType(body?.pageType);

    if (!eventType) {
      return NextResponse.json({ ok: false, error: 'Invalid event type.' }, { status: 400 });
    }

    const userAgent = request.headers.get('user-agent') || '';
    const referrer = request.headers.get('referer') || '';

    await query(
      `
        INSERT INTO analytics (event_type, metadata, timestamp, user_agent, referrer)
        VALUES ($1, $2, NOW(), $3, $4)
      `,
      [
        eventType,
        JSON.stringify({
          page_path: pagePath,
          page_type: pageType,
        }),
        userAgent,
        referrer,
      ],
    );

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Failed to track commerce view:', error);
    return NextResponse.json(
      {
        ok: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 },
    );
  }
}
