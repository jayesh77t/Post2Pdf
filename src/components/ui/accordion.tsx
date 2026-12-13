import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { cn } from '../../lib/utils/cn.ts';

export interface AccordionItemData {
  id: string;
  question: string;
  answer: string;
}

export function Accordion({ items }: { items: AccordionItemData[] }) {
  const [openId, setOpenId] = useState<string | null>(items[0]?.id ?? null);

  return (
    <div className="divide-y divide-zinc-200 border-y border-zinc-200">
      {items.map((item) => {
        const isOpen = openId === item.id;
        const panelId = `faq-panel-${item.id}`;
        const buttonId = `faq-trigger-${item.id}`;

        return (
          <div key={item.id}>
            <button
              id={buttonId}
              type="button"
              aria-expanded={isOpen}
              aria-controls={panelId}
              onClick={() => setOpenId(isOpen ? null : item.id)}
              className="flex w-full items-center justify-between gap-6 py-5 text-left transition-colors hover:text-zinc-950 cursor-pointer min-h-[48px]"
            >
              <span className="text-base font-medium text-zinc-900">{item.question}</span>
              <ChevronDown
                className={cn(
                  'h-4 w-4 shrink-0 text-zinc-500 transition-transform duration-150',
                  isOpen && 'rotate-180 text-zinc-900'
                )}
                aria-hidden="true"
              />
            </button>
            <div
              id={panelId}
              role="region"
              aria-labelledby={buttonId}
              hidden={!isOpen}
              className="pb-5 pr-8 text-sm leading-relaxed text-zinc-600"
            >
              {item.answer}
            </div>
          </div>
        );
      })}
    </div>
  );
}
