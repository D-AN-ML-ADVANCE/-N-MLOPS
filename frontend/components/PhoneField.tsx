"use client";

import { useRef, useState, type ReactNode, type Ref } from "react";
import Link from "next/link";
import { ArrowLeft, MapPin } from "lucide-react";
import { explicitCountry } from "@/lib/phone";
import { useI18n, type Locale } from "@/lib/i18n";
import { useHydrated } from "@/lib/auth";
import { REGIONS, regionName, useRegion } from "@/lib/region";
import LanguageSwitcher from "./LanguageSwitcher";

const labels: Record<Locale, [string, string, string, string, string]> = {
  vi: ["Quốc gia và mã điện thoại", "Chưa hỗ trợ OTP và tra cứu với số {dial}. Bạn có thể đến quầy tiếp đón để được hỗ trợ.", "Xem quầy P203 trên bản đồ", "Dùng số Ấn Độ (+91)", "10 chữ số"],
  en: ["Country and calling code", "OTP and token lookup are unavailable for {dial} numbers. Visit reception for help.", "Find reception P203 on the map", "Use an Indian number (+91)", "10 digits"],
  hi: ["देश और डायलिंग कोड", "{dial} नंबर पर OTP और टोकन खोज उपलब्ध नहीं हैं। सहायता के लिए स्वागत कक्ष जाएँ।", "नक्शे पर स्वागत कक्ष P203 देखें", "भारतीय नंबर (+91) इस्तेमाल करें", "10 अंक"],
  es: ["País y prefijo", "Los números {dial} no admiten códigos ni consultas de turnos. Pide ayuda en recepción.", "Ver recepción P203 en el mapa", "Usar un número de India (+91)", "10 dígitos"],
  fr: ["Pays et indicatif", "Les numéros {dial} ne permettent pas de recevoir un code ni de consulter un ticket. Adressez-vous à l’accueil.", "Voir l’accueil P203 sur le plan", "Utiliser un numéro indien (+91)", "10 chiffres"],
  zh: ["国家和区号", "暂不支持使用 {dial} 号码接收验证码或查询排队号。请到接待处寻求帮助。", "在地图上查看接待处 P203", "使用印度号码 (+91)", "10 位数字"],
};

export function usePhoneCountry(initial?: string) {
  const { region } = useRegion();
  const [selection, setCountry] = useState<string | undefined>(initial);
  return { country: selection ?? region.code, setCountry };
}

export function PhoneShell({ title, children }: { title: string; children: ReactNode }) {
  const { t } = useI18n();
  return (
    <div className="mx-auto max-w-[30rem] px-3 pb-8 pt-3 text-ink sm:pt-12">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link href="/" aria-label={t("common.backHome")} className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-lg px-1 font-extrabold">
          <ArrowLeft aria-hidden size={19} /> QueueLess
        </Link>
        <LanguageSwitcher />
      </header>
      <section className="rounded-3xl border border-border bg-surface p-4 sm:p-7">
        <h1 className="mb-5 text-2xl font-extrabold tracking-tight">{title}</h1>
        {children}
      </section>
    </div>
  );
}

export const primaryAction = "focus-ring flex w-full min-h-12 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-3 py-3 text-center text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-60";

type Props = {
  country: string;
  setCountry: (code: string) => void;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  inputRef?: Ref<HTMLInputElement>;
  invalid?: boolean;
};

export default function PhoneField({ country, setCountry, value, onChange, disabled, inputRef, invalid }: Props) {
  const { locale, t } = useI18n();
  const ready = useHydrated();
  const picker = useRef<HTMLSelectElement>(null);
  const region = REGIONS.find((item) => item.code === country) ?? REGIONS[0];
  const [label, warning, map, useIndia, hint] = labels[locale];
  const field = "focus-ring w-full min-h-12 min-w-0 rounded-xl border border-border-strong px-3 text-base font-medium disabled:opacity-60";
  function choose(code: string) {
    onChange("");
    setCountry(code);
  }
  return (
    <div className="space-y-4 text-sm">
      <div>
        <label htmlFor="phone-country" className="mb-2 block font-semibold">{label}</label>
        <select ref={picker} id="phone-country" className={field} value={region.code} disabled={!ready || disabled}
          onChange={event => choose(event.target.value)}>
          {REGIONS.map(({ code, dial }) => (
            <option key={code} value={code}>{regionName(code, locale)} ({dial})</option>
          ))}
        </select>
      </div>
      {country === "IN" ? (
        <div>
          <label htmlFor="phone" className="mb-2 flex flex-wrap justify-between gap-x-2 font-semibold">
            {t("verify.mobileLabel")} <span className="font-medium text-ink-muted">{hint}</span>
          </label>
          <input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" aria-invalid={invalid}
            className={field} ref={inputRef} disabled={!ready || disabled} placeholder="98765 43210" value={value}
            onChange={event => {
              const raw = event.target.value;
              const code = explicitCountry(raw, REGIONS);
              if (code && code !== country) {
                choose(code);
                picker.current?.focus();
              } else {
                setCountry(country);
                onChange(raw);
              }
            }} />
        </div>
      ) : (
        <div className="space-y-3">
          <p role="status" className="rounded-xl bg-surface-muted p-3 leading-6">{warning.replace("{dial}", region.dial)}</p>
          <Link prefetch={false} href="/clinic-2d?room=p203" className={primaryAction}>
            <MapPin size={18} aria-hidden className="shrink-0" /> {map}
          </Link>
          <button type="button" data-use-india className="focus-ring min-h-11 w-full rounded-xl border border-border-strong px-2 font-bold hover:bg-canvas"
            onClick={() => {
              choose("IN");
              requestAnimationFrame(() => document.getElementById("phone")?.focus());
            }}>{useIndia}</button>
        </div>
      )}
    </div>
  );
}
