import { ArrowLeft, CheckCircle2, Download, Loader2, RefreshCw, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { PdfJsViewer } from '../components/pdf/PdfJsViewer.tsx';
import { Button } from '../components/ui/button.tsx';
import { StatusNotice } from '../components/ui/status-notice.tsx';
import { useConversion } from '../context/ConversionContext.tsx';

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function DownloadPage() {
  const {
    extractionResult,
    pdfResult,
    pdfSettings,
    navigate,
    cleanupAndReset,
  } = useConversion();
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);

  if (!extractionResult || !pdfResult) {
    return (
      <section className="mx-auto max-w-3xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="rounded-xl border border-zinc-200 bg-white p-8 text-center space-y-4">
          <p className="font-mono text-xs uppercase tracking-widest text-zinc-500">
            Document Unavailable
          </p>
          <h1 className="text-2xl font-bold text-zinc-950">No generated PDF in session</h1>
          <p className="text-sm leading-relaxed text-zinc-600 max-w-md mx-auto">
            Temporary PDF files expire automatically or are cleared when you reset your workspace.
            Submit a LinkedIn post URL to generate a fresh PDF.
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

  const handleDownload = async () => {
    setDownloading(true);
    setDownloadError(null);
    try {
      const response = await fetch(pdfResult.downloadUrl, {
        headers: {
          'X-Job-Token': extractionResult.jobToken,
        },
      });
      if (!response.ok) {
        throw new Error('The PDF download link has expired. Generate the PDF again from settings.');
      }

      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = pdfResult.filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
    } catch (err) {
      setDownloadError(
        err instanceof Error && err.message
          ? err.message
          : 'Unable to download the generated PDF.'
      );
    } finally {
      setDownloading(false);
    }
  };

  const handleGenerateAnother = async () => {
    setResetting(true);
    await cleanupAndReset();
    setResetting(false);
  };

  return (
    <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8 space-y-8">
      {/* Download confirmation header */}
      <div className="rounded-xl border border-zinc-200 bg-white p-6 space-y-5">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3.5">
            <CheckCircle2 className="h-6 w-6 shrink-0 text-[#16A36A] mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-mono text-xs uppercase tracking-widest text-zinc-500">
                PDF Ready for Download
              </p>
              <h1 className="text-xl sm:text-2xl font-bold text-zinc-950 break-all">
                {pdfResult.filename}
              </h1>
              <p className="font-mono text-xs tabular-nums text-zinc-600">
                {pdfResult.pageCount} {pdfResult.pageCount === 1 ? 'page' : 'pages'} ·{' '}
                {formatFileSize(pdfResult.sizeBytes)} ·{' '}
                {pdfSettings.pageSize === 'Auto' ? (
                  'Auto image size'
                ) : (
                  <>
                    {pdfSettings.pageSize} ·{' '}
                    <span className="capitalize">{pdfSettings.orientation}</span>
                  </>
                )}{' '}
                · {pdfSettings.imagesPerPage} image{pdfSettings.imagesPerPage > 1 ? 's' : ''}/page ·
                Images only
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="secondary"
              onClick={() => navigate('/preview')}
              disabled={resetting}
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              <span>Back to Settings</span>
            </Button>

            <Button onClick={() => void handleDownload()} disabled={downloading || resetting}>
              {downloading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Preparing Download</span>
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>Download PDF</span>
                </>
              )}
            </Button>

            <Button
              variant="ghost"
              onClick={() => void handleGenerateAnother()}
              disabled={resetting}
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Generate Another PDF</span>
            </Button>
          </div>
        </div>

        {downloadError ? (
          <StatusNotice
            tone="error"
            title="Download Failed"
            message={downloadError}
          />
        ) : null}
      </div>

      {/* PDF.js interactive preview */}
      <PdfJsViewer
        previewUrl={pdfResult.previewUrl}
        jobToken={extractionResult.jobToken}
      />
    </section>
  );
}
