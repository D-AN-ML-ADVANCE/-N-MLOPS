"use client";

import { useState, type ReactNode, type Ref } from "react";
import Link from "next/link";
import { ArrowLeft, MapPin, CircleAlert } from "lucide-react";
import { explicitCountry } from "@/lib/phone";
import { useI18n, type Locale } from "@/lib/i18n";
import { useHydrated } from "@/lib/auth";
import { REGIONS, regionName, useRegion } from "@/lib/region";
import styles from "./PhoneField.module.css";
import LanguageSwitcher from "./LanguageSwitcher";

const labels: Record<Locale, [string, string]> = {
  vi: ["Quốc gia và mã điện thoại", "Xem quầy P203 trên bản đồ"],
  en: ["Country and calling code", "Find reception P203 on the map"],
  hi: ["देश और डायलिंग कोड", "नक्शे पर स्वागत कक्ष P203 देखें"],
  es: ["País y prefijo", "Ver recepción P203 en el mapa"],
  fr: ["Pays et indicatif", "Voir l’accueil P203 sur le plan"],
  zh: ["国家和区号", "在地图上查看接待处 P203"],
};

export function ReceptionLink() {
  const { locale } = useI18n();
  return <Link prefetch={false} href="/clinic-2d?room=p203" className="focus-ring mt-3 flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border px-2 text-center text-sm font-semibold hover:bg-canvas">
    <MapPin size={18} aria-hidden className="shrink-0" /> {labels[locale][1]}
  </Link>;
}

export function FieldError({ children }: { children: ReactNode }) {
  return <p id="field-error" role="alert" className="mt-2 flex items-start gap-2 text-sm font-semibold leading-5 text-danger">
    <CircleAlert aria-hidden size={17} className="mt-0.5 shrink-0" />{children}
  </p>;
}

export function usePhoneCountry(initial?: string) {
  const { region } = useRegion();
  const [selection, setCountry] = useState<string | undefined>(initial);
  return { country: selection ?? region.code, setCountry };
}

export function PhoneShell({ title, children }: { title: string; children: ReactNode }) {
  const { t } = useI18n();
  return (
    <div className={`${styles.flow} mx-auto max-w-[31rem] px-3 pb-8 pt-3 text-ink sm:pt-[clamp(2rem,10vh,7rem)]`}>
      <header className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link href="/" aria-label={t("common.backHome")} className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-lg px-1 font-extrabold">
          <ArrowLeft aria-hidden size={19} /> <span className="flex size-8 items-center justify-center rounded-lg bg-blue-600 text-white" aria-hidden>Q</span> QueueLess
        </Link>
        <LanguageSwitcher />
      </header>
      <section className="rounded-2xl border border-border bg-surface p-4 sm:p-7">
        <h1 className="mb-5 text-balance text-2xl font-extrabold tracking-tight sm:text-[1.75rem]">{title}</h1>
        {children}
      </section>
    </div>
  );
}

export const primaryAction = "focus-ring flex w-full min-h-12 items-center justify-center gap-2 rounded-xl bg-primary px-3 py-3 text-center text-base font-bold text-on-primary hover:bg-primary-hover disabled:cursor-wait";

type Props = {
  country: string;
  setCountry: (code: string) => void;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  inputRef?: Ref<HTMLInputElement>;
  invalid?: boolean;
  showInput?: boolean;
};

export default function PhoneField({ country, setCountry, value, onChange, disabled, inputRef, invalid, showInput = true }: Props) {
  const { locale, t } = useI18n();
  const ready = useHydrated();
  const region = REGIONS.find((item) => item.code === country) ?? REGIONS[0];
  const [label] = labels[locale];
  const field = "focus-ring w-full min-h-12 min-w-0 rounded-xl border border-border-strong px-3 text-base font-medium tabular-nums disabled:opacity-60";
  function choose(code: string) {
    onChange("");
    setCountry(code);
  }
  return (
    <div className="space-y-4 text-sm">
      <div>
        <label htmlFor="phone-country" className="mb-2 block font-semibold">{label}</label>
        <select id="phone-country" className={field} value={region.code} disabled={!ready || disabled}
          onChange={event => choose(event.target.value)}>
          {REGIONS.map(({ code, dial }) => (
            <option key={code} value={code}>{regionName(code, locale)} ({dial})</option>
          ))}
        </select>
      </div>
      {showInput && (
        <div>
          <label htmlFor="phone" className="mb-2 flex flex-wrap justify-between gap-x-2 font-semibold">
            {t("verify.mobileLabel")}
          </label>
          <input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" aria-invalid={invalid} aria-describedby={invalid ? "field-error" : undefined}
            className={field} ref={inputRef} disabled={!ready || disabled} placeholder={country === "VN" ? "0912 345 678" : country === "IN" ? "98765 43210" : region.dial} value={value}
            onChange={event => {
              const raw = event.target.value;
              const code = explicitCountry(raw, REGIONS);
              setCountry(code ?? country);
              onChange(raw);
            }} />
        </div>
      )}
    </div>
  );
}
