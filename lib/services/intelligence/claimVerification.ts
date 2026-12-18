import type { ProductIntelligenceClaim } from './types';

export default function isVerifiedIntelligenceClaim(claim: ProductIntelligenceClaim): boolean {
  if (
    claim.claimValue &&
    typeof claim.claimValue === 'object' &&
    (claim.claimValue as Record<string, unknown>).candidateOnly === true
  )
    return false;
  return claim.verificationStatus === 'verified' && claim.conflictStatus === 'none' && Boolean(claim.claimValue);
}
