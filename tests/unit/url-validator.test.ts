import { describe, expect, it } from 'vitest';
import {
  extractPostIdentifier,
  normalizeLinkedInUrl,
  validateLinkedInUrl,
} from '../../src/lib/linkedin/url-validator.ts';

describe('LinkedIn URL validation & normalization', () => {
  it('accepts and normalizes standard /posts/ URLs while stripping tracking params', () => {
    const raw =
      'http://uk.linkedin.com/posts/elena-rostova_systems-notes-activity-7248192041182000123-AbCd/?utm_source=share&trk=public_post&rcm=ACoAA';
    const result = validateLinkedInUrl(raw);

    expect(result.valid).toBe(true);
    expect(result.normalizedUrl).toBe(
      'https://www.linkedin.com/posts/elena-rostova_systems-notes-activity-7248192041182000123-AbCd'
    );
    expect(result.postIdentifier).toBe('urn:li:activity:7248192041182000123');
    expect(result.kind).toBe('post');
  });

  it('normalizes /embed/feed/update/ URN links without altering post identity', () => {
    const raw =
      'https://m.linkedin.com/embed/feed/update/urn:li:ugcPost:7190011223344556677?utm_medium=member_desktop#comments';
    const normalized = normalizeLinkedInUrl(raw);
    expect(normalized).toBe(
      'https://www.linkedin.com/feed/update/urn:li:ugcPost:7190011223344556677'
    );
    expect(extractPostIdentifier(new URL(normalized!))?.identifier).toBe(
      'urn:li:ugcPost:7190011223344556677'
    );
  });

  it('accepts /pulse/ article URLs and lnkd.in post share short links', () => {
    const res = validateLinkedInUrl('https://www.linkedin.com/pulse/engineering-notes-2026-jane');
    expect(res.valid).toBe(true);
    expect(res.kind).toBe('pulse_article');

    const shortPost = validateLinkedInUrl('https://lnkd.in/p/dAPHVygP?utm_source=share');
    expect(shortPost.valid).toBe(true);
    expect(shortPost.kind).toBe('short_link');
    expect(shortPost.normalizedUrl).toBe('https://lnkd.in/p/dAPHVygP');
    expect(shortPost.postIdentifier).toBe('short:dAPHVygP');

    const shortDirect = validateLinkedInUrl('http://www.lnkd.in/dAPHVygP/');
    expect(shortDirect.valid).toBe(true);
    expect(shortDirect.normalizedUrl).toBe('https://lnkd.in/dAPHVygP');
  });

  it('accepts /feed/update/ URN URLs containing updateEntityUrn parameters', () => {
    const raw =
      'https://www.linkedin.com/feed/update/urn:li:activity:7523950646983610368?updateEntityUrn=urn%3Ali%3Afs_updateV2%3A%28urn%3Ali%3Aactivity%3A7523950646983610368%2CFEED_DETAIL%2CEMPTY%2CDEFAULT%2Cfalse%29';
    const res = validateLinkedInUrl(raw);
    expect(res.valid).toBe(true);
    expect(res.kind).toBe('feed_update');
    expect(res.postIdentifier).toBe('urn:li:activity:7523950646983610368');
  });

  it('rejects malformed URLs, unsafe schemes, credentials, and non-standard ports', () => {
    expect(validateLinkedInUrl('').errorCode).toBe('INVALID_URL');
    expect(validateLinkedInUrl('not-a-valid-url').errorCode).toBe('INVALID_URL');
    expect(validateLinkedInUrl('javascript:alert(1)').errorCode).toBe('INVALID_URL');
    expect(validateLinkedInUrl('ftp://www.linkedin.com/posts/abc').errorCode).toBe('INVALID_URL');
    expect(
      validateLinkedInUrl('https://user:secret@www.linkedin.com/posts/abc-activity-12345678901')
        .errorCode
    ).toBe('INVALID_URL');
    expect(
      validateLinkedInUrl('https://www.linkedin.com:8443/posts/abc-activity-12345678901')
        .errorCode
    ).toBe('INVALID_URL');
  });

  it('rejects non-LinkedIn domains, spoofed shortener hosts, and non-post LinkedIn pages', () => {
    expect(validateLinkedInUrl('https://google.com/posts/example').errorCode).toBe(
      'UNSUPPORTED_URL'
    );
    expect(validateLinkedInUrl('https://linkedin.com.evil.com/posts/example').errorCode).toBe(
      'UNSUPPORTED_URL'
    );
    expect(validateLinkedInUrl('https://lnkd.in.evil.com/p/dAPHVygP').errorCode).toBe(
      'UNSUPPORTED_URL'
    );
    expect(validateLinkedInUrl('https://lnkd.in/').errorCode).toBe('UNSUPPORTED_URL');
    expect(validateLinkedInUrl('https://www.linkedin.com/in/jane-doe').errorCode).toBe(
      'UNSUPPORTED_URL'
    );
    expect(validateLinkedInUrl('https://www.linkedin.com/company/acme').errorCode).toBe(
      'UNSUPPORTED_URL'
    );
    expect(validateLinkedInUrl('https://www.linkedin.com/feed/').errorCode).toBe(
      'UNSUPPORTED_URL'
    );
  });
});
