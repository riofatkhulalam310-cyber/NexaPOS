import { AppBackground } from "@/components/layout/app-background";
import { AboutContactSection } from "@/components/marketing/about-contact-section";
import { MarketingFooter } from "@/components/marketing/footer";
import { MarketingNavbar } from "@/components/marketing/navbar";
import { PricingSection } from "@/components/marketing/pricing-section";
import { FinalCtaSection } from "@/components/marketing/scroll/final-cta-section";
import { PinnedAnalyticsSection } from "@/components/marketing/scroll/pinned-analytics-section";
import { PinnedDashboardSection } from "@/components/marketing/scroll/pinned-dashboard-section";
import { PinnedHeroSection } from "@/components/marketing/scroll/pinned-hero-section";
import { PinnedPlatformSection } from "@/components/marketing/scroll/pinned-platform-section";
import { PinnedVerticalsSection } from "@/components/marketing/scroll/pinned-verticals-section";
import { SmoothScrollProvider } from "@/components/marketing/scroll/smooth-scroll-provider";
import { TrustSection } from "@/components/marketing/trust-section";

export default function HomePage() {
  return (
    <SmoothScrollProvider>
      <div className="relative flex min-h-dvh flex-col overflow-x-clip">
      <AppBackground />
      <MarketingNavbar />

      <main className="flex-1">
        <PinnedHeroSection />
        <PinnedPlatformSection />
        <PinnedDashboardSection />
        <PinnedVerticalsSection />
        <PinnedAnalyticsSection />
        <PricingSection />
        <TrustSection />
        <AboutContactSection />
        <FinalCtaSection />
      </main>

      <MarketingFooter />
      </div>
    </SmoothScrollProvider>
  );
}
