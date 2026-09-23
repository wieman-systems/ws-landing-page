"use client";

import { useState } from "react";
import Header from "@/components/Header";
import BookModal from "@/components/BookModal";
import OsLaunchPage from "@/components/wieman-os/OsLaunchPage";

export default function WiemanOs() {
  const [modalOpen, setModalOpen] = useState(false);
  const onBook = () => setModalOpen(true);

  return (
    <>
      <Header
        onBook={onBook}
        cta={{ label: "Find your setup", shortLabel: "Setup", href: "/wieman-os/setup#fit-check" }}
      />
      <OsLaunchPage />
      <BookModal open={modalOpen} onClose={() => setModalOpen(false)} />
    </>
  );
}
