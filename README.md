# Post2PDF

**Post2PDF** is a free, zero-login web application that converts publicly accessible LinkedIn post URLs into a single formatted archival PDF containing the post's images in original order.

## Key Capabilities

- **URL-Only Public Extraction**: Validates and normalizes `linkedin.com` post URLs (`/posts/...`, `/feed/update/urn:li:...`, `/pulse/...`) and resolves `lnkd.in/p/...` share short links safely while stripping tracking parameters without altering post identity.
- **Honest Platform Compliance**: Respects access walls, login requirements, and rate limits. Never collects LinkedIn passwords or attempts to bypass authentication or CAPTCHAs.
- **Image Extraction & Normalization**: Downloads permitted LinkedIn media CDN images with bounded concurrency, verifies binary signatures (JPEG, PNG, WebP), guards against decompression bombs via `sharp`, converts WebP assets cleanly, and preserves aspect ratios and original sequence.
- **Pure Image-Only PDF Engine**: Generates validated PDFs using `pdf-lib` containing exclusively the extracted post images (zero outer margins, text, author info, URLs, headers, footers, or captions), supporting **Auto** image-matched page dimensions (default) alongside zero-margin **A4** & **Letter**, **Portrait** & **Landscape**, and **1 / 2 / 4 images per page** while keeping post text and author context visible on screen during preview.
- **Live Browser Preview & Secure Download**: Renders generated PDFs in-browser via **PDF.js** with zoom and pagination controls, serves downloadable `Post2PDF_LinkedIn_YYYY-MM-DD.pdf` files, and expires temporary artifacts automatically.
- **Defense-in-Depth Security**: Strict SSRF domain allowlists, DNS resolution IP checks (blocking loopback, RFC1918 private, link-local, metadata `169.254.169.254`, CGNAT, and IPv4-mapped IPv6 ranges), manual redirect hop re-validation, per-IP rate limiting, and random token-bound ephemeral storage.

---

## Architecture Overview

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, React Hook Form, Zod, Lucide React, and `pdfjs-dist` served via Vite.
- **Backend**: Node.js + Express (`server.ts` / `src/server/app.ts`) hosting:
  - `POST /api/extract` — URL validation, rate limiting, extraction, image processing, and temporary job creation.
  - `GET /api/jobs/:jobId/images/:imageId` — Token-authenticated temporary image proxy (no raw CDN URLs or disk paths exposed).
  - `POST /api/generate-pdf` — Token-authenticated PDF generation and integrity validation.
  - `GET /api/pdf/:id` — Token-authenticated inline PDF streaming and attachment download.
  - `DELETE /api/cleanup/:id` — Immediate deletion of temporary images, PDF, and job metadata.
  - `GET /api/health` — Liveness probe returning `{ "ok": true }`. It is answered before the backend finishes loading, so it only confirms that the process is up.
  - `GET /robots.txt` & `GET /sitemap.xml` — Search engine indexing rules excluding ephemeral `/preview`, `/download`, and `/api/` paths.

**Job authentication.** `POST /api/extract` returns a `jobId` and a `jobToken`. Send the token as `X-Job-Token` (or `Authorization: Bearer <token>`) on the other job endpoints. The image endpoint also accepts `?token=` because `<img>` tags cannot set headers, so configure your reverse proxy not to log query strings. API errors share one shape: `{ "error": { "code", "message", "guidance" } }`.

---

## Local Development

**Requirements**: Node.js 22.18 or newer, plus Bun or npm. `npm start` runs `node server.ts` directly, which relies on Node's built-in TypeScript type stripping (on by default since Node 22.18 and 23.6).

1. **Install dependencies**. The repository ships a `bun.lock`, so Bun installs exactly the locked versions:
   ```bash
   bun install --frozen-lockfile
   ```
   `npm install` also works, but there is no `package-lock.json`, so npm resolves fresh versions within the ranges in `package.json`.

2. **Configure environment** (optional—defaults work out of the box):
   Copy `.env.example` to `.env` and adjust limits if needed. See [Configuration](#configuration) for the variables. For a deployment, change `NODE_ENV` to `production` and set `APP_URL`, because the template ships `NODE_ENV=development`.

3. **Start the full-stack development server** (Express + Vite on port `3000`):
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000). The server listens on all network interfaces (`0.0.0.0`) by default. To keep it local or change the port, run it directly, because `npm run dev -- --flag` does not forward flags in PowerShell: `npx tsx server.ts --host 127.0.0.1 --port 3100`. The port can also come from the `PORT` environment variable. For a production server use `node server.ts --host 127.0.0.1 --port 3100`.

---

## Configuration

Settings come from the environment, and the server loads a `.env` file at startup. They are parsed in `src/config/app-config.ts`. Numeric variables must be positive integers. Invalid values silently fall back to the default.

| Variable | Default | Purpose |
| --- | --- | --- |
| `NODE_ENV` | `development` | Set to `production` for deployments. Any other value starts the Vite dev server instead of serving `dist/`. |
| `PORT` | `3000` | HTTP port. The `--port` flag overrides it. |
| `APP_URL` | `http://localhost:3000` | Public origin written into `sitemap.xml` and `robots.txt`. Set it in production. |
| `TEMP_STORAGE_PATH` | `./tmp/post2pdf` | Folder for temporary job files. |
| `JOB_TTL_MS` | `1800000` (30 min) | How long a job and its files live. |
| `CLEANUP_INTERVAL_MS` | `300000` (5 min) | How often expired jobs are swept. |
| `MAX_IMAGES_PER_POST` | `20` | Images processed per post. |
| `MAX_IMAGE_SIZE_MB` | `15` | Largest single downloaded image. |
| `MAX_TOTAL_IMAGE_SIZE_MB` | `100` | Combined size of processed images per job. |
| `MAX_PDF_SIZE_MB` | `100` | Largest generated PDF. |
| `MAX_INPUT_IMAGE_PIXELS` | `80000000` | Decode ceiling for one image (decompression-bomb guard). |
| `EXTRACTION_TIMEOUT_MS` | `20000` | Timeout for fetching the LinkedIn page. |
| `IMAGE_DOWNLOAD_TIMEOUT_MS` | `15000` | Timeout for each image request. |
| `PDF_GENERATION_TIMEOUT_MS` | `30000` | How long `/api/generate-pdf` waits before returning a timeout error. Work already running is not cancelled. |
| `RATE_LIMIT_WINDOW_MS` | `60000` | Sliding window for per-IP limits. |
| `RATE_LIMIT_MAX_REQUESTS` | `10` | Requests per window to `/api/extract`. `/api/generate-pdf` allows twice as many. |
| `MAX_CONCURRENT_JOBS` | `10` | Extractions processed at once. Extra requests get a "busy" `429` response. |
| `IMAGE_DOWNLOAD_CONCURRENCY` | `3` | Parallel image downloads per extraction. |
| `LINKEDIN_API_ACCESS_TOKEN` | empty | Enables the authorized API adapter. Leave it empty for now (see Limitations below). |

`REDIS_URL`, `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET`, and `LINKEDIN_REDIRECT_URI` are accepted but not used by the current code.

---

## Verification & Testing

- **TypeScript check** (type-checking only; no ESLint or formatter is configured):
  ```bash
  npm run lint
  ```
- **Unit & Integration test suite (Vitest)** — uses deterministic mocked HTML/image fixtures (does not require live LinkedIn access):
  ```bash
  npm test
  ```
- **End-to-End tests (Playwright)** — runs desktop (`1440×900`) and mobile (`390×844`) browser journeys. The browser mocks every API call, and the tests start `npm run dev` (or reuse a server already running on port `3000`), so they do not exercise the production build or the real extraction pipeline. Install a browser first with `npx playwright install chromium`, or set `PLAYWRIGHT_EXECUTABLE_PATH` to an installed Chrome:
  ```bash
  npm run test:e2e
  ```
- **Production build & run**:
  ```bash
  npm run build
  NODE_ENV=production npm start
  ```
  In Windows PowerShell, set the variable in its own statement:
  ```powershell
  npm run build
  $env:NODE_ENV = 'production'; npm start
  ```
  `npm start` does not set `NODE_ENV` for you. If it is anything other than `production`, the server starts the Vite dev server instead of serving `dist/`, and that dev server exposes your source files. A production page loads `/assets/index-*.js`, while a dev page loads `/@vite/client`.

---

## Deployment & Live Extraction Limitations

1. **LinkedIn Public Access Restrictions**:
   LinkedIn dynamically restricts unauthenticated server-side requests (returning HTTP `401`, `403`, `999`, or redirecting to `/authwall` / `/uas/login`). When LinkedIn denies public access, Post2PDF intentionally halts extraction and presents clear troubleshooting guidance rather than bypassing authentication or fabricating results. `LINKEDIN_API_ACCESS_TOKEN` switches on an authorized API adapter in `src/lib/linkedin/extractor.ts`, but that adapter is an unfinished seam. It returns post text only, with no images, and when its API call succeeds it takes priority over the public-page path. Posts handled that way end in `NO_ACCESSIBLE_IMAGES`, so leave the variable empty until the adapter returns images.
2. **Ephemeral Filesystem Persistence**:
   By default, `TemporaryStorageService` stores temporary artifacts under `TEMP_STORAGE_PATH` (`./tmp/post2pdf`) on local disk. On single-instance Node containers (Cloud Run, Fly.io, Railway, Docker VPS), `/tmp` or local storage works smoothly across a single request session. For multi-instance horizontal deployments, replace `TemporaryStorageService` and `SlidingWindowRateLimiter` with shared Redis (`REDIS_URL`) and object storage (GCS/S3) with lifecycle expiration rules so `/api/extract`, `/api/generate-pdf`, and `/api/pdf/:id` share state across instances.
3. **PDF Memory Ceiling**:
   Image normalization (`sharp`) and PDF assembly (`pdf-lib`) run in memory, bounded by `MAX_IMAGES_PER_POST`, `MAX_IMAGE_SIZE_MB`, `MAX_TOTAL_IMAGE_SIZE_MB`, and `MAX_PDF_SIZE_MB` (defaults: 20 images, 15 MB per image, 100 MB of images, 100 MB PDF). Size container memory accordingly (minimum 512 MB–1 GB RAM recommended for concurrent large-carousel PDFs). `MAX_INPUT_IMAGE_PIXELS` (default 80 million) caps how large one image may be when decoded, so lower it on small instances.
4. **PDF Assembly Blocks the Event Loop**:
   `pdf-lib` runs on the main thread and embeds PNG slides with CPU-heavy decoding. In a local test, a 20-slide carousel of 1080×1350 PNGs blocked the process for roughly 2 s (flat graphics) to 9 s (photographic images), while a JPEG-only carousel took well under 100 ms. During a stall the instance serves nothing else, including `/api/health`, so give platform health checks a timeout longer than your worst case. `PDF_GENERATION_TIMEOUT_MS` cannot interrupt a stall that is already running.
5. **Reverse Proxy & Rate Limiting**:
   Per-IP limits use the first `X-Forwarded-For` value when the header is present and the socket address otherwise. The server has no trusted-proxy setting, so a client can send its own header to evade the limit, and limiter state is per process. The app rate-limits only `POST /api/extract` and `POST /api/generate-pdf`. Until this changes, also enforce rate limits for all `/api/` routes at your reverse proxy or CDN.
6. **Disk Usage**:
   Each job can hold up to the image and PDF size limits above (about 200 MB with the defaults) for `JOB_TTL_MS`, and nothing caps how many jobs are stored at once. Put `TEMP_STORAGE_PATH` on a volume with a quota and alert on its usage.
