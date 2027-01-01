"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { portalFetch } from "@/lib/auth";
import { DEPARTMENT_KEYS, useI18n, VISIT_STATUS_KEYS } from "@/lib/i18n";

const copy = {
  en: ["Scan visit QR", "Choose QR image", "Camera unavailable. Choose an image instead.", "No QR code found. Try a clearer image.", "Invalid or expired code. Ask for a new one.", "Could not verify the visit. Try again.", "Confirm two patient identifiers before proceeding.", "Token"],
  vi: ["Quét QR lượt khám", "Chọn ảnh mã QR", "Không mở được camera. Hãy chọn ảnh.", "Không thấy mã QR. Thử ảnh rõ hơn.", "Mã sai hoặc hết hạn. Hãy yêu cầu mã mới.", "Không xác minh được lượt khám. Hãy thử lại.", "Đối chiếu hai thông tin định danh người bệnh trước khi tiếp tục.", "Số thứ tự"],
  hi: ["विज़िट का QR स्कैन करें", "QR की तस्वीर चुनें", "कैमरा उपलब्ध नहीं है। तस्वीर चुनें।", "QR नहीं मिला। साफ़ तस्वीर चुनें।", "कोड गलत है या समाप्त हो गया है। नया कोड माँगें।", "विज़िट सत्यापित नहीं हुई। फिर कोशिश करें।", "आगे बढ़ने से पहले मरीज़ की पहचान के दो विवरण जाँचें।", "टोकन"],
  fr: ["Scanner le QR de visite", "Choisir une image du QR", "Caméra indisponible. Choisissez une image.", "Aucun QR détecté. Essayez une image plus nette.", "Code invalide ou expiré. Demandez un nouveau code.", "Vérification impossible. Réessayez.", "Vérifiez deux identifiants du patient avant de continuer.", "Numéro"],
  es: ["Escanear QR de visita", "Elegir imagen del QR", "Cámara no disponible. Elija una imagen.", "No se detectó el QR. Pruebe una imagen más clara.", "Código inválido o caducado. Solicite otro.", "No se pudo verificar la visita. Inténtelo de nuevo.", "Confirme dos identificadores del paciente antes de continuar.", "Turno"],
  zh: ["扫描就诊二维码", "选择二维码图片", "相机不可用，请选择图片。", "未发现二维码，请选择更清晰的图片。", "二维码无效或已过期，请索取新码。", "无法验证就诊信息，请重试。", "继续前请核对患者的两项身份信息。", "排队号"],
};

type Visit = { id: number; department: string; visit_step?: string; name: string; age: number; token_number: number | null; status: string };
type Mode = "idle" | "camera" | "busy" | "unavailable" | "unreadable" | "invalid" | "failed";

type Decoder = typeof import("jsqr").default;

function decode(jsQR: Decoder, source: CanvasImageSource, width: number, height: number) {
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 1440 / Math.max(width, height));
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error();
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  const frame = context.getImageData(0, 0, canvas.width, canvas.height);
  return jsQR(frame.data, frame.width, frame.height)?.data;
}

export default function TicketScanner() {
  const { locale, t } = useI18n();
  const [scan, upload, unavailable, unreadable, invalid, failed, reminder, token] = copy[locale];
  const [mode, setMode] = useState<Mode>("idle");
  const [visit, setVisit] = useState<Visit | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const errors = { unavailable, unreadable, invalid, failed };

  const verify = useCallback(async (raw: string) => {
    setMode("busy");
    let body: string;
    try {
      const { payload, signature } = JSON.parse(raw);
      if (typeof payload !== "string" || !payload.startsWith("t1.") || typeof signature !== "string" || !signature) throw new Error();
      body = JSON.stringify({ payload, signature });
    } catch {
      return setMode("invalid");
    }
    try {
      const check = await portalFetch("/rooms/visits/qr/verify", {
        method: "POST", headers: { "Content-Type": "application/json" }, body,
      });
      if ([400, 410, 422].includes(check.status)) return setMode("invalid");
      if (!check.ok) throw new Error();
      const { valid, visit_id } = await check.json();
      if (valid !== true || !Number.isSafeInteger(visit_id) || visit_id <= 0) return setMode("invalid");
      const response = await portalFetch("/patients/" + visit_id, { cache: "no-store" });
      if (!response.ok) throw new Error();
      const { id, department, visit_step, name, age, token_number, status } = await response.json();
      if (id !== visit_id || typeof name !== "string" || !Number.isFinite(age) ||
          (token_number !== null && !Number.isInteger(token_number)) || typeof status !== "string") throw new Error();
      setVisit({ id, department, visit_step, name, age, token_number, status });
      setMode("idle");
    } catch {
      setMode("failed");
    }
  }, []);

  useEffect(() => {
    const player = video.current;
    if (mode !== "camera" || !player) return;
    let stopped = false;
    let stream: MediaStream | undefined;
    let timer: number;
    const readFrame = (jsQR: Decoder) => {
      if (stopped) return;
      try {
        if (player.readyState >= 2) {
          const raw = decode(jsQR, player, player.videoWidth, player.videoHeight);
          if (raw) return void verify(raw);
        }
        timer = window.setTimeout(() => readFrame(jsQR), 300);
      } catch {
        setMode("unavailable");
      }
    };
    async function start(player: HTMLVideoElement) {
      try {
        const { default: jsQR } = await import("jsqr");
        if (stopped) return;
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (stopped) return stream.getTracks().forEach(track => track.stop());
        player.srcObject = stream;
        await player.play();
        readFrame(jsQR);
      } catch {
        if (!stopped) setMode("unavailable");
      }
    }
    void start(player);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach(track => track.stop());
      player.srcObject = null;
    };
  }, [mode, verify]);

  async function readFile(file: File) {
    setVisit(null);
    setMode("busy");
    try {
      const { default: jsQR } = await import("jsqr");
      if (!input.current) return;
      const bitmap = await createImageBitmap(file);
      try {
        if (!input.current) return;
        const raw = decode(jsQR, bitmap, bitmap.width, bitmap.height);
        if (raw) return void verify(raw);
      } finally {
        bitmap.close();
      }
    } catch {
      // Unsupported image formats and unreadable codes share the same recovery.
    }
    setMode("unreadable");
  }

  const button = "min-h-11 rounded-xl border border-border-strong px-4 py-2 font-semibold text-ink hover:bg-surface-muted disabled:opacity-60";
  return (
    <div className="my-3 space-y-3 text-sm text-slate-900">
      <div className="flex flex-wrap gap-2">
        <button type="button" className={button} disabled={mode === "busy"} onClick={() => {
          setVisit(null);
          setMode(mode === "camera" ? "idle" : "camera");
        }}>{mode === "camera" ? t("common.cancelAction") : scan}</button>
        <button type="button" className={button} disabled={mode === "busy"} onClick={() => {
          setMode("idle");
          setVisit(null);
          input.current?.click();
        }}>{upload}</button>
        <input hidden ref={input} type="file" accept="image/*" aria-label={upload} onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void readFile(file);
        }} />
      </div>
      {mode === "camera" && <video ref={video} muted playsInline aria-label={scan} className="max-h-72 w-full rounded-xl bg-slate-950" />}
      {mode === "busy" && <p role="status">{t("common.loading")}</p>}
      {mode !== "idle" && mode !== "busy" && mode !== "camera" && <p role="alert" className="text-danger">{errors[mode]}</p>}
      {visit && <div role="status" className="space-y-2 break-words">
        <p className="font-semibold">{visit.name}</p>
        <p>ID {visit.id} · {DEPARTMENT_KEYS[visit.department] ? t(DEPARTMENT_KEYS[visit.department]) : visit.department}</p>
        <p>{t("queue.age")}: {visit.age} · {token}: {visit.token_number ?? "–"} · {t("queue.status")}: {visit.visit_step === "care_pending" ? t("journey.title") : VISIT_STATUS_KEYS[visit.status] ? t(VISIT_STATUS_KEYS[visit.status]) : visit.status}</p>
        <p className="font-medium text-warning">{reminder}</p>
        <button type="button" className={button} onClick={() => setVisit(null)}>{t("doctor.closeBanner")}</button>
      </div>}
    </div>
  );
}
