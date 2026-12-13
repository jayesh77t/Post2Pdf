import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { validateLinkedInUrl } from '../lib/linkedin/url-validator.ts';
import { buildErrorDescriptor } from '../lib/utils/error-catalog.ts';
import {
  DEFAULT_PDF_SETTINGS,
  type GeneratePdfResponse,
  type PdfSettings,
} from '../types/pdf.ts';
import type {
  ApiErrorPayload,
  ConversionState,
  ExtractApiResponse,
  ExtractionErrorCode,
} from '../types/post.ts';

export type AppRoute = '/' | '/preview' | '/download' | '/privacy' | '/terms';

export interface ConversionErrorState {
  code: ExtractionErrorCode;
  title: string;
  message: string;
  guidance?: string[];
}

interface ConversionContextValue {
  route: AppRoute;
  navigate: (to: AppRoute, hash?: string) => void;
  state: ConversionState;
  submittedUrl: string;
  extractionResult: ExtractApiResponse | null;
  pdfSettings: PdfSettings;
  setPdfSettings: (settings: PdfSettings) => void;
  pdfResult: GeneratePdfResponse | null;
  error: ConversionErrorState | null;
  announcement: string;
  submitUrl: (url: string) => Promise<void>;
  generatePdf: (settingsOverride?: PdfSettings) => Promise<void>;
  cleanupAndReset: () => Promise<void>;
  clearError: () => void;
}

const ConversionContext = createContext<ConversionContextValue | null>(null);

function normalizeRoute(pathname: string): AppRoute {
  if (pathname === '/preview') return '/preview';
  if (pathname === '/download') return '/download';
  if (pathname === '/privacy') return '/privacy';
  if (pathname === '/terms') return '/terms';
  return '/';
}

/** Thrown when the server answers with something other than the JSON the API always returns. */
class UnexpectedResponseError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`Expected a JSON API response but received HTTP ${status}.`);
    this.name = 'UnexpectedResponseError';
    this.status = status;
  }
}

/**
 * Reads an API response as JSON. A host or proxy error page (HTML) or an empty body
 * becomes an UnexpectedResponseError, and the details go to the console for debugging.
 */
async function readJsonBody<T>(response: Response): Promise<T> {
  const text = await response.text();
  try {
    return JSON.parse(text) as T;
  } catch {
    console.error('[Post2PDF] The API did not answer with JSON.', {
      url: response.url,
      status: response.status,
      contentType: response.headers.get('content-type'),
      bodyPreview: text.slice(0, 200),
    });
    throw new UnexpectedResponseError(response.status);
  }
}

const GATEWAY_TIMEOUT_STATUSES = new Set([502, 503, 504, 520, 521, 522, 523, 524]);

/** Maps a failed request to the error shown in the UI. */
function describeRequestFailure(
  err: unknown,
  fallbackCode: ExtractionErrorCode,
  fallbackMessage?: string
): ConversionErrorState {
  let descriptor = buildErrorDescriptor(fallbackCode, fallbackMessage);
  if (err instanceof UnexpectedResponseError) {
    descriptor = GATEWAY_TIMEOUT_STATUSES.has(err.status)
      ? buildErrorDescriptor(
          'NETWORK_TIMEOUT',
          `The server did not answer in time (HTTP ${err.status}). Please try again in a moment.`
        )
      : buildErrorDescriptor(
          'INTERNAL_ERROR',
          `The server sent an unexpected response (HTTP ${err.status}) instead of a result. Please try again in a moment.`
        );
  }
  return {
    code: descriptor.code,
    title: descriptor.title,
    message: descriptor.message,
    guidance: descriptor.guidance,
  };
}

export function ConversionProvider({ children }: { children: React.ReactNode }) {
  const [route, setRoute] = useState<AppRoute>(() =>
    typeof window !== 'undefined' ? normalizeRoute(window.location.pathname) : '/'
  );
  const [state, setState] = useState<ConversionState>('idle');
  const [submittedUrl, setSubmittedUrl] = useState('');
  const [extractionResult, setExtractionResult] = useState<ExtractApiResponse | null>(null);
  const [pdfSettings, setPdfSettings] = useState<PdfSettings>(DEFAULT_PDF_SETTINGS);
  const [pdfResult, setPdfResult] = useState<GeneratePdfResponse | null>(null);
  const [error, setError] = useState<ConversionErrorState | null>(null);
  const [announcement, setAnnouncement] = useState('');

  const activeRequestRef = useRef(false);

  // Sync browser back/forward navigation
  useEffect(() => {
    const onPopState = () => {
      setRoute(normalizeRoute(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Ensure temporary workspace views are marked noindex and canonical URL stays accurate
  useEffect(() => {
    let canonicalLink = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonicalLink) {
      canonicalLink = document.createElement('link');
      canonicalLink.rel = 'canonical';
      document.head.appendChild(canonicalLink);
    }
    canonicalLink.href =
      route === '/privacy' || route === '/terms'
        ? `${window.location.origin}${route}`
        : `${window.location.origin}/`;

    let robotsMeta = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    const isEphemeralRoute = route === '/preview' || route === '/download';

    if (isEphemeralRoute) {
      if (!robotsMeta) {
        robotsMeta = document.createElement('meta');
        robotsMeta.name = 'robots';
        document.head.appendChild(robotsMeta);
      }
      robotsMeta.content = 'noindex, nofollow';
    } else if (robotsMeta) {
      robotsMeta.content = 'index, follow';
    }
  }, [route]);

  const navigate = useCallback((to: AppRoute, hash?: string) => {
    const targetUrl = hash ? `${to}${hash}` : to;
    if (window.location.pathname + window.location.hash !== targetUrl) {
      window.history.pushState({}, '', targetUrl);
    }
    setRoute(to);

    if (hash) {
      const id = hash.replace(/^#/, '');
      requestAnimationFrame(() => {
        const el = document.getElementById(id);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });
    } else {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  const releasePreviousJob = useCallback((prev: ExtractApiResponse | null) => {
    if (!prev) return;
    void fetch(`/api/cleanup/${encodeURIComponent(prev.jobId)}`, {
      method: 'DELETE',
      headers: {
        'X-Job-Token': prev.jobToken,
      },
    }).catch(() => undefined);
  }, []);

  const clearError = useCallback(() => {
    setError(null);
    setState((prev) => (prev === 'failed' ? 'idle' : prev));
  }, []);

  const submitUrl = useCallback(
    async (rawUrl: string) => {
      if (activeRequestRef.current) return;

      const trimmed = rawUrl.trim();
      setSubmittedUrl(trimmed);
      setError(null);
      setPdfResult(null);

      // Reset previous temporary job cleanly whenever a new URL is submitted
      if (extractionResult) {
        releasePreviousJob(extractionResult);
        setExtractionResult(null);
      }

      setState('validating');
      setAnnouncement('Validating LinkedIn post URL.');

      const validation = validateLinkedInUrl(trimmed);
      if (!validation.valid) {
        const descriptor = buildErrorDescriptor(
          validation.errorCode || 'INVALID_URL',
          validation.errorMessage
        );
        setState('failed');
        setError({
          code: descriptor.code,
          title: descriptor.title,
          message: descriptor.message,
          guidance: descriptor.guidance,
        });
        setAnnouncement(descriptor.message);
        return;
      }

      activeRequestRef.current = true;
      setState('extracting');
      setAnnouncement('Extracting publicly accessible LinkedIn post content and images.');

      try {
        const response = await fetch('/api/extract', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: trimmed }),
        });

        const body = await readJsonBody<ExtractApiResponse | ApiErrorPayload>(response);

        if (!response.ok || 'error' in body) {
          const errPayload = 'error' in body ? body.error : undefined;
          const descriptor = buildErrorDescriptor(
            errPayload?.code || 'INTERNAL_ERROR',
            errPayload?.message,
            errPayload?.guidance
          );
          setState('failed');
          setError({
            code: descriptor.code,
            title: descriptor.title,
            message: descriptor.message,
            guidance: descriptor.guidance,
          });
          setAnnouncement(descriptor.message);
          return;
        }

        setExtractionResult(body);
        setPdfSettings(DEFAULT_PDF_SETTINGS);
        setState(body.status === 'partially-extracted' ? 'partially-extracted' : 'extracted');
        setAnnouncement(
          body.status === 'partially-extracted'
            ? 'Post extracted with partial image warnings. Ready for PDF settings.'
            : 'Post content extracted successfully. Ready to review and generate PDF.'
        );
        navigate('/preview');
      } catch (err) {
        const failure = describeRequestFailure(
          err,
          'NETWORK_TIMEOUT',
          'Could not connect to the extraction service. Check your connection and try again.'
        );
        setState('failed');
        setError(failure);
        setAnnouncement(failure.message);
      } finally {
        activeRequestRef.current = false;
      }
    },
    [extractionResult, navigate, releasePreviousJob]
  );

  const generatePdf = useCallback(
    async (settingsOverride?: PdfSettings) => {
      if (activeRequestRef.current) return;
      if (!extractionResult) {
        const descriptor = buildErrorDescriptor('EXPIRED_SESSION');
        setState('failed');
        setError({
          code: descriptor.code,
          title: descriptor.title,
          message: descriptor.message,
          guidance: descriptor.guidance,
        });
        return;
      }

      const activeSettings = settingsOverride ?? pdfSettings;
      setPdfSettings(activeSettings);
      setError(null);
      activeRequestRef.current = true;
      setState('generating-pdf');
      setAnnouncement('Generating and validating PDF document.');

      try {
        const response = await fetch('/api/generate-pdf', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Job-Token': extractionResult.jobToken,
          },
          body: JSON.stringify({
            jobId: extractionResult.jobId,
            settings: activeSettings,
          }),
        });

        const body = await readJsonBody<GeneratePdfResponse | ApiErrorPayload>(response);

        if (!response.ok || 'error' in body) {
          const errPayload = 'error' in body ? body.error : undefined;
          const descriptor = buildErrorDescriptor(
            errPayload?.code || 'PDF_GENERATION_FAILED',
            errPayload?.message,
            errPayload?.guidance
          );
          setState('failed');
          setError({
            code: descriptor.code,
            title: descriptor.title,
            message: descriptor.message,
            guidance: descriptor.guidance,
          });
          setAnnouncement(descriptor.message);
          return;
        }

        setPdfResult(body);
        setState('pdf-ready');
        setAnnouncement(`PDF generated with ${body.pageCount} pages. Ready for preview and download.`);
        navigate('/download');
      } catch (err) {
        const failure = describeRequestFailure(err, 'PDF_GENERATION_FAILED');
        setState('failed');
        setError(failure);
        setAnnouncement(failure.message);
      } finally {
        activeRequestRef.current = false;
      }
    },
    [extractionResult, navigate, pdfSettings]
  );

  const cleanupAndReset = useCallback(async () => {
    if (extractionResult) {
      await fetch(`/api/cleanup/${encodeURIComponent(extractionResult.jobId)}`, {
        method: 'DELETE',
        headers: { 'X-Job-Token': extractionResult.jobToken },
      }).catch(() => undefined);
    }

    setExtractionResult(null);
    setPdfResult(null);
    setPdfSettings(DEFAULT_PDF_SETTINGS);
    setSubmittedUrl('');
    setError(null);
    setState('idle');
    setAnnouncement('Session cleared. Ready for a new LinkedIn post URL.');
    navigate('/');
  }, [extractionResult, navigate]);

  return (
    <ConversionContext.Provider
      value={{
        route,
        navigate,
        state,
        submittedUrl,
        extractionResult,
        pdfSettings,
        setPdfSettings,
        pdfResult,
        error,
        announcement,
        submitUrl,
        generatePdf,
        cleanupAndReset,
        clearError,
      }}
    >
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>
      {children}
    </ConversionContext.Provider>
  );
}

export function useConversion(): ConversionContextValue {
  const ctx = useContext(ConversionContext);
  if (!ctx) {
    throw new Error('useConversion must be used within ConversionProvider');
  }
  return ctx;
}
