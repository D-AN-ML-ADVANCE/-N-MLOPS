"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n";

export type WaitSnapshot = {
  eta_at?: string | null;
  server_now?: string | null;
  room_code?: string | null;
  estimated_wait_minutes?: number | null;
  receivedAt: number;
};

const waitingForCall = {
  vi: "Chưa được gọi. Vui lòng chờ thông báo.",
  en: "Not called yet. Please wait for notification.",
  es: "Aún no le han llamado. Espere el aviso.",
  fr: "Vous n’avez pas encore été appelé. Attendez la notification.",
  hi: "अभी बुलाया नहीं गया है। सूचना की प्रतीक्षा करें।",
  zh: "尚未叫号，请等待通知。",
};

function Countdown({ deadline }: { deadline: number }) {
  const { locale } = useI18n();
  const [now, setNow] = useState(() => performance.now());
  const seconds = Math.max(0, Math.ceil((deadline - now) / 1000));
  useEffect(() => {
    if (!seconds) return;
    const timer = window.setTimeout(() => setNow(performance.now()),
      Math.max(1, deadline - performance.now() - (seconds - 1) * 1000));
    return () => window.clearTimeout(timer);
  }, [deadline, seconds, now]);

  return <>
    <span role="timer" className="tabular-nums">
      {String(Math.floor(seconds / 60)).padStart(2, "0")}:{String(seconds % 60).padStart(2, "0")}
    </span>
    {!seconds && <span className="block text-base font-semibold">{waitingForCall[locale]}</span>}
  </>;
}

export default function QueueWait({ snapshot }: { snapshot: WaitSnapshot | null }) {
  const { t, locale } = useI18n();
  const room = snapshot?.room_code?.trim();
  const minutes = snapshot?.estimated_wait_minutes;
  const duration = Date.parse(snapshot?.eta_at ?? "") - Date.parse(snapshot?.server_now ?? "");
  const timed = snapshot && Number.isFinite(duration);
  const fallback = !snapshot ? t("live.noEstimate")
    : !room ? t("status.awaitingRoom")
    : minutes == null ? t("live.noEstimate")
    : minutes <= 0 ? waitingForCall[locale]
    : `${minutes} ${t("common.minutes")}`;

  return (
    <div className="min-w-0 rounded-2xl border border-success-border bg-success-surface p-3 [overflow-wrap:anywhere] sm:p-5">
      <p className="text-xs font-bold text-success">
        {t("queue.estWait")}{room && ` · ${room}`}
      </p>
      <p className={`mt-2 font-black text-success ${timed || (room && minutes && minutes > 0) ? "text-2xl sm:text-3xl" : "text-base"}`} aria-live="off">
        {timed ? <Countdown key={snapshot.receivedAt} deadline={snapshot.receivedAt + duration} /> : fallback}
      </p>
    </div>
  );
}
