"use client";

import { useState } from "react";
import Header from "@/components/Header";
import Hero from "@/components/Hero";
import OsBand from "@/components/OsBand";
import WhatWeDo from "@/components/WhatWeDo";
import IntegrationsStrip from "@/components/IntegrationsStrip";
import HowWeWork from "@/components/HowWeWork";
import StopDoing from "@/components/StopDoing";
import FAQ from "@/components/FAQ";
import ClosingBlock from "@/components/ClosingBlock";
import BookModal from "@/components/BookModal";
import CustomCursor from "@/components/CustomCursor";

export default function Home() {
  const [modalOpen, setModalOpen] = useState(false);
  const onBook = () => setModalOpen(true);

  return (
    <>
      <CustomCursor hidden={modalOpen} />
      <Header onBook={onBook} />
      <main>
        <Hero onBook={onBook} />
        <OsBand />
        <HowWeWork />
        <StopDoing />
        <FAQ />
        <WhatWeDo />
        <IntegrationsStrip />
        <ClosingBlock
          onBook={onBook}
          eyebrow="Wieman OS"
          title="See how Wieman OS fits your workday."
          cta={{ label: "Explore Wieman OS", href: "/wieman-os" }}
        />
      </main>
      <BookModal open={modalOpen} onClose={() => setModalOpen(false)} />
    </>
  );
}
