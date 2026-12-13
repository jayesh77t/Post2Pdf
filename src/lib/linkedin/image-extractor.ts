import * as cheerio from 'cheerio';
import type { DiscoveredImageCandidate } from '../../types/image.ts';
import { isApprovedImageCdnHostname } from '../security/ssrf-protection.ts';

const EXCLUDED_URL_PATTERNS = [
  /profile-displayphoto/i,
  /profile-displaybackgroundimage/i,
  /profile-framedphoto/i,
  /company-logo/i,
  /company-backgroundimage/i,
  /static\.licdn\.com/i,
  /\/sc\/h\//i, // LinkedIn static sprite/icon paths
  /emoji/i,
  /reaction/i,
  /1x1/i,
  /pixel/i,
  /\.svg(?:\?|$)/i,
];

function isCandidateMediaUrl(rawUrl: string | undefined): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:') {
    return null;
  }

  if (!isApprovedImageCdnHostname(parsed.hostname)) {
    return null;
  }

  const full = parsed.toString();
  if (EXCLUDED_URL_PATTERNS.some((pattern) => pattern.test(full))) {
    return null;
  }

  return full;
}

function getDedupeKey(urlString: string): string {
  try {
    const parsed = new URL(urlString);
    // Deduplicate identical CDN asset paths while keeping signature/identity segments
    return `${parsed.hostname}${parsed.pathname}`;
  } catch {
    return urlString;
  }
}

function extractUrlsFromJsonLd($: cheerio.CheerioAPI): Array<{ url: string; alt?: string }> {
  const discovered: Array<{ url: string; alt?: string }> = [];

  $('script[type="application/ld+json"]').each((_, el) => {
    const raw = $(el).html();
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as unknown;
      const items = Array.isArray(parsed) ? parsed : [parsed];

      for (const item of items) {
        if (typeof item !== 'object' || item === null) continue;
        const imgField = (item as { image?: unknown }).image;
        if (!imgField) continue;

        const imgList = Array.isArray(imgField) ? imgField : [imgField];
        for (const entry of imgList) {
          if (typeof entry === 'string') {
            discovered.push({ url: entry });
          } else if (typeof entry === 'object' && entry !== null) {
            const url = (entry as { url?: string; contentUrl?: string }).url ||
              (entry as { contentUrl?: string }).contentUrl;
            const alt = (entry as { caption?: string; description?: string }).caption ||
              (entry as { description?: string }).description;
            if (url) discovered.push({ url, alt });
          }
        }
      }
    } catch {
      // Ignore invalid JSON-LD blocks
    }
  });

  return discovered;
}

/**
 * Discovers ordered, deduplicated post image candidates from permitted HTML
 * while filtering avatars, reaction sprites, and tracking pixels.
 */
export function extractPostImageCandidates(html: string): DiscoveredImageCandidate[] {
  const $ = cheerio.load(html);
  const seen = new Set<string>();
  const results: DiscoveredImageCandidate[] = [];

  const pushCandidate = (rawUrl: string | undefined, alt?: string) => {
    const validUrl = isCandidateMediaUrl(rawUrl);
    if (!validUrl) return;
    const dedupeKey = getDedupeKey(validUrl);
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);
    results.push({
      url: validUrl,
      order: results.length + 1,
      alt: alt?.trim() || undefined,
    });
  };

  // 1. Primary post media containers in visual order
  const postMediaSelectors = [
    '[data-test-id="feed-images-content"] img',
    '.feed-shared-image__container img',
    '.feed-shared-carousel__content img',
    '.update-components-image__container img',
    '[data-test-id="main-feed-activity-card__media"] img',
    'article img',
  ];

  for (const selector of postMediaSelectors) {
    $(selector).each((_, img) => {
      const el = $(img);
      if (
        el.closest(
          '.feed-shared-actor__avatar, [data-test-id*="actor-image"], [data-test-id*="avatar"], [data-test-id*="entity-lockup"], .base-main-feed-card__entity-lockup, .hue-web-entity__image, .comments-comment-item__avatar, a[data-tracking-control-name*="actor-image"], a[href*="/in/"]'
        ).length > 0
      ) {
        return;
      }

      const alt = (el.attr('alt') || '').toLowerCase();
      if (alt.startsWith('view profile for') || alt.includes('profile photo') || alt.includes('avatar')) {
        return;
      }

      const widthAttr = Number.parseInt(el.attr('width') || '0', 10);
      const heightAttr = Number.parseInt(el.attr('height') || '0', 10);
      if ((widthAttr > 0 && widthAttr < 64) || (heightAttr > 0 && heightAttr < 64)) {
        return;
      }

      const src =
        el.attr('data-delayed-url') ||
        el.attr('data-src') ||
        el.attr('src');
      pushCandidate(src, el.attr('alt'));
    });
  }

  // 2. JSON-LD image arrays (preserves order when DOM is minimal)
  for (const item of extractUrlsFromJsonLd($)) {
    pushCandidate(item.url, item.alt);
  }

  // 3. Fallback: OpenGraph / Twitter image metadata when no gallery nodes were found
  if (results.length === 0) {
    $('meta[property="og:image"], meta[name="twitter:image"]').each((_, meta) => {
      pushCandidate($(meta).attr('content'));
    });
  }

  return results;
}
