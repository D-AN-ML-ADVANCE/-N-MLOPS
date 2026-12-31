"use client";

import { HOSPITAL_TIME_ZONE } from "@/lib/format";
import { MapPin } from "lucide-react";
import { useEffect, useState } from "react";
import { useHydrated } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { REGIONS, regionName, useRegion } from "@/lib/region";

const copy = {
  en: ["Country / region", "Hospital time"], vi: ["Quốc gia / vùng", "Giờ bệnh viện"],
  hi: ["देश / क्षेत्र", "अस्पताल का समय"], fr: ["Pays / région", "Heure de l’hôpital"],
  es: ["País / región", "Hora del hospital"], zh: ["国家或地区", "医院时间"],
};

export default function RegionPicker() {
  const ready = useHydrated();
  const { locale } = useI18n();
  const { region, setRegion } = useRegion();
  const [label, hospital] = copy[locale];
  const [now, setNow] = useState<Date>();
  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const timer = setInterval(tick, 15000);
    return () => clearInterval(timer);
  }, []);
  function time(zone: string) {
    return now?.toLocaleTimeString(locale, { timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }) ?? "--:--";
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-1 text-xs text-ink-muted">
      <label className="flex max-w-full items-center gap-1.5 font-semibold">
        <MapPin size={16} aria-hidden />
        <select disabled={!ready} aria-label={label} value={region.code} onChange={event => setRegion(event.target.value)}
          className="focus-ring min-h-11 min-w-0 max-w-[14rem] rounded-lg bg-background pr-1 font-semibold text-ink">
          {REGIONS.map(({ code }) => <option key={code} value={code}>{regionName(code, locale)}</option>)}
        </select>
      </label>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
        {region.zone !== HOSPITAL_TIME_ZONE && <span>{region.code === "VN" && locale === "vi" ? "TP.HCM" : region.zone.split("/").pop()?.replaceAll("_", " ")} · {time(region.zone)}</span>}
        <span className="order-first font-semibold text-ink">{hospital} · {time(HOSPITAL_TIME_ZONE)} (ICT UTC+7)</span>
      </div>
    </div>
  );
}
