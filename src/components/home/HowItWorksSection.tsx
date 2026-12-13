const WORKFLOW_STEPS = [
  {
    number: '01',
    title: 'Paste a public LinkedIn post URL',
    description:
      'Copy the direct link to any publicly visible LinkedIn post, update, or article. Post2PDF validates the hostname, protocol, and post identifier immediately.',
  },
  {
    number: '02',
    title: 'Inspect extracted text and ordered media',
    description:
      'Review the author attribution, publication timestamp, complete post body, and every accessible image in original sequence before exporting.',
  },
  {
    number: '03',
    title: 'Choose Auto sizing or standard sheets',
    description:
      'Keep Auto mode to match every page cleanly to its image dimensions, or pick zero-margin A4 or Letter sheets with 1, 2, or 4 images per page.',
  },
];

export function HowItWorksSection() {
  return (
    <section id="how-it-works" className="border-b border-zinc-200 bg-white">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <div className="max-w-2xl space-y-2 pb-10">
          <p className="font-mono text-xs uppercase tracking-widest text-zinc-500">How It Works</p>
          <h2 className="text-2xl sm:text-3xl font-bold text-zinc-950">
            Three straightforward steps from link to document.
          </h2>
        </div>

        <div className="grid grid-cols-1 divide-y divide-zinc-200 border-y border-zinc-200 md:grid-cols-3 md:divide-y-0 md:divide-x">
          {WORKFLOW_STEPS.map((step) => (
            <div key={step.number} className="py-7 md:py-8 md:px-7 first:md:pl-0 last:md:pr-0">
              <p className="font-mono text-xs font-medium tabular-nums text-zinc-500">
                {step.number}.
              </p>
              <h3 className="mt-3 text-lg font-semibold text-zinc-950">{step.title}</h3>
              <p className="mt-2.5 text-sm leading-relaxed text-zinc-600">{step.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
