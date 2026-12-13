import { Accordion, type AccordionItemData } from '../ui/accordion.tsx';

const FAQ_ITEMS: AccordionItemData[] = [
  {
    id: 'public-only',
    question: 'Which LinkedIn posts can Post2PDF convert?',
    answer:
      'Post2PDF processes individual LinkedIn post, update, article, and lnkd.in/p/... share URLs that are publicly accessible without signing in. Private posts, connection-only updates, closed group discussions, and login-gated content cannot be retrieved.',
  },
  {
    id: 'login-wall',
    question: 'Why did LinkedIn prevent access to my post URL?',
    answer:
      'LinkedIn periodically restricts unauthenticated public requests or displays an authwall depending on post visibility settings and regional rate policies. Post2PDF never asks for your LinkedIn password and never attempts to bypass authentication or CAPTCHAs.',
  },
  {
    id: 'images',
    question: 'Are multiple images and WebP attachments preserved?',
    answer:
      'Yes. When accessible, Post2PDF downloads every post image in original order (up to 20 per post), converts WebP assets into PDF-compatible PNG or JPEG files, preserves exact aspect ratios, and includes them inside the final PDF.',
  },
  {
    id: 'layouts',
    question: 'What is included in the exported PDF and which layouts are supported?',
    answer:
      'Post text and author details are displayed on screen in the preview step for reference, while the generated PDF contains only the post images in original order with zero text, URLs, headers, or labels. Auto page size (default) matches every page to its image dimensions with zero white margins, or you can switch to edge-to-edge A4 or Letter sheets with 1, 2, or 4 images per page.',
  },
  {
    id: 'privacy',
    question: 'Does Post2PDF store my posts or generated PDFs?',
    answer:
      'No permanent database is used. Extracted images and generated PDFs live only in isolated, token-protected temporary storage and are automatically deleted after expiration or immediately when you click Generate Another PDF.',
  },
];

export function FaqSection() {
  return (
    <section id="faq" className="bg-white">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          <div className="lg:col-span-4 space-y-2">
            <p className="font-mono text-xs uppercase tracking-widest text-zinc-500">FAQ</p>
            <h2 className="text-2xl sm:text-3xl font-bold text-zinc-950">
              Common questions and platform boundaries.
            </h2>
            <p className="text-sm leading-relaxed text-zinc-600 pt-1">
              Clear answers about public accessibility, image handling, and ephemeral privacy.
            </p>
          </div>
          <div className="lg:col-span-8">
            <Accordion items={FAQ_ITEMS} />
          </div>
        </div>
      </div>
    </section>
  );
}
