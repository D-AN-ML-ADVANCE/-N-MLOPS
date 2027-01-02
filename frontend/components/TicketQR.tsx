"use client";

import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { patientFetch } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";

const copy = {
  en: ["Show visit QR code", "Show only to clinic staff. Time left:", "Code expired. Request a new code.", "Could not load your code. Try again."],
  vi: ["Hiện mã QR lượt khám", "Chỉ đưa cho nhân viên y tế xem. Còn lại:", "Mã đã hết hạn. Hãy lấy mã mới.", "Không tải được mã. Vui lòng thử lại."],
  hi: ["विज़िट का QR कोड दिखाएँ", "केवल क्लिनिक के कर्मचारियों को दिखाएँ। शेष समय:", "कोड की अवधि समाप्त हो गई। नया कोड लें।", "कोड लोड नहीं हुआ। फिर कोशिश करें।"],
  fr: ["Afficher le QR code de visite", "À montrer uniquement au personnel. Temps restant :", "Code expiré. Demandez un nouveau code.", "Impossible de charger le code. Réessayez."],
  es: ["Mostrar QR de la visita", "Muéstrelo solo al personal de la clínica. Tiempo restante:", "El código caducó. Solicite otro.", "No se pudo cargar el código. Inténtelo de nuevo."],
  zh: ["显示就诊二维码", "仅向诊所工作人员出示。剩余时间：", "二维码已过期，请重新获取。", "无法加载二维码，请重试。"],
};

export default function TicketQR({ id }: { id: number }) {
  return <VisitCode key={id} id={id} />;
}

function VisitCode({ id }: { id: number }) {
  const { locale, t } = useI18n();
  const [show, hint, expired, failed] = copy[locale];
  const [ticket, setTicket] = useState<{ value: string; until: number } | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [state, setState] = useState<"idle" | "loading" | "expired" | "failed">("idle");

  useEffect(() => {
    if (!ticket) return;
    function tick() {
      const left = Math.ceil((ticket!.until - Date.now()) / 1000);
      if (left <= 0) {
        setTicket(null);
        setState("expired");
      } else setSeconds(left);
    }
    const timer = window.setInterval(tick, 500);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [ticket]);

  async function requestCode() {
    setState("loading");
    const start = Date.now();
    try {
      const response = await patientFetch(`/rooms/visits/${id}/ticket`, { cache: "no-store" });
      if (!response.ok) throw new Error();
      const { payload, signature, expires_in } = await response.json();
      if (typeof payload !== "string" || !payload || typeof signature !== "string" || !signature || !Number.isFinite(expires_in)) throw new Error();
      const value = JSON.stringify({ payload, signature });
      if (new TextEncoder().encode(value).length > 2900) throw new Error();
      const until = start + expires_in * 1000;
      const left = Math.ceil((until - Date.now()) / 1000);
      if (left <= 0) return setState("expired");
      setSeconds(left);
      setTicket({ value, until });
      setState("idle");
    } catch {
      setState("failed");
    }
  }

  return (
    <div className="my-3 flex flex-col items-center gap-2 text-center text-sm">
      {ticket && <>
        <QRCodeSVG value={ticket.value} title={show} size={240} marginSize={4} className="h-auto max-w-full" />
        <p>{hint} <span className="tabular-nums">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</span></p>
      </>}
      {state === "expired" && <p role="status">{expired}</p>}
      {state === "failed" && <p role="alert">{failed}</p>}
      <button type="button" className="min-h-11 rounded-xl bg-teal-800 px-4 py-2 font-semibold text-white hover:bg-teal-900 disabled:opacity-60" disabled={state === "loading"} onClick={ticket ? () => setTicket(null) : requestCode}>
        {ticket ? t("doctor.closeBanner") : state === "loading" ? t("common.loading") : show}
      </button>
    </div>
  );
}
