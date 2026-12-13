import { Menu, X } from 'lucide-react';
import { useState } from 'react';
import { useConversion } from '../../context/ConversionContext.tsx';
import { Button } from '../ui/button.tsx';

export function Header() {
  const { navigate } = useConversion();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNavClick = (hash?: string) => {
    setMobileOpen(false);
    navigate('/', hash);
  };

  const handleConvertFocus = () => {
    setMobileOpen(false);
    navigate('/', '#convert-card');
    requestAnimationFrame(() => {
      const input = document.getElementById('linkedin-url-input') as HTMLInputElement | null;
      input?.focus();
    });
  };

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single clean wordmark */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            handleNavClick();
          }}
          className="text-lg font-bold tracking-tight text-zinc-950 whitespace-nowrap shrink-0"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Post2PDF
        </a>

        {/* Zone 2: Single-line navigation links */}
        <nav
          aria-label="Primary Navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-zinc-600"
        >
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              handleNavClick();
            }}
            className="hover:text-zinc-950 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Home
          </a>
          <a
            href="/#how-it-works"
            onClick={(e) => {
              e.preventDefault();
              handleNavClick('#how-it-works');
            }}
            className="hover:text-zinc-950 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            How It Works
          </a>
          <a
            href="/#features"
            onClick={(e) => {
              e.preventDefault();
              handleNavClick('#features');
            }}
            className="hover:text-zinc-950 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Features
          </a>
          <a
            href="/#faq"
            onClick={(e) => {
              e.preventDefault();
              handleNavClick('#faq');
            }}
            className="hover:text-zinc-950 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            FAQ
          </a>
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center gap-2 shrink-0">
          <Button
            size="sm"
            onClick={handleConvertFocus}
            className="hidden sm:inline-flex"
          >
            Convert Post
          </Button>
          <button
            type="button"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex md:hidden h-11 w-11 items-center justify-center rounded-lg border border-zinc-200 text-zinc-700 hover:bg-zinc-50 cursor-pointer"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen ? (
        <nav
          aria-label="Mobile Navigation"
          className="border-t border-zinc-200 bg-white px-4 py-4 md:hidden"
        >
          <div className="flex flex-col gap-1">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                handleNavClick();
              }}
              className="rounded-lg px-3 py-2.5 text-sm font-medium text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950"
            >
              Home
            </a>
            <a
              href="/#how-it-works"
              onClick={(e) => {
                e.preventDefault();
                handleNavClick('#how-it-works');
              }}
              className="rounded-lg px-3 py-2.5 text-sm font-medium text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950"
            >
              How It Works
            </a>
            <a
              href="/#features"
              onClick={(e) => {
                e.preventDefault();
                handleNavClick('#features');
              }}
              className="rounded-lg px-3 py-2.5 text-sm font-medium text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950"
            >
              Features
            </a>
            <a
              href="/#faq"
              onClick={(e) => {
                e.preventDefault();
                handleNavClick('#faq');
              }}
              className="rounded-lg px-3 py-2.5 text-sm font-medium text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950"
            >
              FAQ
            </a>
            <div className="pt-2">
              <Button className="w-full" onClick={handleConvertFocus}>
                Convert Post
              </Button>
            </div>
          </div>
        </nav>
      ) : null}
    </header>
  );
}
