import type { ExtractionErrorCode } from '../../types/post.ts';

export type LinkedInUrlKind = 'post' | 'feed_update' | 'pulse_article' | 'short_link';

export interface LinkedInUrlValidationResult {
  valid: boolean;
  originalUrl: string;
  normalizedUrl?: string;
  postIdentifier?: string;
  kind?: LinkedInUrlKind;
  errorCode?: Extract<ExtractionErrorCode, 'INVALID_URL' | 'UNSUPPORTED_URL'>;
  errorMessage?: string;
}

const ALLOWED_HOSTNAMES = new Set([
  'linkedin.com',
  'www.linkedin.com',
  'm.linkedin.com',
  'mobile.linkedin.com',
]);

const ALLOWED_SHORTENER_HOSTNAMES = new Set(['lnkd.in', 'www.lnkd.in']);

// Common 2-letter regional LinkedIn subdomains (e.g. uk.linkedin.com, de.linkedin.com, in.linkedin.com)
const REGIONAL_SUBDOMAIN_RE = /^[a-z]{2}\.linkedin\.com$/i;

const POST_PATH_RE = /^\/posts\/([A-Za-z0-9_%\-.,]+)\/?$/i;
const FEED_UPDATE_PATH_RE = /^\/(?:embed\/)?feed\/update\/(urn:li:(?:activity|share|ugcPost):[A-Za-z0-9_-]+)\/?$/i;
const PULSE_PATH_RE = /^\/pulse\/([A-Za-z0-9_%\-.,]+)\/?$/i;
const SHORT_LINK_PATH_RE = /^\/(?:p\/)?([A-Za-z0-9_-]{4,64})\/?$/;

const TRACKING_QUERY_PARAMS = new Set([
  'trk',
  'trkinfo',
  'rcm',
  'lipi',
  'midtoken',
  'midsig',
  'refid',
  'trackingid',
  'originalsubdomain',
  'otptoken',
  'licu',
  'fbclid',
  'gclid',
  'mc_cid',
  'mc_eid',
]);

export function isAllowedLinkedInHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return ALLOWED_HOSTNAMES.has(lower) || REGIONAL_SUBDOMAIN_RE.test(lower);
}

export function isAllowedLinkedInShortenerHostname(hostname: string): boolean {
  return ALLOWED_SHORTENER_HOSTNAMES.has(hostname.toLowerCase());
}

export function extractPostIdentifier(parsed: URL): { identifier: string; kind: LinkedInUrlKind } | null {
  if (isAllowedLinkedInShortenerHostname(parsed.hostname)) {
    const shortMatch = parsed.pathname.match(SHORT_LINK_PATH_RE);
    if (shortMatch?.[1]) {
      return {
        identifier: `short:${shortMatch[1]}`,
        kind: 'short_link',
      };
    }
    return null;
  }

  const pathname = parsed.pathname;

  const feedMatch = pathname.match(FEED_UPDATE_PATH_RE);
  if (feedMatch?.[1]) {
    return {
      identifier: feedMatch[1],
      kind: 'feed_update',
    };
  }

  const postMatch = pathname.match(POST_PATH_RE);
  if (postMatch?.[1]) {
    const slug = postMatch[1];
    // Prefer canonical URN-style activity/ugcPost/share ID when present in slug
    const activityMatch = slug.match(/-(activity|ugcPost|share)-(\d{10,})/i);
    if (activityMatch?.[1] && activityMatch?.[2]) {
      return {
        identifier: `urn:li:${activityMatch[1]}:${activityMatch[2]}`,
        kind: 'post',
      };
    }
    return {
      identifier: `post:${slug}`,
      kind: 'post',
    };
  }

  const pulseMatch = pathname.match(PULSE_PATH_RE);
  if (pulseMatch?.[1]) {
    return {
      identifier: `pulse:${pulseMatch[1]}`,
      kind: 'pulse_article',
    };
  }

  return null;
}

export function normalizeLinkedInUrl(rawInput: string): string | null {
  const result = validateLinkedInUrl(rawInput);
  return result.valid && result.normalizedUrl ? result.normalizedUrl : null;
}

export function validateLinkedInUrl(rawInput: string): LinkedInUrlValidationResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      valid: false,
      originalUrl: rawInput,
      errorCode: 'INVALID_URL',
      errorMessage: 'Please enter a LinkedIn post URL.',
    };
  }

  if (trimmed.length > 2048 || /\s/.test(trimmed)) {
    return {
      valid: false,
      originalUrl: rawInput,
      errorCode: 'INVALID_URL',
      errorMessage: 'The URL format is invalid or contains whitespace.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      originalUrl: rawInput,
      errorCode: 'INVALID_URL',
      errorMessage: 'Enter a complete URL beginning with https://www.linkedin.com/ or https://lnkd.in/.',
    };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      valid: false,
      originalUrl: rawInput,
      errorCode: 'INVALID_URL',
      errorMessage: 'Only HTTP and HTTPS URLs are permitted.',
    };
  }

  if (parsed.username || parsed.password) {
    return {
      valid: false,
      originalUrl: rawInput,
      errorCode: 'INVALID_URL',
      errorMessage: 'URLs containing embedded usernames or passwords are not permitted.',
    };
  }

  if (parsed.port && parsed.port !== '443' && parsed.port !== '80') {
    return {
      valid: false,
      originalUrl: rawInput,
      errorCode: 'INVALID_URL',
      errorMessage: 'Non-standard network ports are not permitted.',
    };
  }

  const isLinkedInHost = isAllowedLinkedInHostname(parsed.hostname);
  const isShortHost = isAllowedLinkedInShortenerHostname(parsed.hostname);

  if (!isLinkedInHost && !isShortHost) {
    return {
      valid: false,
      originalUrl: rawInput,
      errorCode: 'UNSUPPORTED_URL',
      errorMessage: 'Only official linkedin.com and lnkd.in post URLs are supported.',
    };
  }

  const extracted = extractPostIdentifier(parsed);
  if (!extracted) {
    return {
      valid: false,
      originalUrl: rawInput,
      errorCode: 'UNSUPPORTED_URL',
      errorMessage: isShortHost
        ? 'This shortened lnkd.in link does not point to an individual LinkedIn post.'
        : 'This LinkedIn link does not point to an individual post. Supported formats include /posts/..., /feed/update/urn:li:activity:..., /pulse/..., and lnkd.in/p/... share links.',
    };
  }

  const normalized = new URL(parsed.toString());
  normalized.protocol = 'https:';
  normalized.hostname = isShortHost ? 'lnkd.in' : 'www.linkedin.com';
  normalized.port = '';
  normalized.hash = '';

  // Normalize /embed/feed/update/... -> /feed/update/... without altering post identity
  if (!isShortHost && normalized.pathname.toLowerCase().startsWith('/embed/feed/update/')) {
    normalized.pathname = normalized.pathname.slice('/embed'.length);
  }

  // Remove trailing slash cleanly
  if (normalized.pathname.length > 1 && normalized.pathname.endsWith('/')) {
    normalized.pathname = normalized.pathname.slice(0, -1);
  }

  // Safely strip known tracking query parameters while keeping identity-relevant parameters intact
  const cleanedParams = new URLSearchParams();
  for (const [key, value] of normalized.searchParams.entries()) {
    const lowerKey = key.toLowerCase();
    if (lowerKey.startsWith('utm_') || TRACKING_QUERY_PARAMS.has(lowerKey)) {
      continue;
    }
    cleanedParams.append(key, value);
  }
  normalized.search = cleanedParams.toString();

  return {
    valid: true,
    originalUrl: rawInput,
    normalizedUrl: normalized.toString(),
    postIdentifier: extracted.identifier,
    kind: extracted.kind,
  };
}
