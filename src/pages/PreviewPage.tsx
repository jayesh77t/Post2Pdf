import { ArrowLeft, ExternalLink, User } from 'lucide-react';
import { ExtractedImageGallery } from '../components/preview/ExtractedImageGallery.tsx';
import { PdfSettingsPanel } from '../components/preview/PdfSettingsPanel.tsx';
import { Button } from '../components/ui/button.tsx';
import { StatusNotice } from '../components/ui/status-notice.tsx';
import { useConversion } from '../context/ConversionContext.tsx';

function formatReadableDate(iso: string | null): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function PreviewPage() {
  const { extractionResult, error, navigate, cleanupAndReset } = useConversion();

  if (!extractionResult) {
    return (
      <section className="mx-auto max-w-3xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="rounded-xl border border-zinc-200 bg-white p-8 text-center space-y-4">
          <p className="font-mono text-xs uppercase tracking-widest text-zinc-500">
            Session Unavailable
          </p>
          <h1 className="text-2xl font-bold text-zinc-950">No active extraction session</h1>
          <p className="text-sm leading-relaxed text-zinc-600 max-w-md mx-auto">
            Temporary post extractions expire automatically for privacy or clear when a session is
            reset. Paste a publicly accessible LinkedIn post URL to start a new conversion.
          </p>
          <div className="pt-2">
            <Button onClick={() => navigate('/')}>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Return to Home</span>
            </Button>
          </div>
        </div>
      </section>
    );
  }

  const { post, jobToken } = extractionResult;
  const formattedDate = formatReadableDate(post.publishedAt);
  const readyImageCount = post.images.filter((i) => i.status === 'ready').length;

  return (
    <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
      {/* Top breadcrumb / action strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 pb-6">
        <div className="space-y-1">
          <p className="font-mono text-xs uppercase tracking-widest text-zinc-500">
            Extracted Post Preview
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-zinc-950">
            Inspect post content & configure PDF
          </h1>
        </div>
        <Button variant="secondary" size="sm" onClick={() => void cleanupAndReset()}>
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Convert Another URL</span>
        </Button>
      </div>

      {/* Warnings & error notices */}
      <div className="mt-6 space-y-4">
        {post.warnings.map((warning) => (
          <StatusNotice
            key={warning.code}
            tone="warning"
            title={
              warning.code === 'PARTIAL_EXTRACTION'
                ? 'Partial Extraction Notice'
                : warning.code === 'IMAGE_LIMIT_REACHED'
                  ? 'Image Limit Applied'
                  : 'Extraction Note'
            }
            message={warning.message}
          />
        ))}

        {error ? (
          <StatusNotice
            tone="error"
            title={error.title}
            message={error.message}
            guidance={error.guidance}
          />
        ) : null}
      </div>

      {/* Main split workspace: Post content + gallery on left, PDF configuration on right */}
      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
        <div className="lg:col-span-7 space-y-8">
          {/* Author & source metadata card */}
          <article className="rounded-xl border border-zinc-200 bg-white p-6 space-y-6">
            <div className="flex flex-col gap-4 border-b border-zinc-100 pb-5 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-3.5 min-w-0">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-700">
                  <User className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0 space-y-1">
                  <h2 className="text-base font-semibold text-zinc-950">
                    {post.author.name || 'LinkedIn Author Unavailable'}
                  </h2>
                  {post.author.headline ? (
                    <p className="text-sm text-zinc-600 leading-snug">{post.author.headline}</p>
                  ) : null}
                  <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 pt-0.5">
                    {formattedDate ? <span>Published {formattedDate}</span> : <span>Date unavailable</span>}
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {readyImageCount} {readyImageCount === 1 ? 'image' : 'images'}
                    </span>
                    {post.author.profileUrl ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <a
                          href={post.author.profileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-zinc-800 hover:underline underline-offset-2"
                        >
                          <span>Author Profile</span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      </>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>

            {/* Original URL strip */}
            <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-3">
              <p className="font-mono text-[11px] uppercase tracking-wider text-zinc-500">
                Original LinkedIn Post URL
              </p>
              <a
                href={post.normalizedUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-flex items-center gap-1.5 font-mono text-xs text-zinc-900 hover:underline break-all"
              >
                <span>{post.normalizedUrl}</span>
                <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
              </a>
            </div>

            {/* Complete extracted post text */}
            <div className="space-y-2">
              <h3 className="font-mono text-xs uppercase tracking-wider text-zinc-500">
                Extracted Post Text
              </h3>
              {post.text ? (
                <div className="max-w-prose whitespace-pre-line text-[15px] leading-relaxed text-zinc-900">
                  {post.text}
                </div>
              ) : (
                <p className="text-sm italic text-zinc-500">
                  No text commentary was publicly exposed on this post.
                </p>
              )}
            </div>
          </article>

          {/* Image gallery */}
          <ExtractedImageGallery images={post.images} jobToken={jobToken} />
        </div>

        {/* Sticky PDF settings panel */}
        <div className="lg:col-span-5">
          <PdfSettingsPanel />
        </div>
      </div>
    </section>
  );
}
