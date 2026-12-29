"use client";

import { useState, type Ref } from "react";
import { phonePreview } from "@/lib/phone";
import { useI18n } from "@/lib/i18n";
import { REGIONS, regionName, useRegion } from "@/lib/region";

const labels: Record<string, [string, string]> = {
  en: ["Country and calling code", "This country is not supported. Only Indian numbers (+91) can receive codes or look up tokens."],
  hi: ["देश और डायलिंग कोड", "यह देश समर्थित नहीं है। कोड पाने या टोकन खोजने के लिए केवल भारतीय नंबर (+91) मान्य हैं।"],
  vi: ["Quốc gia và mã gọi", "Chưa hỗ trợ quốc gia này. Chỉ số Ấn Độ (+91) mới có thể nhận mã hoặc tra cứu số thứ tự."],
  es: ["País y prefijo", "País no admitido. Solo los números de India (+91) pueden recibir códigos o consultar turnos."],
  zh: ["国家和区号", "暂不支持该国家。仅印度号码 (+91) 可接收验证码或查询排队号。"],
  fr: ["Pays et indicatif", "Pays non pris en charge. Seuls les numéros indiens (+91) permettent de recevoir un code ou de consulter un ticket."],
};

// Follow the hydrated display default only until the user interacts.
export function usePhoneCountry(initial?: string) {
  const { region } = useRegion();
  const [selection, setCountry] = useState<string | undefined>(initial);
  return { country: selection ?? region.code, setCountry };
}

type Props = {
  country: string;
  setCountry: (code: string) => void;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  inputRef?: Ref<HTMLInputElement>;
  autoFocus?: boolean;
};

export default function PhoneField({ country, setCountry, value, onChange, disabled, inputRef, autoFocus }: Props) {
  const { locale } = useI18n();
  const region = REGIONS.find((item) => item.code === country) ?? REGIONS[0];
  const [label, warning] = labels[locale] ?? labels.en;
  const supported = region.code === "IN";
  const field = "w-full min-w-0 rounded-xl border border-border bg-surface px-3 py-3 text-sm font-semibold text-ink focus:border-blue-500 focus:outline-none focus:ring-4 focus:ring-blue-100 disabled:opacity-60";

  return (
    <div className="mt-2 space-y-2">
      <select className={field} aria-label={label} value={region.code} disabled={disabled}
        onChange={(event) => {
          onChange("");
          setCountry(event.target.value);
        }}>
        {REGIONS.map(({ code, dial }) => (
          <option key={code} value={code}>{regionName(code, locale)} ({dial})</option>
        ))}
      </select>
      <input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel"
        className={field} ref={inputRef} autoFocus={autoFocus} disabled={disabled}
        placeholder={supported ? "9876543210" : region.dial} value={value}
        onChange={(event) => {
          setCountry(country);
          onChange(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            event.currentTarget.form?.requestSubmit();
          }
        }} />
      {!supported && (
        <output htmlFor="phone" dir="ltr" className="block break-all text-sm font-semibold text-ink empty:hidden">
          {phonePreview(value, country, region.dial)}
        </output>
      )}
      <p role="status" className="text-xs font-semibold text-ink-muted empty:hidden">{!supported && warning}</p>
    </div>
  );
}
