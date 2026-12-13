import dns from 'node:dns/promises';
import net from 'node:net';
import {
  isAllowedLinkedInHostname,
  isAllowedLinkedInShortenerHostname,
} from '../linkedin/url-validator.ts';

export type SsrfValidationMode = 'linkedin-page' | 'image-cdn';

export type DnsLookupFn = (
  hostname: string
) => Promise<Array<{ address: string; family: number }>>;

export interface SsrfCheckResult {
  allowed: boolean;
  reason?: string;
  resolvedAddresses?: string[];
}

const IMAGE_CDN_HOST_PATTERNS = [
  /^media\.licdn\.com$/i,
  /^media-[a-z0-9-]+\.licdn\.com$/i,
  /^dms\.licdn\.com$/i,
  /^dms-[a-z0-9-]+\.licdn\.com$/i,
  /^media\.licdn\.cn$/i,
];

export function isApprovedImageCdnHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return IMAGE_CDN_HOST_PATTERNS.some((pattern) => pattern.test(lower));
}

function ipv4ToInt(ip: string): number {
  const parts = ip.split('.').map((part) => Number.parseInt(part, 10));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return -1;
  }
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0;
}

function inCidr4(ipInt: number, baseIp: string, prefixBits: number): boolean {
  const baseInt = ipv4ToInt(baseIp);
  if (ipInt < 0 || baseInt < 0) return true;
  const mask = prefixBits === 0 ? 0 : (~0 << (32 - prefixBits)) >>> 0;
  return (ipInt & mask) === (baseInt & mask);
}

/**
 * Checks whether an IPv4 or IPv6 address belongs to loopback, private,
 * link-local, CGNAT, multicast, documentation, or reserved ranges.
 */
export function isPrivateOrReservedIp(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, '');
  const zoneRemoved = ip.split('%')[0];
  const version = net.isIP(zoneRemoved);

  if (version === 4) {
    const ipInt = ipv4ToInt(zoneRemoved);
    if (ipInt < 0) return true;
    return (
      inCidr4(ipInt, '0.0.0.0', 8) || // Current network
      inCidr4(ipInt, '10.0.0.0', 8) || // RFC1918 private
      inCidr4(ipInt, '100.64.0.0', 10) || // RFC6598 CGNAT
      inCidr4(ipInt, '127.0.0.0', 8) || // Loopback
      inCidr4(ipInt, '169.254.0.0', 16) || // Link-local & cloud metadata (169.254.169.254)
      inCidr4(ipInt, '172.16.0.0', 12) || // RFC1918 private
      inCidr4(ipInt, '192.0.0.0', 24) || // IETF protocol assignments
      inCidr4(ipInt, '192.0.2.0', 24) || // TEST-NET-1
      inCidr4(ipInt, '192.168.0.0', 16) || // RFC1918 private
      inCidr4(ipInt, '198.18.0.0', 15) || // Benchmarking
      inCidr4(ipInt, '198.51.100.0', 24) || // TEST-NET-2
      inCidr4(ipInt, '203.0.113.0', 24) || // TEST-NET-3
      inCidr4(ipInt, '224.0.0.0', 4) || // Multicast
      inCidr4(ipInt, '240.0.0.0', 4) // Reserved / broadcast
    );
  }

  if (version === 6) {
    // Handle IPv4-mapped IPv6 addresses such as ::ffff:127.0.0.1 or ::ffff:7f00:1
    if (zoneRemoved.startsWith('::ffff:')) {
      const suffix = zoneRemoved.slice('::ffff:'.length);
      if (net.isIP(suffix) === 4) {
        return isPrivateOrReservedIp(suffix);
      }
      const hexMatch = suffix.match(/^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i);
      if (hexMatch) {
        const hi = Number.parseInt(hexMatch[1], 16);
        const lo = Number.parseInt(hexMatch[2], 16);
        const mappedIpv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
        return isPrivateOrReservedIp(mappedIpv4);
      }
    }

    if (zoneRemoved === '::' || zoneRemoved === '::1') return true;
    const firstHextet = Number.parseInt(zoneRemoved.split(':')[0] || '0', 16);
    if (Number.isNaN(firstHextet)) return true;

    // fc00::/7 Unique local addresses (ULA)
    if ((firstHextet & 0xfe00) === 0xfc00) return true;
    // fe80::/10 Link-local
    if ((firstHextet & 0xffc0) === 0xfe80) return true;
    // ff00::/8 Multicast
    if ((firstHextet & 0xff00) === 0xff00) return true;
    // 2001:db8::/32 Documentation
    if (zoneRemoved.startsWith('2001:db8:')) return true;

    return false;
  }

  return true;
}

const defaultDnsLookup: DnsLookupFn = async (hostname: string) => {
  const results = await dns.lookup(hostname, { all: true, verbatim: true });
  return results.map((entry) => ({ address: entry.address, family: entry.family }));
};

/**
 * Validates scheme, credentials, ports, hostname allowlists, and DNS answers
 * to block SSRF, internal network probes, and DNS rebinding attacks.
 */
export async function validateRemoteUrlForFetch(
  urlString: string,
  mode: SsrfValidationMode,
  lookupFn: DnsLookupFn = defaultDnsLookup
): Promise<SsrfCheckResult> {
  let parsed: URL;
  try {
    parsed = new URL(urlString);
  } catch {
    return { allowed: false, reason: 'Malformed URL.' };
  }

  if (parsed.protocol !== 'https:') {
    return { allowed: false, reason: 'Only HTTPS destinations are permitted.' };
  }

  if (parsed.username || parsed.password) {
    return { allowed: false, reason: 'URLs containing credentials are blocked.' };
  }

  if (parsed.port && parsed.port !== '443') {
    return { allowed: false, reason: 'Non-443 ports are blocked.' };
  }

  const hostname = parsed.hostname.toLowerCase();

  // Reject raw IP literals immediately
  if (net.isIP(hostname.replace(/^\[|\]$/g, '')) !== 0) {
    return { allowed: false, reason: 'Direct IP address destinations are blocked.' };
  }

  if (hostname === 'localhost' || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    return { allowed: false, reason: 'Local or internal hostnames are blocked.' };
  }

  const hostAllowed =
    mode === 'linkedin-page'
      ? isAllowedLinkedInHostname(hostname) ||
        isAllowedLinkedInShortenerHostname(hostname) ||
        hostname === 'api.linkedin.com'
      : isApprovedImageCdnHostname(hostname);

  if (!hostAllowed) {
    return { allowed: false, reason: `Domain "${hostname}" is outside the approved allowlist.` };
  }

  let records: Array<{ address: string; family: number }>;
  try {
    records = await lookupFn(hostname);
  } catch {
    return { allowed: false, reason: `DNS resolution failed for "${hostname}".` };
  }

  if (!records || records.length === 0) {
    return { allowed: false, reason: `No DNS records returned for "${hostname}".` };
  }

  for (const record of records) {
    if (isPrivateOrReservedIp(record.address)) {
      return {
        allowed: false,
        reason: `Resolved IP address for "${hostname}" is in a blocked private or reserved range.`,
      };
    }
  }

  return {
    allowed: true,
    resolvedAddresses: records.map((r) => r.address),
  };
}

export class SsrfSecurityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SsrfSecurityError';
  }
}

export interface SafeFetchOptions {
  mode: SsrfValidationMode;
  timeoutMs: number;
  headers?: Record<string, string>;
  maxRedirects?: number;
  lookupFn?: DnsLookupFn;
  fetchFn?: typeof fetch;
}

/**
 * Performs an HTTPS fetch with manual redirect validation, per-hop DNS/IP verification,
 * and strict abort timeouts to prevent SSRF via open redirects or slow-loris responses.
 */
export async function safeFetchWithRedirects(
  initialUrl: string,
  options: SafeFetchOptions
): Promise<{ response: Response; finalUrl: string }> {
  const maxRedirects = options.maxRedirects ?? 5;
  const fetchImpl = options.fetchFn ?? fetch;
  const lookupImpl = options.lookupFn ?? defaultDnsLookup;

  let currentUrl = initialUrl;
  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => controller.abort(), options.timeoutMs);

  try {
    for (let hop = 0; hop <= maxRedirects; hop++) {
      const check = await validateRemoteUrlForFetch(currentUrl, options.mode, lookupImpl);
      if (!check.allowed) {
        throw new SsrfSecurityError(check.reason || 'Blocked remote destination.');
      }

      const response = await fetchImpl(currentUrl, {
        method: 'GET',
        headers: options.headers,
        redirect: 'manual',
        signal: controller.signal,
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) {
          return { response, finalUrl: currentUrl };
        }

        const nextUrl = new URL(location, currentUrl).toString();
        const nextParsed = new URL(nextUrl);

        // If LinkedIn redirects to login/authwall, return the redirect response so the extractor
        // can report LOGIN_REQUIRED accurately instead of looping or dropping context.
        if (
          options.mode === 'linkedin-page' &&
          isAllowedLinkedInHostname(nextParsed.hostname) &&
          /^\/(login|uas\/login|authwall|checkpoint)/i.test(nextParsed.pathname)
        ) {
          return { response, finalUrl: nextUrl };
        }

        if (hop === maxRedirects) {
          throw new SsrfSecurityError('Too many redirects encountered while fetching resource.');
        }

        currentUrl = nextUrl;
        continue;
      }

      return { response, finalUrl: currentUrl };
    }

    throw new SsrfSecurityError('Redirect limit exceeded.');
  } finally {
    clearTimeout(timeoutHandle);
  }
}
