"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useInquiry } from "./useInquiry";
import Plus from "./Plus";

interface BookModalProps {
  open: boolean;
  onClose: () => void;
}

interface FormState {
  name: string;
  email: string;
  company: string;
  need: string;
}

function Field({
  field,
  label,
  type = "text",
  textarea,
  value,
  onChange,
  placeholder,
}: {
  field: keyof FormState;
  label: string;
  type?: string;
  textarea?: boolean;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  const id = useId();
  const required = field === "name" || field === "email";
  return (
    <div className="field" style={{ marginBottom: 22 }}>
      <label htmlFor={id} style={{ fontFamily: "var(--font-mono), monospace" }}>{label}</label>
      {textarea ? (
        <textarea
          id={id} name={field} maxLength={5000}
          rows={3}
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          style={{ fontFamily: "var(--font-display), sans-serif" }}
        />
      ) : (
        <input
          id={id} name={field} required={required} maxLength={field === "email" ? 254 : 120}
          autoComplete={field === "company" ? "organization" : field}
          type={type}
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          style={{ fontFamily: "var(--font-display), sans-serif" }}
        />
      )}
    </div>
  );
}

export default function BookModal({ open, onClose }: BookModalProps) {
  const [form, setForm] = useState<FormState>({
    name: "",
    email: "",
    company: "",
    need: "",
  });
  const [sent, setSent] = useState(false);
  const [btnH, setBtnH] = useState(false);
  const { submitting, error, notice, edited, deliver } = useInquiry("/api/contact");
  const [hp, setHp] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const upd = (k: keyof FormState) => (v: string) => {
    edited();
    setForm((f) => ({ ...f, [k]: v }));
  };
  const dismiss = () => { setSent(false); onClose(); };

  useEffect(() => {
    const element = dialog.current;
    if (!open || !element) return;
    const trigger = document.activeElement;
    element.showModal();
    element.querySelector<HTMLElement>('input[name="name"]')?.focus();
    return () => {
      element.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
    };
  }, [open]);

  useEffect(() => {
    if (open && sent) dialog.current?.querySelector<HTMLButtonElement>('button[aria-label="Close"]')?.focus();
  }, [open, sent]);

  if (!open) return null;

  const valid =
    form.name.trim() && /\S+@\S+\.\S+/.test(form.email);

  const submit = async () => {
    if (!valid || submitting) return;
    const received = await deliver({ ...form, company_website: hp });
    setHp("");
    if (received) {
      setForm({ name: "", email: "", company: "", need: "" });
      setSent(true);
    }
  };

  return (
    <dialog
      ref={dialog}
      aria-label="Book a call"
      onKeyDown={event => {
        if (event.key !== "Tab") return;
        const fields = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
          'button:enabled, input:not([tabindex="-1"]), textarea, a[href]'
        ));
        const first = fields[0], last = fields[fields.length-1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }}
      onCancel={(event) => { event.preventDefault(); dismiss(); }}
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) dismiss();
      }}
    >
      <div className="modal-panel">
        <button
          onClick={dismiss}
          aria-label="Close"
          style={{
            position: "absolute",
            top: 14,
            right: 14,
            width: 30,
            height: 30,
            background: "transparent",
            border: "none",
            fontFamily: "var(--font-mono), monospace",
            fontSize: 18,
            color: "var(--fg)",
            lineHeight: 1,
          }}
        >
          ✕
        </button>

        {sent ? (
          <div role="status" style={{ padding: "56px 40px", textAlign: "center" }}>
            <Plus
              size={22}
              opacity={0.6}
              style={{ margin: "0 auto 24px" }}
            />
            <div
              className="eyebrow"
              style={{
                fontFamily: "var(--font-mono), monospace",
                justifyContent: "center",
                marginBottom: 16,
              }}
            >
              Request received
            </div>
            <div
              style={{
                fontFamily: "var(--font-display), sans-serif",
                fontWeight: 700,
                fontSize: 30,
                letterSpacing: "-0.03em",
                marginBottom: 12,
              }}
            >
              We&rsquo;ll be in touch.
            </div>
            <div
              style={{
                fontFamily: "var(--font-display), sans-serif",
                color: "var(--text-muted)",
                marginBottom: 32,
                fontSize: 15,
              }}
            >
              Response time: within 24 hours.
            </div>
            <button
              onClick={dismiss}
              onMouseEnter={() => setBtnH(true)}
              onMouseLeave={() => setBtnH(false)}
              style={{
                fontFamily: "var(--font-display), sans-serif",
                fontWeight: 600,
                fontSize: 12,
                letterSpacing: "0.1em",
                textTransform: "uppercase",
                padding: "11px 22px",
                background: "transparent",
                color: "var(--fg)",
                border: "1px solid var(--fg)",
                boxShadow: btnH ? "4px 4px 0 var(--fg)" : "none",
                transition: "box-shadow 80ms linear",
              }}
            >
              Close
            </button>
          </div>
        ) : (
          <form onSubmit={(event) => { event.preventDefault(); void submit(); }} style={{ padding: "clamp(28px, 5vw, 40px)" }}>
            <div
              className="eyebrow"
              style={{
                fontFamily: "var(--font-mono), monospace",
                marginBottom: 14,
              }}
            >
              <Plus size={11} opacity={0.5} /> Book a call
            </div>
            <h3
              style={{
                fontFamily: "var(--font-display), sans-serif",
                fontWeight: 700,
                fontSize: 26,
                letterSpacing: "-0.03em",
                marginBottom: 8,
              }}
            >
              Let&rsquo;s scope your system.
            </h3>
            <p
              style={{
                fontFamily: "var(--font-display), sans-serif",
                fontSize: 14,
                color: "var(--text-muted)",
                marginBottom: 30,
                lineHeight: 1.55,
              }}
            >
              Tell us what eats your team&rsquo;s time. We&rsquo;ll reply
              within 24 hours to set up a call.
            </p>
            <Field
              label="Name"
              field="name"
              value={form.name}
              onChange={upd("name")}
              placeholder="Your name"
            />
            <Field
              label="Work email"
              type="email"
              field="email"
              value={form.email}
              onChange={upd("email")}
              placeholder="you@company.com"
            />
            <Field
              label="Company"
              field="company"
              value={form.company}
              onChange={upd("company")}
              placeholder="Company name"
            />
            <Field
              label="What should run itself?"
              textarea
              field="need"
              value={form.need}
              onChange={upd("need")}
              placeholder="Describe the manual work…"
            />
            {/* Honeypot: hidden from people, catches bots that fill every field */}
            <input
              type="text"
              name="company_website"
              tabIndex={-1}
              autoComplete="off"
              aria-hidden
              value={hp}
              onChange={(e) => setHp(e.target.value)}
              style={{
                position: "absolute",
                left: "-9999px",
                width: 1,
                height: 1,
                opacity: 0,
              }}
            />
            <div style={{ marginTop: 28 }}>
              <button
                disabled={!valid || submitting}
                type="submit"
                style={{
                  width: "100%",
                  fontFamily: "var(--font-display), sans-serif",
                  fontWeight: 600,
                  fontSize: 13,
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  padding: "15px 24px",
                  background: valid && !submitting ? "var(--fg)" : "var(--border-mid)",
                  color: valid && !submitting ? "var(--bg)" : "var(--text-muted)",
                  border: "1px solid",
                  borderColor: valid && !submitting ? "var(--fg)" : "var(--border-mid)",
                  cursor: valid && !submitting ? "pointer" : "default",
                  transition: "background 80ms linear, color 80ms linear",
                }}
              >
                {submitting ? "Sending…" : "Request a call"}
              </button>
              {notice && <p role="status">{notice}</p>}
              {error && (
                <p role="alert"
                  style={{
                    marginTop: 14,
                    fontFamily: "var(--font-mono), monospace",
                    fontSize: 12,
                    lineHeight: 1.5,
                    color: "var(--danger)",
                  }}
                >
                  {error} <a href="mailto:caleb@wiemansystems.com">Email us directly</a>.
                </p>
              )}
            </div>
          </form>
        )}
      </div>
    </dialog>
  );
}
