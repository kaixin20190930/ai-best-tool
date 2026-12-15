import { Suspense } from 'react';
import type { Metadata } from 'next';

import { getNoindexMetadata } from '@/lib/seo/indexing';

export const metadata: Metadata = {
  ...getNoindexMetadata(),
};

export default function VerifyEmailLayout({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<p>Loading verification…</p>}>{children}</Suspense>;
}
