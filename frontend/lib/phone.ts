// The ten-digit India key is retained for historical visits. All other keys
// include the country prefix; never drop a prefix to make an input fit.
const plans: Record<string, [string, number, number?]> = {
  IN: ["+91", 10], VN: ["+84", 9], US: ["+1", 10], CA: ["+1", 10],
  GB: ["+44", 10], FR: ["+33", 9], ES: ["+34", 9], CN: ["+86", 11],
  SG: ["+65", 8], JP: ["+81", 9, 10], KR: ["+82", 9, 10], AU: ["+61", 9],
  DE: ["+49", 7, 11], PH: ["+63", 10], TH: ["+66", 9], ID: ["+62", 8, 12],
  BR: ["+55", 10, 11], MX: ["+52", 10],
};
const trunk = new Set(["VN", "GB", "FR", "JP", "KR", "AU", "DE", "PH", "TH", "ID"]);

function compactNumber(raw: string) {
  const compact = raw.trim().replace(/[ ()-]/g, "");
  return compact.length > 10 ? compact.replace(/^00/, "+") : compact;
}

export function patientPhone(raw: string, country: string): string {
  if (!Object.hasOwn(plans, country)) return "";
  const [dial, min, max = min] = plans[country];
  const compact = compactNumber(raw);
  let digits = compact.startsWith(dial) ? compact.slice(dial.length) : compact;
  if (trunk.has(country)) digits = digits.replace(/^0/, "");
  if (!/^[0-9]+$/.test(digits) || digits.length < min || digits.length > max) return "";
  if (country === "IN") return digits;
  if (digits.startsWith("0") || (country === "VN" && !/^[35789]/.test(digits))) return "";
  return dial + digits;
}

export function phoneCountry(phone: string) {
  if (/^[0-9]{10}$/.test(phone)) return "IN";
  return Object.keys(plans).find(code => phone.startsWith(plans[code][0]) && patientPhone(phone, code) === phone);
}

export function displayPhone(phone: string, masked = false) {
  const code = phoneCountry(phone);
  if (!code) return masked ? "••••" : phone;
  const dial = plans[code][0];
  const digits = code === "IN" ? phone : phone.slice(dial.length);
  return dial + " " + (masked ? "•••• " + digits.slice(-4) : digits);
}

export function explicitCountry(raw: string, regions: readonly { code: string; dial: string }[]) {
  const compact = compactNumber(raw);
  if (!/^\+[0-9]+$/.test(compact)) return;
  const matches = regions.filter(({ dial }) => compact.startsWith(dial));
  return matches.length === 1 ? matches[0].code : undefined;
}
