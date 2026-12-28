const origin = "https://us.i.posthog.com";
const pages = new Map([
  ["/", "home"],
  ["/about", "about"],
  ["/voice-agents", "voice_agents"],
  ["/wieman-os", "wieman_os"],
  ["/wieman-os/setup", "os_setup"],
  ["/privacy", "privacy"],
  ["/terms", "terms"],
  ["/wieman-os/privacy", "os_privacy"],
  ["/wieman-os/terms", "os_terms"],
]);
const actions = new Set([
  "header_book", "hero_book", "closing_book", "os_overview", "os_demo",
  "os_pricing", "os_fit", "os_buy", "os_inquiry", "voice_demo", "voice_consult",
]);

// One anonymous ID per document. No storage, URL enrichment or SDK defaults.
export function createAnalytics(key, host) {
  key = key?.trim();
  if (!key || (host && host !== origin && host !== origin + "/")) return;

  let id;
  let previous;
  async function send(page, cta) {
    try {
      id ??= crypto.randomUUID();
      await fetch(origin + "/capture/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "omit",
        referrerPolicy: "no-referrer",
        redirect: "error",
        keepalive: true,
        body: JSON.stringify({
          api_key: key,
          event: cta ? "cta_clicked" : "$pageview",
          properties: {
            distinct_id: id,
            $process_person_profile: false,
            $geoip_disable: true,
            $ip: "0.0.0.0",
            page,
            ...(cta ? { cta } : {}),
          },
        }),
      });
    } catch {
      // Analytics must never interrupt navigation or surface as app errors.
    }
  }

  return {
    view(pathname) {
      const page = pages.get(pathname);
      if (page && page !== previous) void send(page);
      previous = page;
    },
    click(pathname, target) {
      const page = pages.get(pathname);
      if (!page) return;
      const cta = target?.closest?.("a[data-cta],button[data-cta]")?.getAttribute("data-cta");
      if (actions.has(cta)) void send(page, cta);
    },
  };
}
