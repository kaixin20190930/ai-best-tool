import { productIdentity } from './submissionPolicy';

export interface SubmissionMaterials {
  website: string;
  url: string;
  categoryId?: string;
  description?: string;
  detail?: string;
  tags?: string;
  pricing?: string;
  imageUrl?: string;
  thumbnailUrl?: string;
}
const placeholder = /coming soon|placeholder|pending review|waiting for|待补|待审核|即将推出/i;
export function submissionMaterialGaps(input: SubmissionMaterials): string[] {
  const gaps: string[] = [];
  try {
    productIdentity(input.url);
  } catch {
    gaps.push('Website URL');
  }
  if (input.website.trim().length < 2) gaps.push('Product name');
  if (!input.categoryId) gaps.push('Category');
  if ((input.description || '').trim().length < 80 || placeholder.test(input.description || ''))
    gaps.push('Summary (80+ characters, no placeholders)');
  if ((input.detail || '').trim().length < 160 || placeholder.test(input.detail || ''))
    gaps.push('Details (160+ characters, no placeholders)');
  if (!['free', 'freemium', 'paid'].includes(input.pricing || '')) gaps.push('Pricing');
  if (!(input.tags || '').split(',').some((tag) => tag.trim())) gaps.push('Tags');
  for (const [label, value] of [
    ['Logo', input.imageUrl],
    ['Screenshot', input.thumbnailUrl],
  ]) {
    try {
      productIdentity(value || '');
      if (/favicon|placeholder|default[-_]?logo/i.test(value || '')) throw new Error();
    } catch {
      gaps.push(label || 'Media');
    }
  }
  return gaps;
}
