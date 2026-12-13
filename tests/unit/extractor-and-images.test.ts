import { describe, expect, it } from 'vitest';
import { loadAppConfig } from '../../src/config/app-config.ts';
import { downloadAndProcessImages } from '../../src/lib/image/image-downloader.ts';
import { extractPostImageCandidates } from '../../src/lib/linkedin/image-extractor.ts';
import { ExtractionError, extractLinkedInPost } from '../../src/lib/linkedin/extractor.ts';
import {
  createFixtureImage,
  publicDnsLookup,
  SAMPLE_AUTHWALL_HTML,
  SAMPLE_MISSING_META_POST_HTML,
  SAMPLE_PUBLIC_POST_HTML,
} from '../fixtures/linkedin-fixtures.ts';

describe('LinkedIn extractor & image processing', () => {
  const baseConfig = loadAppConfig({
    MAX_IMAGES_PER_POST: '20',
    MAX_IMAGE_SIZE_MB: '1',
    MAX_TOTAL_IMAGE_SIZE_MB: '10',
  });

  it('extracts metadata, filters avatars, deduplicates images, and preserves order', async () => {
    const jpg = await createFixtureImage('jpeg', 800, 500);
    const png = await createFixtureImage('png', 900, 600);
    const webp = await createFixtureImage('webp', 600, 600);

    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes('www.linkedin.com/posts/')) {
        return new Response(SAMPLE_PUBLIC_POST_HTML, {
          status: 200,
          headers: { 'content-type': 'text/html; charset=utf-8' },
        });
      }
      if (url.includes('post-img-1.jpg')) {
        return new Response(new Uint8Array(jpg), { status: 200, headers: { 'content-type': 'image/jpeg' } });
      }
      if (url.includes('post-img-2.png')) {
        return new Response(new Uint8Array(png), { status: 200, headers: { 'content-type': 'image/png' } });
      }
      if (url.includes('post-img-3.webp')) {
        return new Response(new Uint8Array(webp), { status: 200, headers: { 'content-type': 'image/webp' } });
      }
      return new Response(null, { status: 404 });
    };

    const raw = await extractLinkedInPost(
      'https://www.linkedin.com/posts/elena-rostova_systems-notes-activity-7248192041182000123-AbCd',
      baseConfig,
      { fetchFn: mockFetch, lookupFn: publicDnsLookup }
    );

    expect(raw.author.name).toBe('Elena Rostova');
    expect(raw.author.headline).toBe('Principal Systems Architect');
    expect(raw.publishedAt).toBe('2026-10-14T09:30:00.000Z');
    expect(raw.text).toContain('Three principles for durable document pipelines');
    // Avatar filtered out and duplicate post-img-1.jpg removed, leaving 3 unique ordered images
    expect(raw.imageCandidates).toHaveLength(3);
    expect(raw.imageCandidates.map((i) => i.order)).toEqual([1, 2, 3]);

    const batch = await downloadAndProcessImages(raw.imageCandidates, baseConfig, {
      fetchFn: mockFetch,
      lookupFn: publicDnsLookup,
    });

    expect(batch.images).toHaveLength(3);
    expect(batch.images.every((img) => img.status === 'ready')).toBe(true);
    // WebP image converted cleanly into PDF-compatible JPEG/PNG
    expect(['jpeg', 'png']).toContain(batch.images[2]?.pdfFormat);
  });

  it('rigorously excludes author profile display photos, background images, and company logos from post image candidates', () => {
    const htmlWithAvatars = `<!doctype html>
<html>
<head><title>Test Post</title></head>
<body>
  <article>
    <div data-test-id="main-feed-activity-card__entity-lockup">
      <a href="https://www.linkedin.com/in/author?trk=public_post_feed-actor-image">
        <img class="hue-web-entity__image rounded-[50%]" src="https://media.licdn.com/dms/image/v2/profile-displayphoto-scale_400_400/avatar.jpg" alt="View profile for Author" />
      </a>
    </div>
    <div class="cover-img">
      <img src="https://media.licdn.com/dms/image/v2/profile-displaybackgroundimage-shrink_200_800/bg.jpg" alt="" />
    </div>
    <div class="company-logo">
      <img src="https://media.licdn.com/dms/image/v2/company-logo_200_200/logo.jpg" alt="" />
    </div>
    <div class="feed-shared-image__container">
      <img src="https://media.licdn.com/dms/image/v2/feedshare-image-high-res/post-slide-1.jpg" alt="Post Slide 1" />
      <img src="https://media.licdn.com/dms/image/v2/feedshare-image-high-res/post-slide-2.jpg" alt="Post Slide 2" />
    </div>
  </article>
</body>
</html>`;

    const candidates = extractPostImageCandidates(htmlWithAvatars);

    expect(candidates).toHaveLength(2);
    expect(candidates[0].url).toContain('post-slide-1.jpg');
    expect(candidates[1].url).toContain('post-slide-2.jpg');
    expect(candidates.some((c: { url: string }) => c.url.includes('profile-displayphoto'))).toBe(false);
    expect(candidates.some((c: { url: string }) => c.url.includes('profile-displaybackgroundimage'))).toBe(false);
    expect(candidates.some((c: { url: string }) => c.url.includes('company-logo'))).toBe(false);
  });

  it('handles missing author and missing publication date gracefully', async () => {
    const jpg = await createFixtureImage('jpeg', 700, 420);
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes('www.linkedin.com/posts/')) {
        return new Response(SAMPLE_MISSING_META_POST_HTML, {
          status: 200,
          headers: { 'content-type': 'text/html' },
        });
      }
      return new Response(new Uint8Array(jpg), { status: 200, headers: { 'content-type': 'image/jpeg' } });
    };

    const raw = await extractLinkedInPost(
      'https://www.linkedin.com/posts/minimal-update-activity-7248192041182000999',
      baseConfig,
      { fetchFn: mockFetch, lookupFn: publicDnsLookup }
    );

    expect(raw.author.name).toBeNull();
    expect(raw.publishedAt).toBeNull();
    expect(raw.text).toContain('Minimal post text');
    expect(raw.imageCandidates).toHaveLength(1);
  });

  it('isolates partial image download failures and enforces per-image byte limits', async () => {
    const smallJpg = await createFixtureImage('jpeg', 400, 300);
    const oversizedPayload = Buffer.alloc(1_500_000, 0xff); // > 1 MB limit in baseConfig

    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes('img-ok.jpg')) {
        return new Response(new Uint8Array(smallJpg), { status: 200, headers: { 'content-type': 'image/jpeg' } });
      }
      if (url.includes('img-too-big.jpg')) {
        return new Response(new Uint8Array(oversizedPayload), { status: 200, headers: { 'content-type': 'image/jpeg' } });
      }
      return new Response(null, { status: 502 });
    };

    const batch = await downloadAndProcessImages(
      [
        { url: 'https://media.licdn.com/dms/img-ok.jpg', order: 1 },
        { url: 'https://media.licdn.com/dms/img-too-big.jpg', order: 2 },
        { url: 'https://media.licdn.com/dms/img-502.jpg', order: 3 },
      ],
      baseConfig,
      { fetchFn: mockFetch, lookupFn: publicDnsLookup }
    );

    expect(batch.images[0]?.status).toBe('ready');
    expect(batch.images[1]?.status).toBe('failed');
    expect(batch.images[2]?.status).toBe('failed');
  });

  it('reports honest errors on authwall HTML, login redirects, HTTP 999, and 404 posts', async () => {
    const url = 'https://www.linkedin.com/posts/private-example-activity-7248192041182000123';

    await expect(
      extractLinkedInPost(url, baseConfig, {
        fetchFn: async () =>
          new Response(SAMPLE_AUTHWALL_HTML, { status: 200, headers: { 'content-type': 'text/html' } }),
        lookupFn: publicDnsLookup,
      })
    ).rejects.toMatchObject({ code: 'LOGIN_REQUIRED' } satisfies Partial<ExtractionError>);

    await expect(
      extractLinkedInPost(url, baseConfig, {
        fetchFn: async () =>
          ({ status: 999, ok: false, headers: new Headers() }) as unknown as Response,
        lookupFn: publicDnsLookup,
      })
    ).rejects.toMatchObject({ code: 'ACCESS_RESTRICTED' } satisfies Partial<ExtractionError>);

    await expect(
      extractLinkedInPost(url, baseConfig, {
        fetchFn: async () => new Response(null, { status: 403 }),
        lookupFn: publicDnsLookup,
      })
    ).rejects.toMatchObject({ code: 'ACCESS_RESTRICTED' } satisfies Partial<ExtractionError>);

    await expect(
      extractLinkedInPost(url, baseConfig, {
        fetchFn: async () => new Response(null, { status: 404 }),
        lookupFn: publicDnsLookup,
      })
    ).rejects.toMatchObject({ code: 'NOT_FOUND' } satisfies Partial<ExtractionError>);
  });

  it('resolves lnkd.in/p/... redirects and interstitial HTML pages into canonical post URLs and blocks non-post targets', async () => {
    const resolvedPostUrl =
      'https://www.linkedin.com/posts/elena-rostova_systems-notes-ugcPost-7523950644781727744-EnKL/?utm_source=share';

    // Case 1: HTTP 301 redirect from lnkd.in/p/... to www.linkedin.com/posts/...
    const rawFromRedirect = await extractLinkedInPost('https://lnkd.in/p/dAPHVygP', baseConfig, {
      fetchFn: async (input) => {
        const u = String(input);
        if (u.startsWith('https://lnkd.in/p/dAPHVygP')) {
          return new Response(null, {
            status: 301,
            headers: { location: resolvedPostUrl },
          });
        }
        if (u.includes('ugcPost-7523950644781727744-EnKL')) {
          return new Response(SAMPLE_PUBLIC_POST_HTML, {
            status: 200,
            headers: { 'content-type': 'text/html' },
          });
        }
        return new Response(null, { status: 404 });
      },
      lookupFn: publicDnsLookup,
    });

    expect(rawFromRedirect.originalUrl).toBe('https://lnkd.in/p/dAPHVygP');
    expect(rawFromRedirect.normalizedUrl).toBe(
      'https://www.linkedin.com/posts/elena-rostova_systems-notes-ugcPost-7523950644781727744-EnKL'
    );
    expect(rawFromRedirect.postIdentifier).toBe('urn:li:ugcPost:7523950644781727744');
    expect(rawFromRedirect.imageCandidates).toHaveLength(3);

    // Case 2: 200 OK interstitial HTML page containing target post anchor
    const interstitialHtml = `<!doctype html><html><body><a href="${resolvedPostUrl}">Continue</a></body></html>`;
    const rawFromInterstitial = await extractLinkedInPost('https://lnkd.in/p/dAPHVygP', baseConfig, {
      fetchFn: async (input) => {
        const u = String(input);
        if (u.startsWith('https://lnkd.in/')) {
          return new Response(interstitialHtml, {
            status: 200,
            headers: { 'content-type': 'text/html' },
          });
        }
        return new Response(SAMPLE_PUBLIC_POST_HTML, {
          status: 200,
          headers: { 'content-type': 'text/html' },
        });
      },
      lookupFn: publicDnsLookup,
    });
    expect(rawFromInterstitial.postIdentifier).toBe('urn:li:ugcPost:7523950644781727744');

    // Case 3: lnkd.in pointing to a profile page (/in/...) fails cleanly with UNSUPPORTED_URL
    await expect(
      extractLinkedInPost('https://lnkd.in/p/notAPost', baseConfig, {
        fetchFn: async (input) => {
          const u = String(input);
          if (u.startsWith('https://lnkd.in/')) {
            return new Response(null, {
              status: 301,
              headers: { location: 'https://www.linkedin.com/in/someone-profile' },
            });
          }
          return new Response('<html><body>Profile</body></html>', {
            status: 200,
            headers: { 'content-type': 'text/html' },
          });
        },
        lookupFn: publicDnsLookup,
      })
    ).rejects.toMatchObject({ code: 'UNSUPPORTED_URL' } satisfies Partial<ExtractionError>);

    // Case 4: lnkd.in redirecting to external arbitrary domain is blocked by SSRF policy
    await expect(
      extractLinkedInPost('https://lnkd.in/p/externalLink', baseConfig, {
        fetchFn: async () =>
          new Response(null, {
            status: 302,
            headers: { location: 'https://evil.example.com/payload' },
          }),
        lookupFn: publicDnsLookup,
      })
    ).rejects.toMatchObject({ code: 'SSRF_BLOCKED' } satisfies Partial<ExtractionError>);
  });
});
