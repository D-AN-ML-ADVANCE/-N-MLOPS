// The server keys patients by ten national digits with no country field.
export function patientPhone(raw: string, country: string): string {
  if (country !== "IN") return "";
  const match = /^(?:\+91)?([0-9]{10})$/.exec(raw.trim().replace(/[ ()-]/g, ""));
  return match?.[1] ?? "";
}

// Only explicit, unique calling codes can select a country. Never guess for +1.
export function explicitCountry(raw: string, regions: readonly { code: string; dial: string }[]) {
  const compact = raw.trim().replace(/[ ()-]/g, "");
  if (!/^\+[0-9]+$/.test(compact)) return;
  const matches = regions.filter(({ dial }) => compact.startsWith(dial));
  return matches.length === 1 ? matches[0].code : undefined;
}
