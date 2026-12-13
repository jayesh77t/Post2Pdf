import sharp from 'sharp';

export async function createFixtureImage(
  format: 'jpeg' | 'png' | 'webp',
  width = 800,
  height = 500,
  r = 32,
  g = 64,
  b = 110
): Promise<Buffer> {
  const base = sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r, g, b },
    },
  });

  if (format === 'png') return base.png().toBuffer();
  if (format === 'webp') return base.webp().toBuffer();
  return base.jpeg({ quality: 85 }).toBuffer();
}

export const SAMPLE_PUBLIC_POST_HTML = `<!doctype html>
<html lang="en">
<head>
  <title>Elena Rostova on LinkedIn: Designing reliable archival systems</title>
  <meta property="og:title" content="Elena Rostova on LinkedIn: Designing reliable archival systems" />
  <meta property="og:description" content="Fallback description" />
  <meta property="article:published_time" content="2026-10-14T09:30:00Z" />
  <script type="application/ld+json">
    {
      "@context": "https://schema.org",
      "@type": "SocialMediaPosting",
      "datePublished": "2026-10-14T09:30:00Z",
      "author": {
        "@type": "Person",
        "name": "Elena Rostova",
        "jobTitle": "Principal Systems Architect",
        "url": "https://www.linkedin.com/in/elena-rostova"
      },
      "articleBody": "Three principles for durable document pipelines:\\n\\n1. Validate boundaries before allocation.\\n2. Preserve image proportions — never stretch diagrams.\\n3. Expire ephemeral artifacts automatically."
    }
  </script>
</head>
<body>
  <div class="feed-shared-actor__avatar">
    <img src="https://media.licdn.com/dms/image/v2/profile-displayphoto-shrink_100_100/avatar.jpg" alt="Avatar" />
  </div>
  <div data-test-id="feed-images-content">
    <img src="https://media.licdn.com/dms/image/v2/post-img-1.jpg?e=1790000" alt="Architecture diagram one" width="800" height="500" />
    <img src="https://media.licdn.com/dms/image/v2/post-img-2.png?e=1790000" alt="Sequence diagram two" width="900" height="600" />
    <img src="https://media.licdn.com/dms/image/v2/post-img-1.jpg?e=1790001" alt="Duplicate image one" width="800" height="500" />
    <img src="https://media.licdn.com/dms/image/v2/post-img-3.webp?e=1790000" alt="Grid preview three" width="600" height="600" />
  </div>
</body>
</html>`;

export const SAMPLE_MISSING_META_POST_HTML = `<!doctype html>
<html>
<head><title>LinkedIn Update</title></head>
<body>
  <div class="attributed-text-segment-list__content">
    <p>Minimal post text without exposed author or date metadata — still valid &amp; cleanly preserved.</p>
  </div>
  <div class="feed-shared-image__container">
    <img src="https://media.licdn.com/dms/image/v2/single-photo.jpg" alt="Single post image" />
  </div>
</body>
</html>`;

export const SAMPLE_AUTHWALL_HTML = `<!doctype html>
<html>
<head><title>Sign In | LinkedIn</title></head>
<body>
  <div id="authwall" class="authwall-join-form">
    <h1>Sign in to view more content</h1>
    <form action="/uas/login" method="post"></form>
  </div>
</body>
</html>`;

export const publicDnsLookup = async () => [{ address: '93.184.216.34', family: 4 }];
