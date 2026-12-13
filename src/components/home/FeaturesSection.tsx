const FEATURE_ITEMS = [
  {
    span: 'md:col-span-4',
    index: '01',
    title: 'Multiple images in one PDF',
    description:
      'Multi-image posts and visual threads are collected in original sequence and consolidated into one cohesive document rather than separate files.',
    detail: 'Supports up to 20 ordered images per post',
  },
  {
    span: 'md:col-span-2',
    index: '02',
    title: 'Preserve image quality',
    description:
      'JPEG, PNG, and WebP assets are validated, oriented cleanly, and scaled proportionally inside each slot without stretching or distortion.',
    detail: 'WebP auto-converted cleanly for PDF compatibility',
  },
  {
    span: 'md:col-span-2',
    index: '03',
    title: 'Edge-to-edge formatting',
    description:
      'Auto mode sizes every PDF page directly to match its image with zero margins, while A4 and Letter sheets fill edge-to-edge cleanly without cropping.',
    detail: 'Auto · A4 & Letter · Zero outer borders',
  },
  {
    span: 'md:col-span-4',
    index: '04',
    title: 'Fast processing',
    description:
      'Bounded concurrent media retrieval and server-side layout generation produce verified multi-page PDFs within seconds.',
    detail: 'Live PDF.js inspection before download',
  },
  {
    span: 'md:col-span-3',
    index: '05',
    title: 'No registration',
    description:
      'Zero accounts, zero passwords, and zero permanent content storage. Ephemeral conversion jobs expire automatically after export.',
    detail: 'Session-scoped cleanup on reset',
  },
  {
    span: 'md:col-span-3',
    index: '06',
    title: 'Free forever',
    description:
      'Built as an open, straightforward document utility with no paywalls, watermarks, or subscription tiers.',
    detail: 'Unlimited public-post conversions within fair rate limits',
  },
];

export function FeaturesSection() {
  return (
    <section id="features" className="border-b border-zinc-200 bg-zinc-50/70">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <div className="max-w-2xl space-y-2 pb-10">
          <p className="font-mono text-xs uppercase tracking-widest text-zinc-500">Features</p>
          <h2 className="text-2xl sm:text-3xl font-bold text-zinc-950">
            Purpose-built for readable, verifiable post archives.
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-6">
          {FEATURE_ITEMS.map((item) => (
            <div
              key={item.index}
              className={`rounded-xl border border-zinc-200 bg-white p-6 flex flex-col justify-between gap-6 ${item.span}`}
            >
              <div>
                <p className="font-mono text-xs tabular-nums text-zinc-400">{item.index}</p>
                <h3 className="mt-3 text-lg font-semibold text-zinc-950">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-600">{item.description}</p>
              </div>
              <p className="border-t border-zinc-100 pt-3 font-mono text-xs text-zinc-500">
                {item.detail}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
