import { HeroSection } from '@/components/landing/HeroSection';
import { DemoPreview } from '@/components/landing/DemoPreview';
import { HowItWorks } from '@/components/landing/HowItWorks';

export default function HomePage() {
  return (
    <div className="flex flex-col min-h-screen">
      <HeroSection />
      <HowItWorks />
      <DemoPreview />
    </div>
  );
}
