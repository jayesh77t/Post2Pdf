import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { cn } from '../../lib/utils/cn.ts';
import type { ImagesPerPageOption, PdfOrientation, PdfPageSize } from '../../types/pdf.ts';

const SAMPLE_AUTHOR = {
  initials: 'ER',
  name: 'Elena Rostova',
  headline: 'Principal Systems Architect · Distributed Infrastructure',
  date: '2026-10-14',
};

const SAMPLE_PARAGRAPHS = [
  'Four rules we keep pinned above every architecture review when designing durable document pipelines:',
  '1. Validate input boundaries before allocating memory or network sockets.\n2. Preserve media aspect ratios strictly—never crop diagrams to fit a fixed template.\n3. Match PDF page bounds cleanly to your images or fill A4 and Letter sheets edge-to-edge.',
];

interface SamplePlate {
  id: string;
  title: string;
  width: number;
  height: number;
  aspectClass: string;
}

const SAMPLE_PLATES: SamplePlate[] = [
  { id: '01', title: 'Vertical Checklist', width: 900, height: 1200, aspectClass: 'aspect-[3/4]' },
  { id: '02', title: 'Image Normalization Queue', width: 1280, height: 800, aspectClass: 'aspect-[16/10]' },
  { id: '03', title: 'Matrix Overview', width: 1000, height: 1000, aspectClass: 'aspect-square' },
  { id: '04', title: 'Cleanup Sequence', width: 1280, height: 720, aspectClass: 'aspect-[16/9]' },
];

function PlateIllustration({
  index,
  edgeToEdge = false,
}: {
  index: number;
  edgeToEdge?: boolean;
}) {
  const plate = SAMPLE_PLATES[index] ?? SAMPLE_PLATES[0]!;
  return (
    <svg
      viewBox={`0 0 ${plate.width} ${plate.height}`}
      className="block h-full w-full"
      aria-hidden="true"
    >
      <rect
        x="0"
        y="0"
        width={plate.width}
        height={plate.height}
        fill="#FAFAFA"
        stroke={edgeToEdge ? 'none' : '#E4E4E7'}
        strokeWidth={edgeToEdge ? '0' : '8'}
      />
      {index === 0 ? (
        <>
          <line x1="120" y1="0" x2="120" y2="1200" stroke="#D4D4D8" strokeWidth="4" />
          <line x1="120" y1="210" x2="820" y2="210" stroke="#18181B" strokeWidth="8" />
          <rect x="170" y="100" width="460" height="60" fill="#18181B" />
          <rect x="170" y="290" width="600" height="32" fill="#71717A" />
          <rect x="170" y="380" width="520" height="32" fill="#71717A" />
          <rect
            x="170"
            y="490"
            width="600"
            height="560"
            fill="#FFFFFF"
            stroke="#18181B"
            strokeWidth="6"
          />
          <line x1="220" y1="590" x2="700" y2="590" stroke="#18181B" strokeWidth="10" />
          <line x1="220" y1="680" x2="650" y2="680" stroke="#71717A" strokeWidth="8" />
          <line x1="220" y1="770" x2="680" y2="770" stroke="#71717A" strokeWidth="8" />
          <line x1="220" y1="860" x2="610" y2="860" stroke="#71717A" strokeWidth="8" />
          <line x1="220" y1="950" x2="670" y2="950" stroke="#18181B" strokeWidth="10" />
        </>
      ) : index === 1 ? (
        <>
          <rect x="130" y="140" width="1020" height="120" fill="#FFFFFF" stroke="#18181B" strokeWidth="8" />
          <rect x="130" y="340" width="1020" height="120" fill="#FFFFFF" stroke="#71717A" strokeWidth="8" />
          <rect x="130" y="540" width="1020" height="120" fill="#18181B" />
        </>
      ) : index === 2 ? (
        <>
          <rect x="140" y="140" width="330" height="330" fill="#FFFFFF" stroke="#18181B" strokeWidth="8" />
          <rect x="530" y="140" width="330" height="330" fill="#FFFFFF" stroke="#18181B" strokeWidth="8" />
          <rect x="140" y="530" width="330" height="330" fill="#FFFFFF" stroke="#18181B" strokeWidth="8" />
          <rect x="530" y="530" width="330" height="330" fill="#18181B" />
        </>
      ) : (
        <>
          <circle cx="370" cy="360" r="170" fill="#FFFFFF" stroke="#18181B" strokeWidth="8" />
          <line x1="540" y1="360" x2="770" y2="360" stroke="#18181B" strokeWidth="8" />
          <rect x="770" y="210" width="310" height="300" fill="#FFFFFF" stroke="#18181B" strokeWidth="8" />
          <line x1="830" y1="310" x2="1020" y2="310" stroke="#18181B" strokeWidth="8" />
          <line x1="830" y1="395" x2="980" y2="395" stroke="#71717A" strokeWidth="8" />
        </>
      )}
    </svg>
  );
}

export function ExamplePreviewSection() {
  const [pageSize, setPageSize] = useState<PdfPageSize>('Auto');
  const [orientation, setOrientation] = useState<PdfOrientation>('portrait');
  const [imagesPerPage, setImagesPerPage] = useState<ImagesPerPageOption>(1);
  const [pageIndex, setPageIndex] = useState(0);

  const isAuto = pageSize === 'Auto';

  const pages = useMemo(() => {
    const chunked: Array<{ plates: SamplePlate[] }> = [];
    for (let i = 0; i < SAMPLE_PLATES.length; i += imagesPerPage) {
      chunked.push({ plates: SAMPLE_PLATES.slice(i, i + imagesPerPage) });
    }
    return chunked;
  }, [imagesPerPage]);

  const safePageIndex = Math.min(pageIndex, pages.length - 1);
  const activePage = pages[safePageIndex] ?? pages[0]!;

  const handleLayoutChange = (nextCount: ImagesPerPageOption) => {
    setImagesPerPage(nextCount);
    setPageIndex(0);
  };

  const singleAutoPlate = isAuto && activePage.plates.length === 1 ? activePage.plates[0]! : null;
  const autoGridCols =
    activePage.plates.length === 2
      ? activePage.plates.reduce((sum, p) => sum + p.width / p.height, 0) / 2 >= 1
        ? 'grid-cols-1'
        : 'grid-cols-2'
      : 'grid-cols-2';

  return (
    <section id="example-preview" className="border-b border-zinc-200 bg-zinc-50/70">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between pb-8 border-b border-zinc-200">
          <div className="space-y-2 max-w-2xl">
            <p className="font-mono text-xs uppercase tracking-widest text-zinc-500">
              Example Conversion Preview
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold text-zinc-950">
              From post images to edge-to-edge PDF sheets.
            </h2>
          </div>
          <p className="text-xs text-zinc-500 max-w-xs">
            Interactive formatting preview showing Auto image-matched page dimensions alongside
            zero-margin A4 and Letter sheets.
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
          {/* Left: Source LinkedIn post representation */}
          <div className="lg:col-span-5 rounded-xl border border-zinc-200 bg-white p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-4">
              <span className="font-mono text-xs text-zinc-500">SOURCE POST (ON SCREEN)</span>
              <span className="font-mono text-xs tabular-nums text-zinc-500">04 PLATES</span>
            </div>

            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 font-mono text-xs font-semibold text-zinc-900">
                {SAMPLE_AUTHOR.initials}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-zinc-950">{SAMPLE_AUTHOR.name}</p>
                <p className="text-xs text-zinc-500 truncate">{SAMPLE_AUTHOR.headline}</p>
                <p className="font-mono text-[11px] text-zinc-400 mt-0.5">{SAMPLE_AUTHOR.date}</p>
              </div>
            </div>

            <div className="space-y-3 text-sm leading-relaxed text-zinc-700">
              {SAMPLE_PARAGRAPHS.map((para) => (
                <p key={para} className="whitespace-pre-line">
                  {para}
                </p>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              {SAMPLE_PLATES.map((plate, plateIdx) => (
                <div
                  key={plate.id}
                  className="rounded-lg border border-zinc-200 bg-zinc-50 p-2 space-y-1.5"
                >
                  <div className="aspect-[4/3] overflow-hidden rounded border border-zinc-200 bg-white flex items-center justify-center">
                    <div className={cn('max-h-full max-w-full h-full w-full flex items-center justify-center')}>
                      <PlateIllustration index={plateIdx} />
                    </div>
                  </div>
                  <p className="font-mono text-[11px] text-zinc-600 truncate">
                    {plate.id} · {plate.title}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Right: Interactive pure-images PDF sheet preview */}
          <div className="lg:col-span-7 rounded-xl border border-zinc-200 bg-white p-5 sm:p-6 space-y-5">
            {/* Interactive format controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-4">
              <div className="flex flex-wrap items-center gap-2">
                <div
                  role="group"
                  aria-label="Preview page size"
                  className="inline-flex rounded-lg border border-zinc-200 bg-zinc-100 p-0.5"
                >
                  {(['Auto', 'A4', 'Letter'] as const).map((size) => (
                    <button
                      key={size}
                      type="button"
                      onClick={() => setPageSize(size)}
                      className={cn(
                        'rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0',
                        pageSize === size
                          ? 'bg-white text-zinc-950 shadow-xs'
                          : 'text-zinc-600 hover:text-zinc-950'
                      )}
                    >
                      {size}
                    </button>
                  ))}
                </div>

                <div
                  role="group"
                  aria-label="Preview orientation"
                  className={cn(
                    'inline-flex rounded-lg border border-zinc-200 bg-zinc-100 p-0.5',
                    isAuto && 'opacity-50'
                  )}
                >
                  {(['portrait', 'landscape'] as const).map((orient) => (
                    <button
                      key={orient}
                      type="button"
                      disabled={isAuto}
                      onClick={() => setOrientation(orient)}
                      className={cn(
                        'rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0',
                        isAuto ? 'cursor-not-allowed' : 'cursor-pointer',
                        !isAuto && orientation === orient
                          ? 'bg-white text-zinc-950 shadow-xs'
                          : 'text-zinc-600 hover:text-zinc-950 disabled:hover:text-zinc-600'
                      )}
                    >
                      {orient}
                    </button>
                  ))}
                </div>

                <div
                  role="group"
                  aria-label="Preview images per page"
                  className="inline-flex rounded-lg border border-zinc-200 bg-zinc-100 p-0.5"
                >
                  {([1, 2, 4] as const).map((count) => (
                    <button
                      key={count}
                      type="button"
                      onClick={() => handleLayoutChange(count)}
                      className={cn(
                        'rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums',
                        imagesPerPage === count
                          ? 'bg-white text-zinc-950 shadow-xs'
                          : 'text-zinc-600 hover:text-zinc-950'
                      )}
                    >
                      {count} / page
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex w-full flex-wrap items-center justify-between gap-2 sm:w-auto sm:justify-end">
                <span className="font-mono text-[11px] uppercase text-zinc-500">
                  {isAuto ? 'AUTO · MATCHED' : `${pageSize} · ${orientation.toUpperCase()}`}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Previous sample page"
                    disabled={safePageIndex === 0}
                    onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="px-2 font-mono text-xs tabular-nums text-zinc-700">
                    Page {safePageIndex + 1} of {pages.length}
                  </span>
                  <button
                    type="button"
                    aria-label="Next sample page"
                    disabled={safePageIndex >= pages.length - 1}
                    onClick={() => setPageIndex((p) => Math.min(pages.length - 1, p + 1))}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Paper sheet viewport: zero outer margins edge-to-edge */}
            <div className="flex min-h-[420px] items-center justify-center rounded-lg border border-zinc-200 bg-zinc-100/80 p-4 sm:p-6">
              {isAuto ? (
                <div
                  aria-label={`Sample Auto PDF page showing ${activePage.plates.length} post images matched to image dimensions`}
                  className={cn(
                    'w-full overflow-hidden border border-zinc-300 bg-white shadow-sm flex flex-col transition-all duration-150',
                    singleAutoPlate
                      ? cn(
                          singleAutoPlate.width >= singleAutoPlate.height
                            ? 'max-w-[520px]'
                            : 'max-w-[340px]',
                          singleAutoPlate.aspectClass
                        )
                      : 'max-w-[500px]'
                  )}
                >
                  {singleAutoPlate ? (
                    <div className="h-full w-full">
                      <PlateIllustration
                        index={Number.parseInt(singleAutoPlate.id, 10) - 1}
                        edgeToEdge
                      />
                    </div>
                  ) : (
                    <div className={cn('grid gap-2 bg-white', autoGridCols)}>
                      {activePage.plates.map((plate) => {
                        const idx = Number.parseInt(plate.id, 10) - 1;
                        return (
                          <div key={plate.id} className={cn('w-full', plate.aspectClass)}>
                            <PlateIllustration index={idx} edgeToEdge />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <div
                  aria-label={`Sample ${pageSize} ${orientation} zero-margin PDF page showing ${activePage.plates.length} post images`}
                  className={cn(
                    'w-full overflow-hidden border border-zinc-300 bg-white p-0 shadow-sm flex flex-col transition-all duration-150',
                    orientation === 'portrait'
                      ? pageSize === 'A4'
                        ? 'max-w-[360px] aspect-[210/297]'
                        : 'max-w-[375px] aspect-[85/110]'
                      : pageSize === 'A4'
                        ? 'max-w-[520px] aspect-[297/210]'
                        : 'max-w-[510px] aspect-[110/85]'
                  )}
                >
                  <div
                    className={cn(
                      'grid flex-1 gap-2 min-h-0',
                      imagesPerPage === 1 && 'grid-cols-1',
                      imagesPerPage === 2 &&
                        (orientation === 'landscape' ? 'grid-cols-2' : 'grid-cols-1 grid-rows-2'),
                      imagesPerPage === 4 && 'grid-cols-2 grid-rows-2'
                    )}
                  >
                    {activePage.plates.map((plate) => {
                      const idx = Number.parseInt(plate.id, 10) - 1;
                      return (
                        <div
                          key={plate.id}
                          className="flex items-center justify-center min-h-0 overflow-hidden"
                        >
                          <div
                            className={cn(
                              'max-h-full max-w-full flex items-center justify-center',
                              plate.aspectClass,
                              plate.width >= plate.height ? 'w-full' : 'h-full'
                            )}
                          >
                            <PlateIllustration index={idx} edgeToEdge />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
