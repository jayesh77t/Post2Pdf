import { AlertCircle, ImageOff } from 'lucide-react';
import { useState } from 'react';
import type { PublicImageAsset } from '../../types/image.ts';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function GalleryImageItem({
  image,
  jobToken,
}: {
  image: PublicImageAsset;
  jobToken: string;
}) {
  const [loaded, setLoaded] = useState(false);
  const [imgError, setImgError] = useState(false);

  const indexLabel = String(image.order).padStart(2, '0');

  if (image.status === 'failed' || !image.previewUrl || imgError) {
    return (
      <div className="flex flex-col justify-between rounded-xl border border-red-200 bg-red-50/50 p-4 min-h-[200px]">
        <div className="flex items-center justify-between text-xs font-mono text-red-800">
          <span className="tabular-nums">IMAGE {indexLabel}</span>
          <span>FAILED</span>
        </div>
        <div className="my-auto flex flex-col items-center justify-center py-6 text-center">
          <AlertCircle className="h-6 w-6 text-[#DC3545] mb-2" aria-hidden="true" />
          <p className="text-sm font-medium text-red-950">Image could not be retrieved</p>
          <p className="mt-1 text-xs text-red-800/80 max-w-xs">
            {image.errorReason || 'Temporary network or validation failure.'}
          </p>
        </div>
        <div className="text-[11px] font-mono text-red-700">Excluded from generated PDF</div>
      </div>
    );
  }

  const secureSrc = `${image.previewUrl}?token=${encodeURIComponent(jobToken)}`;

  return (
    <figure className="flex flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white">
      <div className="relative flex aspect-[4/3] items-center justify-center bg-zinc-50 overflow-hidden border-b border-zinc-200">
        {!loaded ? (
          <div
            aria-hidden="true"
            className="absolute inset-0 animate-pulse bg-zinc-100"
          />
        ) : null}
        <img
          src={secureSrc}
          alt={image.alt || `Extracted LinkedIn post image ${image.order}`}
          loading="lazy"
          referrerPolicy="no-referrer"
          onLoad={() => setLoaded(true)}
          onError={() => {
            setLoaded(true);
            setImgError(true);
          }}
          className="h-full w-full object-contain p-2"
        />
      </div>
      <figcaption className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs text-zinc-600">
        <span className="font-mono font-medium tabular-nums text-zinc-900">
          IMG {indexLabel}
        </span>
        <span className="font-mono tabular-nums text-zinc-500">
          {image.width}×{image.height} · {image.pdfFormat.toUpperCase()} · {formatBytes(image.sizeBytes)}
        </span>
      </figcaption>
    </figure>
  );
}

export function ExtractedImageGallery({
  images,
  jobToken,
}: {
  images: PublicImageAsset[];
  jobToken: string;
}) {
  const readyCount = images.filter((img) => img.status === 'ready').length;
  const failedCount = images.filter((img) => img.status === 'failed').length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-zinc-200 pb-3">
        <h2 className="text-lg font-semibold text-zinc-950">Extracted Image Gallery</h2>
        <p className="font-mono text-xs tabular-nums text-zinc-500">
          {readyCount} ready
          {failedCount > 0 ? ` · ${failedCount} unavailable` : ''}
          {' · '}Exported in original order
        </p>
      </div>

      {images.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-zinc-50/70 px-6 py-12 text-center">
          <ImageOff className="h-6 w-6 text-zinc-400 mb-2.5" aria-hidden="true" />
          <p className="text-sm font-medium text-zinc-900">No images were exposed on this post</p>
          <p className="mt-1 text-xs text-zinc-500 max-w-md">
            You can still export the extracted text, author attribution, and source link into a
            formatted PDF.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {images.map((image) => (
            <GalleryImageItem key={image.id} image={image} jobToken={jobToken} />
          ))}
        </div>
      )}
    </div>
  );
}
