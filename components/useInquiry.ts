"use client";
import { useRef, useState } from "react";

const uncertain = "We couldn’t confirm delivery. Your draft is still here.";
type Path = "/api/contact" | "/api/apply";

async function send(path: Path, payload: Record<string, string>, requestId: string) {
  try {
    const res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      redirect: "error",
      signal: AbortSignal.timeout(15000),
      body: JSON.stringify({ ...payload, requestId }),
    });
    if (res.redirected || !/^application\/json(?:\s*;|$)/i.test(res.headers.get("Content-Type") ?? "")) return uncertain;
    const data = await res.json();
    if (res.status === 200 && data?.ok === true) return null;
    if (data?.code === "autofill") return "Autofill added an extra field. Review the draft and send it again.";
    if (res.status === 429) return "Too many attempts. Wait a few minutes before trying again.";
  } catch { /* An ambiguous response must never erase the draft. */ }
  return uncertain;
}

export function useInquiry(path: Path) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const pending = useRef(false);
  const version = useRef(0);
  const operation = useRef<{ snapshot: string; id: string } | null>(null);

  function edited() {
    ++version.current;
    setNotice("");
    setError(null);
  }

  async function deliver(payload: Record<string, string>) {
    if (pending.current) return false;
    pending.current = true;
    const draft = version.current;
    setSubmitting(true);
    setError(null);
    setNotice("");
    try {
      const snapshot = JSON.stringify(payload);
      if (operation.current?.snapshot !== snapshot) operation.current = { snapshot, id: crypto.randomUUID() };
      const message = await send(path, payload, operation.current.id);
      if (message) {
        setError(message);
        return false;
      }
      operation.current = null;
      if (draft !== version.current) {
        setNotice("Your previous message was received. Your latest edits are still here and haven’t been sent.");
        return false;
      }
      return true;
    } catch {
      setError(uncertain);
      return false;
    } finally {
      pending.current = false;
      setSubmitting(false);
    }
  }
  return { submitting, error, notice, edited, deliver };
}
