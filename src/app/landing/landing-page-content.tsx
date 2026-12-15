"use client";

import React from "react";
import { LandingNavbar } from "./components/navbar";
import { HeroSection } from "./components/hero-section";
import { LogoCarousel } from "./components/logo-carousel";
import { FeaturesSection } from "./components/features-section";
import { TeamSection } from "./components/team-section";
import { PricingSection } from "./components/pricing-section";
import { CTASection } from "./components/cta-section";
import { ContactSection } from "./components/contact-section";
import { FaqSection } from "./components/faq-section";
import { LandingFooter } from "./components/footer";
import {
  LandingThemeCustomizer,
  LandingThemeCustomizerTrigger,
} from "./components/landing-theme-customizer";
import { AboutSection } from "./components/about-section";
import { LandingReveal } from "./components/landing-reveal";

export function LandingPageContent() {
  const [themeCustomizerOpen, setThemeCustomizerOpen] = React.useState(false);

  return (
    <div className="min-h-screen bg-background">
      <LandingNavbar />

      <main>
        <LandingReveal direction="up">
          <HeroSection />
        </LandingReveal>
        <LandingReveal delay={80} direction="left" className="landing-reveal-stagger">
          <AboutSection />
        </LandingReveal>
        <LandingReveal delay={120} direction="right" className="landing-reveal-stagger">
          <FeaturesSection />
        </LandingReveal>
        <LandingReveal delay={80} direction="up" className="landing-reveal-stagger">
          <PricingSection />
        </LandingReveal>
        <LandingReveal delay={80} direction="left" className="landing-reveal-stagger">
          <FaqSection />
        </LandingReveal>
        <LandingReveal delay={80} direction="right" className="landing-reveal-stagger">
          <CTASection />
        </LandingReveal>
        <LandingReveal delay={80} direction="up" className="landing-reveal-stagger">
          <ContactSection />
        </LandingReveal>
      </main>

      <LandingFooter />
    </div>
  );
}
