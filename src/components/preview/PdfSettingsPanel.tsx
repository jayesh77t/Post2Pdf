import { zodResolver } from '@hookform/resolvers/zod';
import { FileDown, Loader2 } from 'lucide-react';
import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useConversion } from '../../context/ConversionContext.tsx';
import { cn } from '../../lib/utils/cn.ts';
import {
  pdfSettingsSchema,
  type ImagesPerPageOption,
  type PdfSettings,
} from '../../types/pdf.ts';
import { Button } from '../ui/button.tsx';
import { LoadingBar } from '../ui/loading-bar.tsx';

const IMAGES_PER_PAGE_OPTIONS: Array<{ value: ImagesPerPageOption; label: string; hint: string }> = [
  { value: 1, label: '1 image per page', hint: 'Full edge-to-edge clarity per sheet' },
  { value: 2, label: '2 images per page', hint: 'Balanced dual-frame zero-margin grid' },
  { value: 4, label: '4 images per page', hint: 'Compact 2×2 zero-margin sheet' },
];

export function PdfSettingsPanel() {
  const { extractionResult, pdfSettings, setPdfSettings, generatePdf, state } = useConversion();
  const isGenerating = state === 'generating-pdf';

  const { control, handleSubmit, watch, getValues, reset } = useForm<PdfSettings>({
    resolver: zodResolver(pdfSettingsSchema),
    defaultValues: pdfSettings,
  });

  const selectedPageSize = watch('pageSize');
  const isAutoPageSize = selectedPageSize === 'Auto';

  // Reset form values only when switching extraction jobs (avoids self-echoing reset races)
  useEffect(() => {
    reset(pdfSettings);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [extractionResult?.jobId]);

  const syncContextField = <K extends keyof PdfSettings>(key: K, value: PdfSettings[K]) => {
    setPdfSettings({
      ...getValues(),
      [key]: value,
    });
  };

  const onSubmit = async (values: PdfSettings) => {
    await generatePdf(values);
  };

  return (
    <aside
      aria-label="PDF Configuration Settings"
      className="rounded-xl border border-zinc-200 bg-white p-6 space-y-6 lg:sticky lg:top-24"
    >
      <div className="border-b border-zinc-200 pb-4">
        <p className="font-mono text-xs uppercase tracking-widest text-zinc-500">PDF Settings</p>
        <h2 className="mt-1 text-lg font-semibold text-zinc-950">Configure image layout</h2>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        {/* Page size */}
        <div className="space-y-2">
          <span className="block text-xs font-medium uppercase tracking-wider text-zinc-600">
            Page size
          </span>
          <Controller
            name="pageSize"
            control={control}
            render={({ field }) => (
              <div
                role="radiogroup"
                aria-label="Page size"
                className="grid grid-cols-3 gap-1.5 rounded-lg border border-zinc-200 bg-zinc-100 p-1"
              >
                {(['Auto', 'A4', 'Letter'] as const).map((size) => (
                  <button
                    key={size}
                    type="button"
                    role="radio"
                    aria-checked={field.value === size}
                    disabled={isGenerating}
                    onClick={() => {
                      field.onChange(size);
                      syncContextField('pageSize', size);
                    }}
                    className={cn(
                      'rounded-md py-2 text-sm font-medium transition-colors cursor-pointer min-h-[40px] whitespace-nowrap shrink-0',
                      field.value === size
                        ? 'bg-white text-zinc-950 shadow-xs'
                        : 'text-zinc-600 hover:text-zinc-950'
                    )}
                  >
                    {size}
                  </button>
                ))}
              </div>
            )}
          />
          <p className="text-xs leading-relaxed text-zinc-500">
            {isAutoPageSize
              ? 'Matches every PDF page size directly to its image with zero borders.'
              : 'Fits whole images edge-to-edge inside fixed sheets with zero margins.'}
          </p>
        </div>

        {/* Orientation */}
        <div className="space-y-2">
          <span className="block text-xs font-medium uppercase tracking-wider text-zinc-600">
            Orientation
          </span>
          <Controller
            name="orientation"
            control={control}
            render={({ field }) => (
              <div
                role="radiogroup"
                aria-label="Orientation"
                className={cn(
                  'grid grid-cols-2 gap-2 rounded-lg border border-zinc-200 bg-zinc-100 p-1',
                  isAutoPageSize && 'opacity-55'
                )}
              >
                {(['portrait', 'landscape'] as const).map((orient) => (
                  <button
                    key={orient}
                    type="button"
                    role="radio"
                    aria-checked={field.value === orient}
                    disabled={isGenerating || isAutoPageSize}
                    onClick={() => {
                      field.onChange(orient);
                      syncContextField('orientation', orient);
                    }}
                    className={cn(
                      'rounded-md py-2 text-sm font-medium capitalize transition-colors min-h-[40px] whitespace-nowrap shrink-0',
                      isAutoPageSize ? 'cursor-not-allowed' : 'cursor-pointer',
                      !isAutoPageSize && field.value === orient
                        ? 'bg-white text-zinc-950 shadow-xs'
                        : 'text-zinc-600 hover:text-zinc-950 disabled:hover:text-zinc-600'
                    )}
                  >
                    {orient}
                  </button>
                ))}
              </div>
            )}
          />
          {isAutoPageSize ? (
            <p className="text-xs text-zinc-500">
              Automatic in Auto mode — follows each image&apos;s natural proportions.
            </p>
          ) : null}
        </div>

        {/* Image layout */}
        <div className="space-y-2">
          <span className="block text-xs font-medium uppercase tracking-wider text-zinc-600">
            Image layout
          </span>
          <Controller
            name="imagesPerPage"
            control={control}
            render={({ field }) => (
              <div role="radiogroup" aria-label="Image layout" className="space-y-2">
                {IMAGES_PER_PAGE_OPTIONS.map((option) => {
                  const selected = field.value === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={isGenerating}
                      onClick={() => {
                        field.onChange(option.value);
                        syncContextField('imagesPerPage', option.value);
                      }}
                      className={cn(
                        'flex w-full items-center justify-between rounded-lg border px-3.5 py-2.5 text-left transition-colors cursor-pointer min-h-[44px]',
                        selected
                          ? 'border-zinc-900 bg-zinc-50 text-zinc-950'
                          : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300'
                      )}
                    >
                      <div>
                        <p className="text-sm font-medium">{option.label}</p>
                        <p className="text-xs text-zinc-500">{option.hint}</p>
                      </div>
                      <span
                        aria-hidden="true"
                        className={cn(
                          'h-4 w-4 rounded-full border flex items-center justify-center shrink-0',
                          selected ? 'border-zinc-900' : 'border-zinc-300'
                        )}
                      >
                        {selected ? <span className="h-2 w-2 rounded-full bg-zinc-900" /> : null}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          />
        </div>

        <p className="border-t border-zinc-100 pt-4 text-xs leading-relaxed text-zinc-500">
          Exported PDFs contain post images only in original order—edge-to-edge without post text,
          author details, URLs, or page labels.
        </p>

        <Button type="submit" size="lg" disabled={isGenerating} className="w-full">
          {isGenerating ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Generating PDF</span>
            </>
          ) : (
            <>
              <FileDown className="h-4 w-4" aria-hidden="true" />
              <span>Generate PDF</span>
            </>
          )}
        </Button>

        {isGenerating ? (
          <div className="-mt-2 space-y-2">
            <LoadingBar />
            <p className="text-xs leading-relaxed text-zinc-500">
              Assembling your PDF. Large carousels can take several seconds.
            </p>
          </div>
        ) : null}
      </form>
    </aside>
  );
}
