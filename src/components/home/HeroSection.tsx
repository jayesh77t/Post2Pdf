import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, FileText, Image as ImageIcon, Link2, Loader2 } from 'lucide-react';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useConversion } from '../../context/ConversionContext.tsx';
import { ExtractionProgressPanel } from '../extraction/ExtractionProgressPanel.tsx';
import { Button } from '../ui/button.tsx';
import { Input } from '../ui/input.tsx';
import { StatusNotice } from '../ui/status-notice.tsx';

const urlFormSchema = z.object({
  url: z.string().trim().min(1, 'Paste a publicly accessible LinkedIn post URL to begin.'),
});

type UrlFormValues = z.infer<typeof urlFormSchema>;

export function HeroSection() {
  const { state, submittedUrl, error, submitUrl, clearError } = useConversion();
  const isBusy = state === 'validating' || state === 'extracting';

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<UrlFormValues>({
    resolver: zodResolver(urlFormSchema),
    defaultValues: { url: submittedUrl || '' },
  });

  useEffect(() => {
    if (submittedUrl) {
      setValue('url', submittedUrl);
    }
  }, [setValue, submittedUrl]);

  const onSubmit = async (values: UrlFormValues) => {
    await submitUrl(values.url);
  };

  return (
    <section className="border-b border-zinc-200 bg-white">
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-center">
          {/* Left column: Headline + Conversion card */}
          <div className="lg:col-span-7 space-y-6">
            <div className="space-y-4">
              <p className="font-mono text-xs uppercase tracking-widest text-zinc-500">
                LinkedIn Post Archiver
              </p>
              <h1
                className="font-bold tracking-tight text-zinc-950"
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.5rem)', lineHeight: 1.08 }}
              >
                Save LinkedIn Posts as PDFs.
              </h1>
              <p className="max-w-2xl text-base sm:text-lg leading-relaxed text-zinc-600">
                Convert publicly accessible LinkedIn posts into beautifully formatted PDFs. Save
                post text and multiple images together in one document.
              </p>
            </div>

            {/* Main conversion card */}
            <div
              id="convert-card"
              className="rounded-xl border border-zinc-200 bg-white p-5 sm:p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
            >
              <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-3">
                <label
                  htmlFor="linkedin-url-input"
                  className="block text-sm font-medium text-zinc-900"
                >
                  LinkedIn post URL
                </label>

                <div className="flex flex-col gap-3 sm:flex-row">
                  <div className="relative flex-1">
                    <Input
                      id="linkedin-url-input"
                      type="url"
                      inputMode="url"
                      autoComplete="off"
                      spellCheck={false}
                      disabled={isBusy}
                      placeholder="Paste URL — https://www.linkedin.com/posts/... or https://lnkd.in/p/..."
                      aria-invalid={Boolean(errors.url || error)}
                      aria-describedby="url-helper-note"
                      {...register('url', {
                        onChange: () => {
                          if (error) clearError();
                        },
                      })}
                    />
                  </div>
                  <Button
                    type="submit"
                    size="lg"
                    disabled={isBusy}
                    className="sm:px-6"
                  >
                    {isBusy ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        <span>Converting</span>
                      </>
                    ) : (
                      <>
                        <span>Convert to PDF</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </>
                    )}
                  </Button>
                </div>

                {errors.url ? (
                  <p role="alert" className="text-sm font-medium text-[#DC3545]">
                    {errors.url.message}
                  </p>
                ) : null}

                <p id="url-helper-note" className="pt-1 text-xs text-zinc-500">
                  Free to use <span aria-hidden="true">·</span> No login required{' '}
                  <span aria-hidden="true">·</span> One PDF for the complete post
                </p>
              </form>

              <ExtractionProgressPanel state={state} url={submittedUrl} />

              {error ? (
                <StatusNotice
                  tone="error"
                  title={error.title}
                  message={error.message}
                  guidance={error.guidance}
                  className="mt-5"
                />
              ) : null}
            </div>
          </div>

          {/* Right column: Monochrome schematic representation of post -> PDF conversion */}
          <div className="lg:col-span-5">
            <div
              aria-label="Schematic diagram showing a LinkedIn post transforming into a multi-page archival PDF"
              className="rounded-xl border border-zinc-200 bg-zinc-50 p-6 space-y-5"
            >
              <div className="flex items-center justify-between text-xs font-mono text-zinc-500 border-b border-zinc-200 pb-3">
                <span>CONVERSION PIPELINE</span>
                <span>1 DOCUMENT</span>
              </div>

              {/* Source post schematic */}
              <div className="rounded-lg border border-zinc-200 bg-white p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded border border-zinc-200 bg-zinc-50 font-mono text-xs font-medium text-zinc-800">
                      LI
                    </div>
                    <div>
                      <div className="h-2.5 w-28 rounded-sm bg-zinc-900" />
                      <div className="mt-1.5 h-2 w-20 rounded-sm bg-zinc-300" />
                    </div>
                  </div>
                  <Link2 className="h-4 w-4 text-zinc-400" aria-hidden="true" />
                </div>

                <div className="space-y-1.5 pt-1">
                  <div className="h-2 w-full rounded-sm bg-zinc-200" />
                  <div className="h-2 w-11/12 rounded-sm bg-zinc-200" />
                  <div className="h-2 w-3/4 rounded-sm bg-zinc-200" />
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1">
                  {[1, 2, 3].map((idx) => (
                    <div
                      key={idx}
                      className="flex aspect-[4/3] items-center justify-center rounded border border-zinc-200 bg-zinc-50 text-zinc-400"
                    >
                      <ImageIcon className="h-4 w-4" aria-hidden="true" />
                    </div>
                  ))}
                </div>
              </div>

              {/* Connector */}
              <div className="flex items-center justify-center gap-3 text-xs font-mono text-zinc-500">
                <span className="h-px flex-1 bg-zinc-200" />
                <span>03 ORDERED IMAGES</span>
                <span className="h-px flex-1 bg-zinc-200" />
              </div>

              {/* Output PDF sheet schematic */}
              <div className="rounded-lg border border-zinc-900 bg-white p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-zinc-200 pb-2.5">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-zinc-900" aria-hidden="true" />
                    <span className="font-mono text-xs font-medium text-zinc-900">
                      Post2PDF_LinkedIn_2026-11-11.pdf
                    </span>
                  </div>
                  <span className="font-mono text-[11px] tabular-nums text-zinc-500">AUTO FILL</span>
                </div>

                <div className="grid grid-cols-3 items-center gap-2.5">
                  {(['aspect-[3/4]', 'aspect-[4/3]', 'aspect-square'] as const).map((ratioClass, idx) => (
                    <div
                      key={idx}
                      className={`rounded border border-zinc-300 bg-zinc-100 flex ${ratioClass} items-center justify-center`}
                    >
                      <ImageIcon className="h-4 w-4 text-zinc-500" aria-hidden="true" />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
