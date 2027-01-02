"use client";

import { setupCopy } from "@/app/activate/setupCopy";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { apiUrl } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { copy } from "./copy";

type Identity = { employee_code: string; email: string; activation_key?: string };
type Stage =
  | { step: "request" }
  | { step: "verify"; identity: Identity; resend: number; end: number }
  | { step: "activate"; ticket: string; secret: string; end: number }
  | { step: "done"; role: "hospital" | "staff" };

async function post(action: string, body: Record<string, string>) {
  const response = await fetch(apiUrl(`/auth/invitations/${action}`), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    cache: "no-store",
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error();
  return response.json();
}

const field = "mt-1 block w-full rounded-lg border border-border bg-canvas p-3 text-ink";
const primary = "block w-full rounded-lg bg-primary p-3 text-center font-semibold text-on-primary disabled:opacity-60";

export default function ActivationForm() {
  const { locale } = useI18n();
  const t = copy[locale];
  const [stage, setStage] = useState<Stage>({ step: "request" });
  const [now, setNow] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<"error" | "mismatch" | "expired" | null>(null);
  const end = "end" in stage ? stage.end : 0;

  useEffect(() => {
    if (!end) return;
    const timer = setInterval(() => {
      const time = Date.now();
      setNow(time);
      if (time >= end && !busy) {
        setStage({ step: "request" });
        setError("expired");
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [end, busy]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const value = (key: string) => String(data.get(key) ?? "").trim();
    const resend = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "resend";
    setError(null);
    setBusy(true);
    try {
      if (stage.step === "request" || (stage.step === "verify" && resend)) {
        const identity = stage.step === "verify" ? stage.identity : {
          employee_code: value("employee_code"), email: value("email"),
          ...(value("activation_key") && { activation_key: value("activation_key").toUpperCase() }),
        };
        const result = await post("request", identity);
        const time = Date.now();
        setNow(time);
        setStage({ step: "verify", identity, resend: time + result.resend_after_seconds * 1000, end: time + result.expires_in_seconds * 1000 });
      } else if (stage.step === "verify") {
        const result = await post("verify", { ...stage.identity, code: value("code") });
        if (!result.ticket || !result.secret) throw new Error();
        const time = Date.now();
        setNow(time);
        setStage({ step: "activate", ticket: result.ticket, secret: result.secret, end: time + result.expires_in_seconds * 1000 });
      } else if (stage.step === "activate") {
        if (value("pin") !== value("confirm")) return setError("mismatch");
        const result = await post("activate", { ticket: stage.ticket, new_pin: value("pin"), otp: value("otp") });
        if (!result.activated) throw new Error();
        setStage({ step: "done", role: result.role === "hospital" ? "hospital" : "staff" });
      }
    } catch {
      setError("error");
    } finally {
      setBusy(false);
    }
  }

  const seconds = Math.max(0, Math.ceil((end - now) / 1000));
  const wait = stage.step === "verify" ? Math.max(0, Math.ceil((stage.resend - now) / 1000)) : 0;
  return (
    <main className="min-h-screen bg-canvas px-4 py-10 text-ink">
      <section className="mx-auto max-w-md rounded-2xl border border-border bg-surface p-6 shadow-sm">
        <div className="flex items-center justify-between gap-2"><strong>QueueLess</strong><LanguageSwitcher /></div>
        <h1 aria-live="polite" className="my-6 text-2xl font-bold">{stage.step === "done" ? t.done : t.title}</h1>
        {stage.step === "done" ? <Link className={primary} href={`/login/${stage.role}`}>{t.login}</Link> : (
          <form method="post" key={end} onSubmit={submit} autoComplete="off" aria-busy={busy}>
            <fieldset disabled={busy} className="min-w-0 space-y-4 text-sm">
              {stage.step === "request" && <>
                <label className="block">{t.employee}<input className={field} name="employee_code" pattern=".*\S.*" required /></label>
                <label className="block">{t.email}<input className={field} type="email" name="email" required /></label>
                <label className="block">{setupCopy[locale][1]}<input className={field} name="activation_key" autoComplete="off" spellCheck={false} pattern="[a-fA-F0-9]{24}" /></label>
              </>}
              {stage.step === "verify" && <>
                <p className="break-all text-ink-muted">{stage.identity.email}</p>
                <label className="block">{t.code}<input className={field} name="code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code" required /></label>
              </>}
              {stage.step === "activate" && <>
                <p className="leading-6 text-ink-muted">{t.setup}</p>
                <code className="block select-all break-all rounded-lg bg-canvas p-3 text-base">{stage.secret}</code>
                {(["pin", "confirm"] as const).map(name => (
                  <label key={name} className="block">{t[name]}<input className={field} type="password" name={name} inputMode="numeric" pattern="[0-9]{6,8}" maxLength={8} autoComplete="new-password" required /></label>
                ))}
                <label className="block">{t.otp}<input className={field} name="otp" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code" required /></label>
              </>}
              {end > 0 && <p className="tabular-nums text-ink-muted">{t.remaining}: {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</p>}
              {error && <p role="alert" className="font-medium text-red-700 dark:text-red-300">{t[error]}</p>}
              <button className={primary} type="submit">{busy ? "…" : stage.step === "activate" ? t.title : t[stage.step]}</button>
              {stage.step === "verify" && <button className="block w-full py-2 font-semibold disabled:opacity-60" type="submit" value="resend" formNoValidate disabled={wait > 0}>{t.resend} {wait > 0 && `(${wait})`}</button>}
              {end > 0 && <button type="button" className="block w-full py-2 underline" onClick={() => { setError(null); setStage({ step: "request" }); }}>{t.restart}</button>}
            </fieldset>
          </form>
        )}
      </section>
    </main>
  );
}
