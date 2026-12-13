import { ArrowLeft } from 'lucide-react';
import { Button } from '../components/ui/button.tsx';
import { useConversion } from '../context/ConversionContext.tsx';

export function PrivacyPage() {
  const { navigate } = useConversion();

  return (
    <article className="mx-auto max-w-3xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8 space-y-8">
      <div className="space-y-3 border-b border-zinc-200 pb-6">
        <Button variant="ghost" size="sm" onClick={() => navigate('/')} className="-ml-3">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Post2PDF</span>
        </Button>
        <p className="font-mono text-xs uppercase tracking-widest text-zinc-500">Legal & Privacy</p>
        <h1 className="text-3xl font-bold text-zinc-950">Privacy Policy</h1>
        <p className="text-sm text-zinc-500">Effective Date: November 11, 2026</p>
      </div>

      <div className="space-y-6 text-sm leading-relaxed text-zinc-700">
        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-zinc-950">1. No User Accounts or Credentials</h2>
          <p>
            Post2PDF operates without user registration, login profiles, or payments. We never
            collect LinkedIn usernames, LinkedIn passwords, cookies, or session tokens.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-zinc-950">2. Ephemeral Content Processing</h2>
          <p>
            When you submit a publicly accessible LinkedIn post URL, Post2PDF temporarily retrieves
            the permitted public post text, author metadata, and associated images solely to render
            your PDF document. Temporary assets are bound to a random session token and are never
            indexed or stored in a permanent user-content database.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-zinc-950">3. Automatic Expiration & Cleanup</h2>
          <p>
            Temporary extraction files, normalized images, and generated PDFs automatically expire
            and are deleted after the temporary retention window (30 minutes by default), or
            immediately when you select Generate Another PDF or submit a new URL.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-zinc-950">4. Network & File Security</h2>
          <p>
            Server-side URL validation, SSRF domain allowlists, and rate limiting protect service
            integrity. Request payloads are processed in memory and isolated ephemeral directories
            without logging post body content.
          </p>
        </section>
      </div>
    </article>
  );
}
