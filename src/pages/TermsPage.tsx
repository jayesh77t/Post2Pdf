import { ArrowLeft } from 'lucide-react';
import { Button } from '../components/ui/button.tsx';
import { useConversion } from '../context/ConversionContext.tsx';

export function TermsPage() {
  const { navigate } = useConversion();

  return (
    <article className="mx-auto max-w-3xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8 space-y-8">
      <div className="space-y-3 border-b border-zinc-200 pb-6">
        <Button variant="ghost" size="sm" onClick={() => navigate('/')} className="-ml-3">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Post2PDF</span>
        </Button>
        <p className="font-mono text-xs uppercase tracking-widest text-zinc-500">Legal & Terms</p>
        <h1 className="text-3xl font-bold text-zinc-950">Terms of Service</h1>
        <p className="text-sm text-zinc-500">Effective Date: November 11, 2026</p>
      </div>

      <div className="space-y-6 text-sm leading-relaxed text-zinc-700">
        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-zinc-950">1. Permitted Public Content Only</h2>
          <p>
            Post2PDF is designed strictly to format publicly accessible LinkedIn posts into personal
            reference PDFs. You agree to submit only URLs pointing to content you are authorized to
            view and archive under applicable copyright and platform rules.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-zinc-950">2. Respect for Platform Controls</h2>
          <p>
            Post2PDF respects access restrictions, rate limits, and authentication boundaries. When
            LinkedIn declines public access, requires login, or displays a verification challenge,
            processing halts cleanly and reports the restriction without attempting to bypass it.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-zinc-950">3. Service Limits & Availability</h2>
          <p>
            To keep the service reliable and free for everyone, conversions enforce per-IP rate
            limits, bounded image counts, and maximum file size thresholds. Post2PDF is provided as
            is without warranty regarding third-party platform availability or future HTML changes.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-zinc-950">4. Affiliation Disclaimer</h2>
          <p>
            Post2PDF is an independent document formatting utility and is not affiliated with,
            sponsored by, or endorsed by LinkedIn Corporation.
          </p>
        </section>
      </div>
    </article>
  );
}
