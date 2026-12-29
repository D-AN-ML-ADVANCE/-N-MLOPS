import type { Ref } from "react";
import { isForecourt, type ClinicRoom } from "@/lib/clinic2d-data";
import { categoryLabelFor, floorLabelFor, isEnLocale, roomNameAltFor, roomNameFor, servicesFor, zoneShortFor } from "@/lib/clinic2d-i18n";
import { useI18n } from "@/lib/i18n";

type Props = { room: ClinicRoom; titleRef?: Ref<HTMLHeadingElement>; accent: string };

export default function RoomIdentity({ room, titleRef, accent }: Props) {
  const { t, locale } = useI18n();
  const zone = isForecourt(room.id) ? t("clinic.forecourt") : zoneShortFor(room.zone, locale);
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-1 text-xs font-bold">
        <span className="rounded-lg border-l-4 bg-slate-100 px-2 py-1 text-slate-800" style={{ borderColor: accent }}>
          {categoryLabelFor(room.category, locale)}
        </span>
        <span className={room.open ? "text-emerald-800" : "text-red-800"}>
          {room.open ? t("clinic.openNow") : t("clinic.closed")}
        </span>
      </div>
      <h2 id="clinic-room-title" ref={titleRef} tabIndex={-1} className="mt-2 text-2xl font-extrabold leading-tight focus-visible:outline-2 focus-visible:outline-emerald-600">
        {roomNameFor(room, locale)}
      </h2>
      <p className="text-sm text-ink-muted" lang={isEnLocale(locale) ? "vi" : "en"}>{roomNameAltFor(room, locale)}</p>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-bold">
        <span className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-2 py-1 text-xs text-white">
          {t("clinic.mapCode")} <strong className="text-base tracking-wide">{room.code}</strong>
        </span>
        <span>{zone} · {floorLabelFor(locale)}</span>
      </div>
      <p className="mt-3 text-xs font-bold uppercase tracking-wide text-ink-muted">{t("clinic.detailServices")}</p>
      <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm font-medium leading-5 text-slate-800">
        {servicesFor(room.services, locale).map(service => (
          <li key={service} className="flex items-baseline gap-1.5"><span aria-hidden="true" style={{ color: accent }}>●</span>{service}</li>
        ))}
      </ul>
    </div>
  );
}
