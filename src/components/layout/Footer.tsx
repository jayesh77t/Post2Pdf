import { useConversion } from '../../context/ConversionContext.tsx';

export function Footer() {
  const { navigate } = useConversion();

  return (
    <footer className="border-t border-zinc-200 bg-white">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-8 md:flex-row md:items-start md:justify-between">
          <div className="space-y-2 max-w-sm">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                navigate('/');
              }}
              className="text-base font-bold tracking-tight text-zinc-950"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Post2PDF
            </a>
            <p className="text-sm leading-relaxed text-zinc-600">
              Archive publicly accessible LinkedIn posts and image carousels into clean, portable
              PDF documents with zero login or permanent storage.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-10 text-sm">
            <div className="space-y-3">
              <p className="font-medium text-zinc-900">Product</p>
              <ul className="space-y-2 text-zinc-600">
                <li>
                  <a
                    href="/#how-it-works"
                    onClick={(e) => {
                      e.preventDefault();
                      navigate('/', '#how-it-works');
                    }}
                    className="hover:text-zinc-950 transition-colors"
                  >
                    How It Works
                  </a>
                </li>
                <li>
                  <a
                    href="/#features"
                    onClick={(e) => {
                      e.preventDefault();
                      navigate('/', '#features');
                    }}
                    className="hover:text-zinc-950 transition-colors"
                  >
                    Features
                  </a>
                </li>
                <li>
                  <a
                    href="/#example-preview"
                    onClick={(e) => {
                      e.preventDefault();
                      navigate('/', '#example-preview');
                    }}
                    className="hover:text-zinc-950 transition-colors"
                  >
                    Example Preview
                  </a>
                </li>
                <li>
                  <a
                    href="/#faq"
                    onClick={(e) => {
                      e.preventDefault();
                      navigate('/', '#faq');
                    }}
                    className="hover:text-zinc-950 transition-colors"
                  >
                    FAQ
                  </a>
                </li>
              </ul>
            </div>

            <div className="space-y-3">
              <p className="font-medium text-zinc-900">Legal</p>
              <ul className="space-y-2 text-zinc-600">
                <li>
                  <a
                    href="/privacy"
                    onClick={(e) => {
                      e.preventDefault();
                      navigate('/privacy');
                    }}
                    className="hover:text-zinc-950 transition-colors"
                  >
                    Privacy Policy
                  </a>
                </li>
                <li>
                  <a
                    href="/terms"
                    onClick={(e) => {
                      e.preventDefault();
                      navigate('/terms');
                    }}
                    className="hover:text-zinc-950 transition-colors"
                  >
                    Terms of Service
                  </a>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-2 border-t border-zinc-200 pt-6 text-xs text-zinc-500 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} Post2PDF. Built for archival public post preservation.</p>
          <p>Not affiliated with or endorsed by LinkedIn Corporation.</p>
        </div>
      </div>
    </footer>
  );
}
