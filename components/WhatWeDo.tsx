import Link from "next/link";
import SectionHead from "./SectionHead";
import Reveal from "./Reveal";

const services = [
  { title: "Voice agents & receptionists", detail: "Answer incoming calls, follow up on requested quotes and book around the hours and capacity you set.", link: { href: "/voice-agents", label: "Hear a sample call" } },
  { title: "Websites & creative", detail: "Turn visits into quote requests or sales with service websites and online storefronts. We also produce on-camera edits, product footage and social carousels for your launch." },
  { title: "Email & appointment follow-up", detail: "Connect a shop inbox to answer routine questions, handle booking requests and send confirmations and reminders." },
  { title: "CRM, scheduling & analytics", detail: "See call history, quotes, appointments and job progress in one workspace. Track how inquiries move through to completed work." },
  { title: "Payments & integrations", detail: "Connect the tools you already use. Build online checkout, link an approved estimate to an invoice and bring payment status back to the job." },
  { title: "Custom AI & training", detail: "We build and maintain workflows for your team. Our practical AI workshops give individuals a place to learn and practice.", link: { href: "https://learn.wiemansystems.com", label: "Explore the courses" } },
];

export default function WhatWeDo() {
  return <section id="services" style={{ borderTop: "1px solid var(--fg)", scrollMarginTop: 74 }}>
    <div className="ws-wrap" style={{ padding: "clamp(64px,9vw,112px) var(--gutter)" }}>
      <SectionHead index="01" label="What we do" title="From the first inquiry to the finished job." />
      <div className="services-overview">{services.map((service, i) =>
        <Reveal key={service.title} className="service-entry" delay={(i % 3) * 0.06}>
          <h3>{service.title}</h3><p>{service.detail}</p>
          {service.link && <Link href={service.link.href}>{service.link.label}</Link>}
        </Reveal>
      )}</div>
    </div>
  </section>;
}
