"use client";

import Link from "next/link";
import { usePortalSession } from "@/lib/auth";
import { usePortalOperations } from "@/lib/PortalGuard";
import { useI18n } from "@/lib/i18n";
import type { RoomSummary } from "@/lib/rooms";

const labels = {
  vi: ["Phòng không hỗ trợ dịch vụ đã chọn", "Chưa có ca trong khung giờ này", "Cần xác nhận có mặt", "Ca tạm ngừng nhận lượt mới", "Liên hệ người quản lý ca"],
  en: ["Selected service not offered", "No shift at this time", "Check-in required", "New visits paused", "Contact the shift manager"],
  es: ["Servicio no disponible", "Sin turno actual", "Confirma la asistencia", "Admisiones pausadas", "Contacta al responsable"],
  fr: ["Service non proposé", "Aucune vacation en cours", "Présence à confirmer", "Admissions suspendues", "Contactez le responsable"],
  hi: ["सेवा उपलब्ध नहीं", "अभी कोई शिफ़्ट नहीं", "उपस्थिति दर्ज करें", "नए प्रवेश रुके हैं", "प्रबंधक से संपर्क करें"],
  zh: ["不提供所选服务", "当前无班次", "需要签到", "暂停接诊", "联系排班负责人"],
};

export default function RoomDutyHint({ room, serviceFilter = false }: { room?: RoomSummary; serviceFilter?: boolean }) {
  const session = usePortalSession();
  const ops = usePortalOperations();
  const { t, locale } = useI18n();
  if (!room || !ops || !session) return null;
  const text = labels[locale] ?? labels.en;
  if (serviceFilter && room.supports_service === false) return <p className="mt-2 text-sm">{text[0]}</p>;
  const reason = !room.has_active_shift ? text[1] : !room.staff_checked_in ? text[2] : !room.accepts_new ? text[3] : null;
  if (!reason) return null;
  const desk = !ops.enabled && session.role === "admin" ? "/admin/rooms"
    : ops.enabled && session.role === "hospital" ? "/hospital" : null;
  const mine = ops.enabled && session.role === "staff" && ops.capabilities.includes("shift");
  if (mine && serviceFilter && room.has_active_shift) return <div className="mt-3 text-sm">
    <p>{reason}</p>
    <Link prefetch={false} className="inline-flex min-h-11 items-center font-bold text-info underline" href="/reception#duty-list">
      {locale === 'vi' ? 'Kiểm tra Ca của tôi → Nhận ca nếu được giao' : 'My shifts → Check in if assigned'} · {room.code}
    </Link>
  </div>;
  return <div className="mt-3 rounded-xl border border-border bg-canvas px-3 py-2 text-sm">
    <p className="font-semibold">{reason}</p>
    {desk || mine ? <Link prefetch={false} className="focus-ring inline-flex min-h-11 items-center font-bold text-info underline"
      href={desk ? desk + "?room=" + room.room_id + "#shift-form" : "/doctor"}>
      {t(desk ? "rooms.title" : "admin.doctorConsole")} · {room.code} →
    </Link> : <p>{text[4]}</p>}
  </div>;
}
