import { ChevronLeft, ChevronRight, Loader2, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '../ui/button.tsx';
import { StatusNotice } from '../ui/status-notice.tsx';

pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

interface PdfJsViewerProps {
  previewUrl: string;
  jobToken: string;
}

export function PdfJsViewer({ previewUrl, jobToken }: PdfJsViewerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadingTaskRef = useRef<pdfjsLib.PDFDocumentLoadingTask | null>(null);
  const pdfDocRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null);
  const renderTaskRef = useRef<pdfjsLib.RenderTask | null>(null);

  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [scale, setScale] = useState(1.1);
  const [loading, setLoading] = useState(true);
  const [rendering, setRendering] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadDocument = useCallback(async () => {
    setLoading(true);
    setLoadError(null);

    try {
      if (pdfDocRef.current) {
        await pdfDocRef.current.cleanup();
        pdfDocRef.current = null;
      }
      if (loadingTaskRef.current) {
        await loadingTaskRef.current.destroy();
        loadingTaskRef.current = null;
      }

      const response = await fetch(previewUrl, {
        headers: {
          'X-Job-Token': jobToken,
        },
      });

      if (!response.ok) {
        throw new Error('The generated PDF session has expired or could not be loaded.');
      }

      const arrayBuffer = await response.arrayBuffer();
      const loadingTask = pdfjsLib.getDocument({
        data: new Uint8Array(arrayBuffer),
      });
      loadingTaskRef.current = loadingTask;
      const pdfDoc = await loadingTask.promise;
      pdfDocRef.current = pdfDoc;
      setNumPages(pdfDoc.numPages);
      setCurrentPage(1);
    } catch (err) {
      setLoadError(
        err instanceof Error && err.message
          ? err.message
          : 'Unable to render PDF preview in browser.'
      );
    } finally {
      setLoading(false);
    }
  }, [jobToken, previewUrl]);

  useEffect(() => {
    void loadDocument();
    return () => {
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
      }
      if (pdfDocRef.current) {
        void pdfDocRef.current.cleanup();
      }
      if (loadingTaskRef.current) {
        void loadingTaskRef.current.destroy();
      }
    };
  }, [loadDocument]);

  useEffect(() => {
    let cancelled = false;

    async function renderPage() {
      const pdfDoc = pdfDocRef.current;
      const canvas = canvasRef.current;
      if (!pdfDoc || !canvas || currentPage < 1 || currentPage > pdfDoc.numPages) {
        return;
      }

      setRendering(true);
      try {
        if (renderTaskRef.current) {
          renderTaskRef.current.cancel();
        }

        const page = await pdfDoc.getPage(currentPage);
        if (cancelled) return;

        const outputScale = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
        const viewport = page.getViewport({ scale });
        const context = canvas.getContext('2d');
        if (!context) return;

        canvas.width = Math.floor(viewport.width * outputScale);
        canvas.height = Math.floor(viewport.height * outputScale);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        const transform = outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : undefined;
        const renderTask = page.render({
          canvasContext: context,
          canvas,
          viewport,
          transform,
        });
        renderTaskRef.current = renderTask;
        await renderTask.promise;
      } catch (err) {
        if (
          err &&
          typeof err === 'object' &&
          'name' in err &&
          (err as { name: string }).name === 'RenderingCancelledException'
        ) {
          return;
        }
        if (!cancelled) {
          setLoadError('Failed to render this PDF page.');
        }
      } finally {
        if (!cancelled) {
          setRendering(false);
        }
      }
    }

    void renderPage();
    return () => {
      cancelled = true;
    };
  }, [currentPage, numPages, scale]);

  if (loadError) {
    return (
      <StatusNotice
        tone="error"
        title="PDF Preview Error"
        message={loadError}
        action={
          <Button variant="secondary" size="sm" onClick={() => void loadDocument()}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Retry Preview</span>
          </Button>
        }
      />
    );
  }

  return (
    <div className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
      {/* Viewer toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 bg-zinc-50 px-4 py-3">
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            aria-label="Previous PDF page"
            disabled={loading || currentPage <= 1}
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            <span>Prev</span>
          </Button>
          <span className="px-2 font-mono text-xs tabular-nums text-zinc-700">
            {loading ? 'Loading...' : `Page ${currentPage} of ${numPages}`}
          </span>
          <Button
            variant="secondary"
            size="sm"
            aria-label="Next PDF page"
            disabled={loading || currentPage >= numPages}
            onClick={() => setCurrentPage((p) => Math.min(numPages, p + 1))}
          >
            <span>Next</span>
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            variant="secondary"
            size="sm"
            aria-label="Zoom out"
            disabled={loading || scale <= 0.6}
            onClick={() => setScale((s) => Math.max(0.6, Number((s - 0.15).toFixed(2))))}
          >
            <ZoomOut className="h-4 w-4" aria-hidden="true" />
          </Button>
          <button
            type="button"
            onClick={() => setScale(1.0)}
            className="min-w-[54px] rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums text-zinc-700 hover:bg-zinc-50 cursor-pointer"
          >
            {Math.round(scale * 100)}%
          </button>
          <Button
            variant="secondary"
            size="sm"
            aria-label="Zoom in"
            disabled={loading || scale >= 2.2}
            onClick={() => setScale((s) => Math.min(2.2, Number((s + 0.15).toFixed(2))))}
          >
            <ZoomIn className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>

      {/* Canvas stage */}
      <div className="relative flex min-h-[520px] items-start justify-center overflow-auto bg-zinc-100 p-4 sm:p-8">
        {loading || rendering ? (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-zinc-100/75">
            <div className="flex items-center gap-2.5 rounded-lg border border-zinc-200 bg-white px-4 py-2.5 text-sm text-zinc-800 shadow-xs">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>{loading ? 'Loading PDF document...' : 'Rendering page...'}</span>
            </div>
          </div>
        ) : null}

        <canvas
          ref={canvasRef}
          aria-label={`PDF page ${currentPage}`}
          className="max-w-full rounded border border-zinc-300 bg-white shadow-sm"
        />
      </div>
    </div>
  );
}
