import { Footer } from './components/layout/Footer.tsx';
import { Header } from './components/layout/Header.tsx';
import { ConversionProvider, useConversion } from './context/ConversionContext.tsx';
import { DownloadPage } from './pages/DownloadPage.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { PreviewPage } from './pages/PreviewPage.tsx';
import { PrivacyPage } from './pages/PrivacyPage.tsx';
import { TermsPage } from './pages/TermsPage.tsx';

function ActiveRouteView() {
  const { route } = useConversion();

  switch (route) {
    case '/preview':
      return <PreviewPage />;
    case '/download':
      return <DownloadPage />;
    case '/privacy':
      return <PrivacyPage />;
    case '/terms':
      return <TermsPage />;
    default:
      return <HomePage />;
  }
}

export default function App() {
  return (
    <ConversionProvider>
      <div className="flex min-h-screen flex-col bg-[#FAFAFA] text-[#111827]">
        <Header />
        <main className="flex-1">
          <ActiveRouteView />
        </main>
        <Footer />
      </div>
    </ConversionProvider>
  );
}
