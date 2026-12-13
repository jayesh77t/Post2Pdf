import { describe, expect, it } from 'vitest';
import { validateImageBufferAndMime } from '../../src/lib/security/file-security.ts';
import { SlidingWindowRateLimiter } from '../../src/lib/security/rate-limiter.ts';
import {
  isPrivateOrReservedIp,
  safeFetchWithRedirects,
  SsrfSecurityError,
  validateRemoteUrlForFetch,
} from '../../src/lib/security/ssrf-protection.ts';
import { createFixtureImage, publicDnsLookup } from '../fixtures/linkedin-fixtures.ts';

describe('SSRF protection & network hardening', () => {
  it('blocks private, loopback, link-local, metadata, and IPv4-mapped IPv6 addresses', () => {
    expect(isPrivateOrReservedIp('127.0.0.1')).toBe(true);
    expect(isPrivateOrReservedIp('10.20.30.40')).toBe(true);
    expect(isPrivateOrReservedIp('172.16.0.1')).toBe(true);
    expect(isPrivateOrReservedIp('192.168.1.50')).toBe(true);
    expect(isPrivateOrReservedIp('169.254.169.254')).toBe(true);
    expect(isPrivateOrReservedIp('100.64.0.5')).toBe(true);
    expect(isPrivateOrReservedIp('::1')).toBe(true);
    expect(isPrivateOrReservedIp('fc00::1')).toBe(true);
    expect(isPrivateOrReservedIp('fe80::1')).toBe(true);
    expect(isPrivateOrReservedIp('::ffff:127.0.0.1')).toBe(true);
    expect(isPrivateOrReservedIp('::ffff:169.254.169.254')).toBe(true);
    expect(isPrivateOrReservedIp('93.184.216.34')).toBe(false);
  });

  it('rejects non-allowlisted domains, direct IP literals, and DNS resolving to private IPs', async () => {
    const directIp = await validateRemoteUrlForFetch(
      'https://127.0.0.1/posts/test',
      'linkedin-page',
      publicDnsLookup
    );
    expect(directIp.allowed).toBe(false);

    const evilDomain = await validateRemoteUrlForFetch(
      'https://evil.example.com/posts/test',
      'linkedin-page',
      publicDnsLookup
    );
    expect(evilDomain.allowed).toBe(false);

    const dnsRebindAttempt = await validateRemoteUrlForFetch(
      'https://www.linkedin.com/posts/test',
      'linkedin-page',
      async () => [{ address: '169.254.169.254', family: 4 }]
    );
    expect(dnsRebindAttempt.allowed).toBe(false);

    const validImageCdn = await validateRemoteUrlForFetch(
      'https://media.licdn.com/dms/image/v2/photo.jpg',
      'image-cdn',
      publicDnsLookup
    );
    expect(validImageCdn.allowed).toBe(true);
  });

  it('validates every redirect hop and blocks open redirects to external or private targets', async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(null, {
        status: 302,
        headers: { location: 'https://169.254.169.254/latest/meta-data/' },
      });

    await expect(
      safeFetchWithRedirects('https://www.linkedin.com/posts/example-activity-12345678901', {
        mode: 'linkedin-page',
        timeoutMs: 2000,
        fetchFn: mockFetch,
        lookupFn: publicDnsLookup,
      })
    ).rejects.toThrow(SsrfSecurityError);
  });
});

describe('File security & rate limiting', () => {
  it('validates magic-byte signatures for JPEG/PNG/WebP and rejects spoofed HTML/SVG payloads', async () => {
    const pngBuf = await createFixtureImage('png', 120, 120);
    const ok = validateImageBufferAndMime(pngBuf, 'image/png', 1024 * 1024);
    expect(ok.valid).toBe(true);
    expect(ok.format).toBe('png');

    const spoofed = Buffer.from('<svg onload="alert(1)"></svg>', 'utf8');
    const bad = validateImageBufferAndMime(spoofed, 'image/png', 1024 * 1024);
    expect(bad.valid).toBe(false);

    const mismatch = validateImageBufferAndMime(pngBuf, 'image/jpeg', 1024 * 1024);
    expect(mismatch.valid).toBe(false);
  });

  it('enforces sliding-window per-IP rate limits accurately', () => {
    const limiter = new SlidingWindowRateLimiter(10_000, 3);
    expect(limiter.check('1.2.3.4', 1000).allowed).toBe(true);
    expect(limiter.check('1.2.3.4', 2000).allowed).toBe(true);
    expect(limiter.check('1.2.3.4', 3000).allowed).toBe(true);
    const blocked = limiter.check('1.2.3.4', 4000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

    // Different IP unaffected, and window expires cleanly after 10s
    expect(limiter.check('5.6.7.8', 4000).allowed).toBe(true);
    expect(limiter.check('1.2.3.4', 12_000).allowed).toBe(true);
  });
});
