"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { createAnalytics } from "@/lib/posthog.mjs";

const analytics = createAnalytics(
  process.env.NEXT_PUBLIC_POSTHOG_KEY,
  process.env.NEXT_PUBLIC_POSTHOG_HOST,
);

export default function Analytics() {
  const pathname = usePathname();
  useEffect(() => {
    if (!analytics) return;
    analytics.view(pathname);
    const click = (event: MouseEvent) => analytics.click(window.location.pathname, event.target);
    document.addEventListener("click", click, true);
    return () => document.removeEventListener("click", click, true);
  }, [pathname]);
  return null;
}
