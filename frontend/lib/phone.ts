// The server keys patients by ten national digits with no country field.
export function patientPhone(raw: string, country: string): string {
  if (country !== "IN") return "";
  const match = /^(?:\+91)?([0-9]{10})$/.exec(raw.trim().replace(/[ ()-]/g, ""));
  return match?.[1] ?? "";
}

// Display only. Never derive patient identifiers from a preview.
export function phonePreview(raw: string, country: string, dial: string): string {
  const compact = raw.trim().replace(/[ ()-]/g, "");
  if (compact.startsWith("+")) return /^\+[0-9]+$/.test(compact) ? compact : "";
  if (!/^[0-9]+$/.test(compact)) return "";
  const national = country === "VN" ? compact.replace(/^0/, "") : compact;
  return national ? dial + " " + national : "";
}
