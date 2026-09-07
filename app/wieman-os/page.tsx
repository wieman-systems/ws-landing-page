"use client";

import { useState } from "react";
import Header from "@/components/Header";
import ClosingBlock from "@/components/ClosingBlock";
import BookModal from "@/components/BookModal";
import CustomCursor from "@/components/CustomCursor";
import OsHero from "@/components/wieman-os/OsHero";
import OsShift from "@/components/wieman-os/OsShift";
import OsTour from "@/components/wieman-os/OsTour";
import OsIntelligence from "@/components/wieman-os/OsIntelligence";
import OsCustomize from "@/components/wieman-os/OsCustomize";
import OsTrial from "@/components/wieman-os/OsTrial";
import OsPricing from "@/components/wieman-os/OsPricing";
import OsFaq from "@/components/wieman-os/OsFaq";
import { TRIAL_URL } from "@/lib/product";

export default function WiemanOs() {
  const [modalOpen, setModalOpen] = useState(false);
  const onBook = () => setModalOpen(true);

  return (
    <>
      <CustomCursor hidden={modalOpen} />
      <Header
        onBook={onBook}
        cta={{ label: "Get Wieman OS", shortLabel: "Get OS", href: "/wieman-os/buy?tier=self-serve" }}
      />
      <main>
        <OsHero trialUrl={TRIAL_URL} />
        <OsShift />
        <OsTour />
        <OsIntelligence />
        <OsCustomize />
        <OsTrial trialUrl={TRIAL_URL} />
        <OsPricing trialUrl={TRIAL_URL} />
        <OsFaq />
        <ClosingBlock
          onBook={onBook}
          eyebrow="Wieman OS"
          title="Bring your business into view."
          cta={{ label: "Choose your setup", href: "/wieman-os#pricing" }}
        />
      </main>
      <BookModal open={modalOpen} onClose={() => setModalOpen(false)} />
    </>
  );
}
