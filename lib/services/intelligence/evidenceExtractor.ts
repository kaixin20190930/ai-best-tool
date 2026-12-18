import { createHash } from 'node:crypto';

import { classifyProductPage } from '@/lib/services/intelligence/pageClassifier';
import type {
  ExtractedIntelligenceAsset,
  ExtractedIntelligenceClaim,
  IntelligenceClaimType,
  IntelligencePageType,
  ProductEvidenceExtraction,
} from '@/lib/services/intelligence/types';

import createIntelligenceDom from './dom';

const MAX_EXCERPT_LENGTH = 500;
const MAX_FEATURES_PER_PAGE = 12;
const MAX_PRICING_PLANS_PER_PAGE = 8;

function normalizedText(value: string | null | undefined, maxLength = MAX_EXCERPT_LENGTH): string {
  return (value || '').replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

function claimKey(type: IntelligenceClaimType, value: unknown): string {
  const digest = createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 16);
  return `${type}:${digest}`;
}

function addClaim(claims: ExtractedIntelligenceClaim[], input: Omit<ExtractedIntelligenceClaim, 'claimKey'>) {
  const next = { ...input, claimKey: claimKey(input.claimType, input.claimValue) };
  if (!claims.some((claim) => claim.claimKey === next.claimKey)) claims.push(next);
}

function resolvePublicAssetUrl(value: string | null | undefined, pageUrl: URL): string | null {
  if (!value) return null;
  try {
    const url = new URL(value, pageUrl);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}

function isErrorPageTitle(value: string): boolean {
  return /\b(?:4\d{2}|5\d{2})\b.*\b(?:error|not found|server error)\b|\b(?:error|not found|server error)\b.*\b(?:4\d{2}|5\d{2})\b/i.test(
    value,
  );
}

function extractProductName(
  document: Document,
  pageType: IntelligencePageType,
  pageUrl: URL,
): { value: string; excerpt: string; confidence: number } | null {
  // Product identity is profile-level evidence. Route-specific site names and
  // titles (for example, "OpenRouter Documentation") must not redefine it.
  if (pageType !== 'homepage') return null;

  const candidates = [
    document.querySelector<HTMLMetaElement>('meta[property="og:site_name"]')?.content,
    document.querySelector<HTMLMetaElement>('meta[name="application-name"]')?.content,
  ];
  for (const candidate of candidates) {
    const value = normalizedText(candidate, 120);
    if (value && !isErrorPageTitle(value)) return { value, excerpt: value, confidence: 0.95 };
  }

  const title = normalizedText(document.title, 200);
  if (!title || isErrorPageTitle(title)) return null;
  const genericPageTitle =
    /^(?:pricing|prices|plans?|features?|documentation|docs?|changelog|release notes?|help|support|about|security)$/i;
  const domainLabel =
    pageUrl.hostname
      .replace(/^www\./, '')
      .split('.')[0]
      ?.replace(/[^a-z0-9]/gi, '')
      .toLowerCase() || '';
  const titleParts = title
    .split(/\s(?:\||—|–|-)\s/)
    .map((part) => part.trim())
    .filter(
      (part) =>
        part.length >= 2 &&
        part.length <= 80 &&
        part.split(/\s+/).length <= 8 &&
        !genericPageTitle.test(part) &&
        !isErrorPageTitle(part),
    );
  const value = titleParts
    .map((part, index) => {
      const compact = part.replace(/[^a-z0-9]/gi, '').toLowerCase();
      const domainMatch = Boolean(domainLabel && (compact === domainLabel || compact.includes(domainLabel)));
      const wordCount = part.split(/\s+/).length;
      const score = (domainMatch ? 100 : 0) + (wordCount <= 5 ? 20 : 0) + (part.length <= 40 ? 10 : 0) - index;
      return { part, score };
    })
    .sort((left, right) => right.score - left.score)[0]?.part;
  return value ? { value, excerpt: title, confidence: 0.72 } : null;
}

function extractPositioning(document: Document): { value: string; excerpt: string; confidence: number } | null {
  const description =
    document.querySelector<HTMLMetaElement>('meta[name="description"]')?.content ||
    document.querySelector<HTMLMetaElement>('meta[property="og:description"]')?.content;
  const value = normalizedText(description, 320);
  if (!value || value.length < 25) return null;
  return { value, excerpt: value, confidence: 0.86 };
}

function extractFeatureCandidates(document: Document): Array<{ value: string; excerpt: string }> {
  const values: Array<{ value: string; excerpt: string }> = [];
  const headings = Array.from(document.querySelectorAll<HTMLHeadingElement>('h1, h2')).filter((heading) =>
    /\b(?:features?|capabilities|what you can do)\b/i.test(normalizedText(heading.textContent)),
  );

  for (const heading of headings) {
    const container = heading.closest('section, article') || heading.parentElement;
    if (!container) continue;
    const candidates = Array.from(container.querySelectorAll<HTMLElement>('h3, li, [data-feature]'));
    for (const candidate of candidates) {
      const value = normalizedText(candidate.textContent, 180);
      if (value.length < 4 || value.length > 180) continue;
      values.push({ value, excerpt: normalizedText(container.textContent) });
      if (values.length >= MAX_FEATURES_PER_PAGE) return values;
    }
  }

  return values;
}

// Pricing remains an internal suggestion. Never turn a display equivalent or an
// unscoped page invitation into a verified price/plan entitlement.
function visiblePricingText(node: Node): string {
  if (node.nodeType === 3) return node.textContent || '';
  if (node.nodeType !== 1) return '';
  const element = node as HTMLElement;
  if (
    element.matches('script,style,template,noscript,del,s,[hidden],[aria-hidden="true"]') ||
    /display\s*:\s*none|visibility\s*:\s*hidden/i.test(element.getAttribute('style') || '')
  )
    return '';
  let result = '';
  for (const child of Array.from(element.childNodes)) {
    const text = visiblePricingText(child);
    // Do not concatenate an already complete money amount with a quota sibling.
    const boundary = child.nodeType === 1 && /^(?:DIV|P|LI|SECTION|ARTICLE|BR)$/.test((child as Element).tagName);
    const numericBoundary = /\d$/.test(result) && /^\d/.test(text);
    result += `${boundary || numericBoundary ? ' ' : ''}${text}${boundary ? ' ' : ''}`;
  }
  return result;
}

function pricingLocator(element: Element): string {
  const parts: string[] = [];
  let current: Element | null = element;
  while (current && parts.length < 8) {
    const index = current.parentElement ? Array.from(current.parentElement.children).indexOf(current) + 1 : 1;
    parts.unshift(`${current.tagName.toLowerCase()}:nth-child(${index})`);
    current = current.parentElement;
  }
  return parts.join(' > ');
}

function extractPricingPlans(
  document: Document,
  warnings: string[],
): import('./types').ExtractedPricingPlanCandidate[] {
  const plans: import('./types').ExtractedPricingPlanCandidate[] = [];
  for (const heading of Array.from(document.querySelectorAll<HTMLHeadingElement>('h2,h3'))) {
    const name = normalizedText(visiblePricingText(heading), 80);
    if (
      !name ||
      name.includes('?') ||
      name.split(/\s+/).length > 6 ||
      /^(?:pricing|plans?|what|why|how|when|where|who|which|can|could|do|does|did|is|are|will|would|should|choose|get|three|each|keep|submit|start|pick|compare)\b/i.test(
        name,
      )
    )
      continue;
    let container: HTMLElement | null = heading.parentElement;
    let matched: HTMLElement | null = null;
    for (let depth = 0; container && depth < 4; depth++, container = container.parentElement) {
      if (container.matches('main,body,html,footer,aside,nav,header')) break;
      if (container.querySelector('footer,aside,nav,header')) break;
      // A quote from a sibling semantic region never belongs to this heading.
      if (
        Array.from(container.querySelectorAll('section,article,[role=region]')).some(
          (region) => !region.contains(heading),
        )
      )
        break;
      const text = normalizedText(visiblePricingText(container), 2400);
      if (container.querySelectorAll('h2,h3').length !== 1) break;
      if (
        /[$€£]\s*\d|\d\s*(?:USD|EUR|GBP|€|£)|contact\s+(?:sales|us)|custom pricing|request.*quote/i.test(text) ||
        /^free(?:\s+(?:plan|tier))?$/i.test(name)
      ) {
        matched = container;
        break;
      }
      // Only a title-only wrapper can be traversed. Once the local region has
      // its own content (even an ordinary div), missing price means unknown;
      // expanding farther would assign a sibling's quote to this plan.
      const hasLocalContent = normalizedText(text.replace(name, '')).length > 0;
      if (container.matches('section,article,[role=region]') || hasLocalContent) break;
    }
    if (!matched) {
      warnings.push(`pricing_container_not_unique:${name}`);
      continue;
    }
    const text = normalizedText(visiblePricingText(matched), 2400);
    const reasons: string[] = [];
    let offers: import('./types').ExtractedPricingOffer[] = [];
    const money =
      /(?<![\d.,])(?:(US\$|USD|EUR|GBP|[$€£])\s*((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?)(?![\d.,])|((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?)\s*(USD|EUR|GBP|€|£))(?![\d.,])/g;
    // Price context stays inside the nearest block, not a neighbouring price card.
    for (const match of Array.from(text.matchAll(money))) {
      const symbol = match[1] || match[4];
      const amount = (match[2] || match[3]).replace(/,/g, '');
      const at = match.index || 0;
      const tail = text.slice(at + match[0].length, at + match[0].length + 100);
      const raw = match[0];
      if (/^\s*(?:of\s+)?(?:service\s+)?credits?\b/i.test(tail)) {
        reasons.push('credit_allowance_not_plan_price');
        continue;
      }
      const periodTail = tail.replace(
        /^\s*(?:per\s+(?:active\s+)?(?:user|seat|member)|\/(?:user|seat|member))\s*/i,
        ' ',
      );
      const iso = /USD|US\$/i.test(symbol) ? 'USD' : /EUR|€/.test(symbol) ? 'EUR' : /GBP|£/.test(symbol) ? 'GBP' : null;
      let period: import('./types').ExtractedPricingOffer['period'] = null;
      if (/^\s*(?:\/\s*(?:mo(?:nth)?|m)\b|per month\b|monthly\b)/i.test(periodTail)) period = 'month';
      else if (/^\s*(?:\/\s*(?:yr|year|y)\b|per year\b|yearly\b|annually\b)/i.test(periodTail)) period = 'year';
      else if (/^\s*one[- ]time\b/i.test(periodTail)) period = 'one_time';
      const annual = /bill(?:ed|ing)? (?:annually|yearly)|annual (?:billing|plan)|per year|\/year/i.test(text);
      const promotion =
        /first (?:\d+\s+)?(?:months?|years?)|then\s+[$€£]|renew(?:s|al)?(?: at| for)|introductory|for the first|today/i.test(
          text,
        );
      const beforePrice = text.slice(Math.max(0, at - 32), at);
      const kind = promotion
        ? /(?:then|renews? at|renewal(?: price)?(?: is| of)?)\s*$/i.test(beforePrice)
          ? 'renewal'
          : /first (?:\d+\s+)?(?:months?|years?)|introductory|for the first/i.test(`${beforePrice} ${tail}`)
            ? 'promotional'
            : 'unknown'
        : period === 'month' && annual
          ? 'annual_equivalent'
          : period === 'year'
            ? 'annual_total'
            : period === 'one_time'
              ? 'one_time'
              : period === 'month'
                ? 'monthly'
                : 'unknown';
      const unit = /per (?:active )?(?:user|seat|member)|\/(?:user|seat|member)\b/i.test(text)
        ? 'seat'
        : /per (?:credit|token|image|second|request)|\/(?:credit|token|image|second|request)\b/i.test(text)
          ? 'usage'
          : null;
      const minimum = text.match(/(?:minimum|min\.?)\s*(\d+)\s*(?:seats|users|members)/i);
      offers.push({
        amount,
        symbol,
        currency: iso,
        period,
        kind,
        unit,
        minimumSeats: minimum ? Number(minimum[1]) : null,
        raw,
        context: text,
        locator: pricingLocator(matched),
      });
    }
    if (offers.length > 1 && offers.some((o) => o.kind === 'annual_equivalent')) {
      for (const offer of offers) if (offer.kind === 'annual_equivalent') offer.kind = 'unknown';
      reasons.push('multiple_periods_require_review');
    }
    const inquiry = /contact\s+(?:sales|us)|custom pricing|request.*quote/i.test(text);
    if (inquiry) reasons.push('contact_sales_not_zero');
    if (offers.some((o) => !o.currency)) reasons.push('currency_iso_unknown');
    if (offers.some((o) => !o.period)) reasons.push('billing_period_unknown');
    if (offers.some((o) => o.kind === 'promotional' || o.kind === 'renewal'))
      reasons.push('promotional_schedule_requires_review');
    if (offers.some((o) => o.kind === 'annual_equivalent')) reasons.push('annual_equivalent_not_monthly_payment');
    if (/[$€£]\s*\d+\s+\d|\d[\s\u00a0\u202f]+\d{3}(?:[.,]\d+)?\s*(?:USD|EUR|GBP|€|£)/.test(text)) {
      reasons.push('split_digits_or_quota_boundary_requires_review');
      offers = [];
    }
    // A cross-card/site footnote may qualify seat pricing, but cannot supply a price.
    const pageText = normalizedText(visiblePricingText(document.body), 100000);
    if (/per (?:active )?(?:user|seat|member)/i.test(pageText) && !offers.some((o) => o.unit))
      reasons.push('possible_page_level_seat_qualifier');
    if (/billed annually|billed yearly/i.test(pageText) && !/billed annually|billed yearly/i.test(text))
      reasons.push('page_billing_selection_not_scoped');
    const regular = offers.filter((o) => o.kind === 'monthly' || o.kind === 'one_time' || o.kind === 'annual_total');
    if (offers.length !== 1) reasons.push(offers.length ? 'multiple_prices_require_review' : 'no_numeric_price');
    const selected =
      !inquiry &&
      regular.length === 1 &&
      offers.length === 1 &&
      !reasons.some((r) => /split_digits|page_level_seat|page_billing/.test(r))
        ? regular[0]
        : null;
    const trialDescription = matched.cloneNode(true) as HTMLElement;
    for (const cta of Array.from(trialDescription.querySelectorAll('button,a,[role=button],[onclick]'))) cta.remove();
    const trialText = normalizedText(visiblePricingText(trialDescription), 2400);
    const descriptionWithoutInvitations = trialText.replace(
      /\b(?:start|try|get|begin|claim|activate)\s+(?:a\s+|your\s+)?free trial[.!]?/gi,
      '',
    );
    const featureTrial = /(?:feature|add-on|addon).*free trial|free trial.*(?:feature|add-on|addon)/i.test(
      descriptionWithoutInvitations,
    );
    if (featureTrial) reasons.push('feature_trial_not_plan_trial');
    const trial = featureTrial
      ? null
      : /\b(?:no|not|without)\s+(?:a\s+)?free trial\b/i.test(descriptionWithoutInvitations)
        ? false
        : /\bfree trial\b/i.test(descriptionWithoutInvitations)
          ? true
          : null;
    if (trial === null) {
      reasons.push('plan_trial_unknown');
      if (/free trial/i.test(text)) reasons.push('trial_invitation_not_entitlement');
    }
    if (!offers.some((o) => o.unit)) reasons.push('price_unit_unknown');
    plans.push({
      schemaVersion: 'pricing-rule-r1',
      candidateOnly: true,
      name,
      priceText: selected
        ? normalizedText(
            text.slice(text.indexOf(selected.raw), text.indexOf(selected.raw) + selected.raw.length + 24),
          ).match(/^.*?(?:per month|per year|\/\s*(?:mo|month|yr|year)|one[- ]time)/i)?.[0] || selected.raw
        : null,
      offers,
      trial,
      freePlan: /^free(?:\s+(?:plan|tier))?$/i.test(name) ? true : null,
      reasons: Array.from(new Set(reasons)),
      excerpt: text,
      domExcerpt: matched.outerHTML.slice(0, 1200),
      locator: pricingLocator(matched),
    });
    if (plans.length >= MAX_PRICING_PLANS_PER_PAGE) break;
  }
  for (const plan of plans) {
    if (plans.filter((p) => p.name.toLowerCase() === plan.name.toLowerCase()).length > 1) {
      plan.priceText = null;
      plan.reasons.push('same_name_multiple_cards');
    }
  }
  return plans;
}

function extractAssets(document: Document, pageUrl: URL): ExtractedIntelligenceAsset[] {
  const assets: ExtractedIntelligenceAsset[] = [];
  const imageCandidates: Array<{ selector: string; type: ExtractedIntelligenceAsset['assetType'] }> = [
    { selector: 'meta[property="og:image"]', type: 'social' },
    { selector: 'meta[name="twitter:image"]', type: 'social' },
    { selector: 'link[rel~="icon"]', type: 'logo' },
    { selector: 'link[rel="apple-touch-icon"]', type: 'logo' },
  ];

  for (const candidate of imageCandidates) {
    const element = document.querySelector<HTMLMetaElement | HTMLLinkElement>(candidate.selector);
    const value =
      element instanceof document.defaultView!.HTMLMetaElement
        ? element.content
        : element instanceof document.defaultView!.HTMLLinkElement
          ? element.href
          : null;
    const sourceUrl = resolvePublicAssetUrl(value, pageUrl);
    if (!sourceUrl || assets.some((asset) => asset.sourceUrl === sourceUrl)) continue;
    assets.push({
      assetType: candidate.type,
      sourceUrl,
      width: null,
      height: null,
      isPlaceholder: false,
      evidenceStatus: 'candidate',
    });
  }

  return assets;
}

export interface ExtractProductEvidenceInput {
  url: string;
  html: string;
  observedAt?: string;
  pageType?: IntelligencePageType;
}

export function extractProductEvidence(input: ExtractProductEvidenceInput): ProductEvidenceExtraction {
  const pageUrl = new URL(input.url);
  const { document } = createIntelligenceDom(input.html, pageUrl.toString()).window;
  const observedAt = input.observedAt || new Date().toISOString();
  const pageType = input.pageType || classifyProductPage({ url: input.url, html: input.html }).pageType;
  const claims: ExtractedIntelligenceClaim[] = [];
  const warnings: string[] = [];

  const productName = extractProductName(document, pageType, pageUrl);
  if (productName) {
    addClaim(claims, {
      claimType: 'product_name',
      claimValue: productName.value,
      sourceUrl: pageUrl.toString(),
      sourceExcerpt: productName.excerpt,
      observedAt,
      confidence: productName.confidence,
      expiresAt: null,
    });
  } else if (pageType === 'homepage') {
    warnings.push('product_name_not_found');
  }

  const positioning = extractPositioning(document);
  // A profile has one canonical positioning statement. Product subpages can
  // contribute feature evidence, but their page descriptions are not the
  // company's global one-line positioning.
  if (positioning && pageType === 'homepage') {
    addClaim(claims, {
      claimType: 'one_line_positioning',
      claimValue: positioning.value,
      sourceUrl: pageUrl.toString(),
      sourceExcerpt: positioning.excerpt,
      observedAt,
      confidence: positioning.confidence,
      expiresAt: null,
    });
  }

  if (['homepage', 'features', 'product'].includes(pageType)) {
    for (const feature of extractFeatureCandidates(document)) {
      addClaim(claims, {
        claimType: 'feature',
        claimValue: feature.value,
        sourceUrl: pageUrl.toString(),
        sourceExcerpt: feature.excerpt,
        observedAt,
        confidence: 0.72,
        expiresAt: null,
      });
    }
  }

  if (pageType === 'pricing') {
    addClaim(claims, {
      claimType: 'pricing_model',
      claimValue: 'published_pricing_page',
      sourceUrl: pageUrl.toString(),
      sourceExcerpt: normalizedText(document.querySelector('main, article, body')?.textContent),
      observedAt,
      confidence: 0.9,
      expiresAt: null,
    });
    for (const plan of extractPricingPlans(document, warnings)) {
      addClaim(claims, {
        claimType: 'pricing_plan',
        claimValue: plan,
        sourceUrl: pageUrl.toString(),
        sourceExcerpt: plan.excerpt,
        observedAt,
        confidence: 0.82,
        expiresAt: null,
      });
    }
    // Trial evidence is plan-scoped in the candidate. A site-wide invitation
    // must not populate the legacy global free_trial boolean.
  }

  return {
    pageType,
    claims,
    assets: extractAssets(document, pageUrl),
    warnings,
  };
}
