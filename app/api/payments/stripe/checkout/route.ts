import { NextResponse } from 'next/server';

import { NEW_FEATURED_SALES_ENABLED, NEW_LISTING_SALES_ENABLED } from '@/lib/services/submissionPolicy';

export const runtime = 'nodejs';
export async function GET() {
  // P0: do not activate the future listing experiment or sell any new placement.
  if (!NEW_LISTING_SALES_ENABLED || !NEW_FEATURED_SALES_ENABLED)
    return NextResponse.json(
      {
        ok: false,
        error:
          'New paid listing, featured and bundle sales are paused. Existing paid orders remain valid; contact the owner for manual help.',
      },
      { status: 410 },
    );
  return NextResponse.json({ ok: false, error: 'Checkout is not enabled.' }, { status: 410 });
}
