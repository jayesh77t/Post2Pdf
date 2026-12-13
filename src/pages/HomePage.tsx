import { ExamplePreviewSection } from '../components/home/ExamplePreviewSection.tsx';
import { FaqSection } from '../components/home/FaqSection.tsx';
import { FeaturesSection } from '../components/home/FeaturesSection.tsx';
import { HeroSection } from '../components/home/HeroSection.tsx';
import { HowItWorksSection } from '../components/home/HowItWorksSection.tsx';

export function HomePage() {
  return (
    <>
      <HeroSection />
      <HowItWorksSection />
      <FeaturesSection />
      <ExamplePreviewSection />
      <FaqSection />
    </>
  );
}
