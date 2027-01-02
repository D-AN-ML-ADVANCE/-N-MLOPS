/**
 * Shared, side-effect-free helpers for the clinic catalogue.
 *
 * The 2D map (Clinic2DClient) and the 3D map (Clinic3DClient) must present the
 * same sort order, wait thresholds and status wording. Keeping one copy here
 * prevents the two surfaces from drifting (round73 census: sortRooms/waitTone
 * were 1.000 duplicates and roomStatusText had already diverged).
 *
 * i18n (round 91 decision, option B): the helpers accept an OPTIONAL translator.
 * When a translator is passed, wording comes from the dictionary (`clinic.*`
 * keys) so both maps follow the language switcher. When it is omitted the
 * original Vietnamese wording is returned byte-for-byte, which keeps the
 * existing identity/gate harnesses (48/48 status strings, 5/5 sort labels)
 * valid without a rewrite.
 *
 * Pure module: no React, no DOM, no network, no dictionary import.
 */
import type { ClinicRoom } from "./clinic2d-data";

// Suggested outpatient department, never a guarantee of room assignment.
const originals = new Map([
  ["p101", "general"], ["p102", "cardiology"], ["p104", "neurology"],
  ["p105", "gastro"], ["p306", "orthopedics"], ["p403", "dental"],
]);

// Existing clinical bays only. Public amenities and floor 3 stay outside dispatch.
export const cloneSource: ReadonlyMap<string, string> = new Map([
  ["b01", "p101"], ["b02", "p101"], ["b03", "p101"],
  ["b04", "p102"], ["b05", "p102"], ["b06", "p102"],
  ["b13", "p104"], ["b14", "p104"], ["b15", "p104"],
  ["b16", "p105"], ["b21", "p105"], ["b22", "p105"],
  ["b23", "p306"], ["b24", "p306"], ["b29", "p306"],
  ["b30", "p403"], ["b31", "p403"], ["b32", "p403"],
]);
const clinics = new Map(originals);
for (const [id, source] of cloneSource) clinics.set(id, originals.get(source)!);
export const clinicDepartment: ReadonlyMap<string, string> = clinics;
export const floorName = {vi:'Tầng', en:'Floor', es:'Piso', fr:'Étage', hi:'मंज़िल', zh:'楼层'};

export type ListSort = "relevance" | "code" | "waitAsc" | "waitDesc" | "queueDesc";

/** Dictionary keys this module may ask a translator for. They are a subset of
 *  the app's `TranslationKey`, so a component can hand its `t` straight in. */
export type ClinicStatusKey =
  | "clinic.closed"
  | "clinic.statusOpenWaiting"
  | "clinic.statusOpenWaitingSim"
  | "clinic.statusOpenEmpty";

export type ClinicSortKey =
  | "clinic.sortOptionRelevance"
  | "clinic.sortOptionCode"
  | "clinic.sortOptionWaitAsc"
  | "clinic.sortOptionWaitDesc"
  | "clinic.sortOptionQueueDesc";

export type ClinicTranslator = (
  key: ClinicStatusKey | ClinicSortKey,
  vars?: Record<string, string | number>,
) => string;

export const LIST_SORTS: { value: ListSort; label: string; labelKey: ClinicSortKey }[] = [
  { value: "relevance", label: "Liên quan nhất", labelKey: "clinic.sortOptionRelevance" },
  { value: "code", label: "Mã phòng A-Z", labelKey: "clinic.sortOptionCode" },
  { value: "waitAsc", label: "Chờ ít nhất trước", labelKey: "clinic.sortOptionWaitAsc" },
  { value: "waitDesc", label: "Chờ lâu nhất trước", labelKey: "clinic.sortOptionWaitDesc" },
  { value: "queueDesc", label: "Đông người chờ nhất", labelKey: "clinic.sortOptionQueueDesc" },
];

/** Human label for a sort option: dictionary when a translator is supplied,
 *  the Vietnamese fallback otherwise. */
export function sortLabel(sort: ListSort, t?: ClinicTranslator): string {
  const entry = LIST_SORTS.find((o) => o.value === sort);
  if (!entry) return sort;
  return t ? t(entry.labelKey) : entry.label;
}

/** Sort a copy of the search result; "relevance" keeps the searchRooms
 *  ranking (catalogue order when unfiltered). Ties break by code so the
 *  order never shuffles between renders. */
export function sortRooms(rooms: ClinicRoom[], sort: ListSort): ClinicRoom[] {
  if (sort === "relevance") return rooms;
  const byCode = (a: ClinicRoom, b: ClinicRoom) => a.code.localeCompare(b.code);
  return [...rooms].sort((a, b) => {
    let d = 0;
    if (sort === "code") d = byCode(a, b);
    else if (sort === "waitAsc") d = a.waitMins - b.waitMins || b.queueNow - a.queueNow;
    else if (sort === "waitDesc") d = b.waitMins - a.waitMins || b.queueNow - a.queueNow;
    else if (sort === "queueDesc") d = b.queueNow - a.queueNow || a.waitMins - b.waitMins;
    return d || byCode(a, b);
  });
}

export function waitTone(waitMins: number, queueNow: number): "none" | "ok" | "warn" | "busy" {
  if (queueNow <= 0) return "none";
  if (waitMins >= 20) return "busy";
  if (waitMins >= 10) return "warn";
  return "ok";
}

export interface RoomStatusOptions {
  /** 2D map passes true so the simulated queue figure stays labelled. */
  simulationNote?: boolean;
  /** Optional dictionary lookup. Omit it to keep the Vietnamese fallback. */
  t?: ClinicTranslator;
}

export function roomStatusText(
  room: Pick<ClinicRoom, "open" | "queueNow">,
  opts: RoomStatusOptions = {},
): string {
  const { simulationNote = false, t } = opts;
  if (!room.open) return t ? t("clinic.closed") : "Ngưng tiếp nhận";
  if (room.queueNow > 0) {
    if (t) {
      return t(simulationNote ? "clinic.statusOpenWaitingSim" : "clinic.statusOpenWaiting", {
        n: room.queueNow,
      });
    }
    return `Hiện mở cửa · ~${room.queueNow} đang chờ${simulationNote ? " (minh họa)" : ""}`;
  }
  return t ? t("clinic.statusOpenEmpty") : "Đang mở cửa · không có người chờ";
}
