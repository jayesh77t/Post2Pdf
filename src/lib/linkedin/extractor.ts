import { load as loadHtml } from 'cheerio';
import type { AppConfig } from '../../config/app-config.ts';
import type { DiscoveredImageCandidate } from '../../types/image.ts';
import type { ExtractionErrorCode, PostAuthor } from '../../types/post.ts';
import { safeFetchWithRedirects, SsrfSecurityError, type DnsLookupFn } from '../security/ssrf-protection.ts';
import { extractPostImageCandidates } from './image-extractor.ts';
import { isAuthwallOrLoginHtml, parsePostMetadata } from './metadata-parser.ts';
import {
  isAllowedLinkedInShortenerHostname,
  validateLinkedInUrl,
} from './url-validator.ts';

export interface RawExtractedPostPayload {
  originalUrl: string;
  normalizedUrl: string;
  postIdentifier: string;
  sourceMethod: 'authorized_api' | 'public_html';
  author: PostAuthor;
  publishedAt: string | null;
  text: string;
  imageCandidates: DiscoveredImageCandidate[];
}

export interface LinkedInExtractionAdapter {
  readonly name: 'authorized_api' | 'public_html';
  isConfigured(config: AppConfig): boolean;
  extract(
    normalizedUrl: string,
    postIdentifier: string,
    config: AppConfig,
    deps?: ExtractionDependencies
  ): Promise<RawExtractedPostPayload>;
}

export interface ExtractionDependencies {
  fetchFn?: typeof fetch;
  lookupFn?: DnsLookupFn;
}

export class ExtractionError extends Error {
  readonly code: ExtractionErrorCode;

  constructor(code: ExtractionErrorCode, message?: string) {
    super(message || code);
    this.name = 'ExtractionError';
    this.code = code;
  }
}

const PUBLIC_FETCH_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (compatible; Post2PDF/1.0; +https://www.linkedin.com)',
  Accept: 'text/html,application/xhtml+xml',
  'Accept-Language': 'en-US,en;q=0.9',
};

function isValidResolvedPostTarget(candidateUrl: string): string | null {
  const check = validateLinkedInUrl(candidateUrl);
  if (check.valid && check.kind !== 'short_link' && check.normalizedUrl) {
    return check.normalizedUrl;
  }
  return null;
}

/**
 * Extracts a canonical LinkedIn post destination when lnkd.in responds with an
 * interstitial HTML document instead of an HTTP 301/302 Location header.
 */
export function extractRedirectTargetFromShortLinkHtml(html: string): string | null {
  const $ = loadHtml(html);

  const metaRefresh = $('meta[http-equiv="refresh" i]').attr('content') || '';
  const refreshMatch = metaRefresh.match(/url\s*=\s*['"]?([^'";\s]+)/i);
  if (refreshMatch?.[1]) {
    const valid = isValidResolvedPostTarget(refreshMatch[1]);
    if (valid) return valid;
  }

  const canonicalHref = $('link[rel="canonical"]').attr('href') || '';
  if (canonicalHref) {
    const valid = isValidResolvedPostTarget(canonicalHref);
    if (valid) return valid;
  }

  const ogUrl = $('meta[property="og:url"]').attr('content') || '';
  if (ogUrl) {
    const valid = isValidResolvedPostTarget(ogUrl);
    if (valid) return valid;
  }

  let matchedAnchor: string | null = null;
  $('a[href]').each((_idx, el) => {
    if (matchedAnchor) return;
    const href = ($(el).attr('href') || '').trim();
    const valid = isValidResolvedPostTarget(href);
    if (valid) {
      matchedAnchor = valid;
    }
  });

  return matchedAnchor;
}

async function fetchPublicHtmlPage(
  targetUrl: string,
  config: AppConfig,
  deps?: ExtractionDependencies
): Promise<{ html: string; finalUrl: string }> {
  let response: Response;
  let finalUrl: string;

  try {
    const fetched = await safeFetchWithRedirects(targetUrl, {
      mode: 'linkedin-page',
      timeoutMs: config.extractionTimeoutMs,
      headers: PUBLIC_FETCH_HEADERS,
      fetchFn: deps?.fetchFn,
      lookupFn: deps?.lookupFn,
    });
    response = fetched.response;
    finalUrl = fetched.finalUrl;
  } catch (err) {
    if (err instanceof SsrfSecurityError) {
      throw new ExtractionError('SSRF_BLOCKED', err.message);
    }
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ExtractionError('NETWORK_TIMEOUT');
    }
    throw new ExtractionError('PRIVATE_OR_RESTRICTED');
  }

  // Detect redirect to LinkedIn login / authwall / checkpoint
  if (
    (response.status >= 300 && response.status < 400) ||
    /\/(login|uas\/login|authwall|checkpoint)/i.test(finalUrl)
  ) {
    throw new ExtractionError('LOGIN_REQUIRED');
  }

  if (response.status === 401) {
    throw new ExtractionError('LOGIN_REQUIRED');
  }
  if (response.status === 403 || response.status === 999) {
    throw new ExtractionError('ACCESS_RESTRICTED');
  }
  if (response.status === 404 || response.status === 410) {
    throw new ExtractionError('NOT_FOUND');
  }
  if (response.status === 429) {
    throw new ExtractionError('RATE_LIMIT_EXCEEDED');
  }
  if (!response.ok) {
    throw new ExtractionError('PRIVATE_OR_RESTRICTED');
  }

  const contentType = response.headers.get('content-type') || '';
  if (
    contentType &&
    !contentType.toLowerCase().includes('text/html') &&
    !contentType.toLowerCase().includes('application/xhtml')
  ) {
    throw new ExtractionError('NO_ACCESSIBLE_CONTENT');
  }

  const html = await response.text();
  if (!html || html.trim().length === 0) {
    throw new ExtractionError('NO_ACCESSIBLE_CONTENT');
  }

  if (isAuthwallOrLoginHtml(html)) {
    throw new ExtractionError('LOGIN_REQUIRED');
  }

  return { html, finalUrl };
}

/**
 * Authorized LinkedIn API adapter seam.
 * Activated only when explicit LINKEDIN_API_ACCESS_TOKEN credentials are configured in the environment.
 * Never requests or stores end-user credentials.
 */
export class AuthorizedLinkedInApiAdapter implements LinkedInExtractionAdapter {
  readonly name = 'authorized_api' as const;

  isConfigured(config: AppConfig): boolean {
    return Boolean(config.linkedinAccessToken && config.linkedinAccessToken.trim().length > 0);
  }

  async extract(
    normalizedUrl: string,
    postIdentifier: string,
    config: AppConfig,
    deps?: ExtractionDependencies
  ): Promise<RawExtractedPostPayload> {
    const encodedUrn = encodeURIComponent(postIdentifier);
    const endpoint = `https://api.linkedin.com/rest/posts/${encodedUrn}`;
    const { response } = await safeFetchWithRedirects(endpoint, {
      mode: 'linkedin-page',
      timeoutMs: config.extractionTimeoutMs,
      headers: {
        Authorization: `Bearer ${config.linkedinAccessToken}`,
        'LinkedIn-Version': '202401',
        'X-Restli-Protocol-Version': '2.0.0',
        Accept: 'application/json',
      },
      fetchFn: deps?.fetchFn,
      lookupFn: deps?.lookupFn,
    });

    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new ExtractionError('ACCESS_RESTRICTED');
      }
      if (response.status === 404) {
        throw new ExtractionError('NOT_FOUND');
      }
      if (response.status === 429) {
        throw new ExtractionError('RATE_LIMIT_EXCEEDED');
      }
      throw new ExtractionError('PRIVATE_OR_RESTRICTED');
    }

    const payload = (await response.json()) as {
      commentary?: string;
      publishedAt?: number;
      author?: string;
      content?: {
        media?: { id?: string; title?: string };
        multiImage?: { images?: Array<{ id?: string; altText?: string }> };
      };
    };

    const text = (payload.commentary || '').trim();
    if (!text) {
      throw new ExtractionError('NO_ACCESSIBLE_CONTENT');
    }

    return {
      originalUrl: normalizedUrl,
      normalizedUrl,
      postIdentifier,
      sourceMethod: 'authorized_api',
      author: {
        name: payload.author || null,
        headline: null,
        profileUrl: null,
      },
      publishedAt: payload.publishedAt ? new Date(payload.publishedAt).toISOString() : null,
      text,
      imageCandidates: [],
    };
  }
}

/**
 * Permitted public-page HTML extraction adapter.
 * Resolves lnkd.in post share redirects safely while respecting HTTP status codes,
 * authwall redirects, and rate limits without bypassing authentication or CAPTCHAs.
 */
export class PublicLinkedInHtmlAdapter implements LinkedInExtractionAdapter {
  readonly name = 'public_html' as const;

  isConfigured(): boolean {
    return true;
  }

  async extract(
    normalizedUrl: string,
    postIdentifier: string,
    config: AppConfig,
    deps?: ExtractionDependencies
  ): Promise<RawExtractedPostPayload> {
    const startedAsShortLink = isAllowedLinkedInShortenerHostname(
      new URL(normalizedUrl).hostname
    );

    let { html, finalUrl } = await fetchPublicHtmlPage(normalizedUrl, config, deps);
    let resolvedNormalizedUrl = normalizedUrl;
    let resolvedPostIdentifier = postIdentifier;

    if (startedAsShortLink) {
      if (isAllowedLinkedInShortenerHostname(new URL(finalUrl).hostname)) {
        const interstitialTarget = extractRedirectTargetFromShortLinkHtml(html);
        if (!interstitialTarget) {
          throw new ExtractionError(
            'UNSUPPORTED_URL',
            'This shortened lnkd.in link does not point to an individual LinkedIn post.'
          );
        }
        const resolvedFetch = await fetchPublicHtmlPage(interstitialTarget, config, deps);
        html = resolvedFetch.html;
        finalUrl = resolvedFetch.finalUrl;
      }

      const resolvedValidation = validateLinkedInUrl(finalUrl);
      if (
        !resolvedValidation.valid ||
        resolvedValidation.kind === 'short_link' ||
        !resolvedValidation.normalizedUrl ||
        !resolvedValidation.postIdentifier
      ) {
        throw new ExtractionError(
          'UNSUPPORTED_URL',
          'This shortened lnkd.in link does not point to an individual LinkedIn post.'
        );
      }

      resolvedNormalizedUrl = resolvedValidation.normalizedUrl;
      resolvedPostIdentifier = resolvedValidation.postIdentifier;
    }

    const metadata = parsePostMetadata(html);
    const imageCandidates = extractPostImageCandidates(html);

    if (!metadata.text && imageCandidates.length === 0) {
      throw new ExtractionError('NO_ACCESSIBLE_CONTENT');
    }

    return {
      originalUrl: normalizedUrl,
      normalizedUrl: resolvedNormalizedUrl,
      postIdentifier: resolvedPostIdentifier,
      sourceMethod: 'public_html',
      author: metadata.author,
      publishedAt: metadata.publishedAt,
      text: metadata.text,
      imageCandidates,
    };
  }
}

export async function extractLinkedInPost(
  rawUrl: string,
  config: AppConfig,
  deps?: ExtractionDependencies,
  adapters: LinkedInExtractionAdapter[] = [
    new AuthorizedLinkedInApiAdapter(),
    new PublicLinkedInHtmlAdapter(),
  ]
): Promise<RawExtractedPostPayload> {
  const validation = validateLinkedInUrl(rawUrl);
  if (!validation.valid || !validation.normalizedUrl || !validation.postIdentifier) {
    throw new ExtractionError(
      validation.errorCode || 'INVALID_URL',
      validation.errorMessage
    );
  }

  const authorizedAdapter = adapters.find(
    (adapter) => adapter.name === 'authorized_api' && adapter.isConfigured(config)
  );
  if (authorizedAdapter && validation.kind !== 'short_link') {
    try {
      const apiResult = await authorizedAdapter.extract(
        validation.normalizedUrl,
        validation.postIdentifier,
        config,
        deps
      );
      return {
        ...apiResult,
        originalUrl: rawUrl.trim(),
      };
    } catch {
      // Fall back cleanly to permitted public HTML adapter when authorized endpoint is unavailable for this URN
    }
  }

  const publicAdapter = adapters.find((adapter) => adapter.name === 'public_html');
  if (!publicAdapter) {
    throw new ExtractionError('INTERNAL_ERROR');
  }

  const result = await publicAdapter.extract(
    validation.normalizedUrl,
    validation.postIdentifier,
    config,
    deps
  );

  return {
    ...result,
    originalUrl: rawUrl.trim(),
  };
}
