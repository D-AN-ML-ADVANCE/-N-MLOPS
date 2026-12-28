/**
 * furnitureSpec.ts — deterministic 3D furniture objects for /clinic-2d
 * (lane25/furniture). Renderer-agnostic: NO `three` import, plain data only.
 *
 * Root renders this in R3F by grouping with `groupFurnitureByKind` and
 * feeding each kind into one InstancedMesh (see
 * `_clinic2d_safe/lane25/furniture/FURNITURE.md`). Pure-room placement is
 * done in SVG px space (room rect fractions) then converted with
 * `toWorld` from ./sceneSpec, so S = 0.05 m/px stays the single scale.
 *
 * Guarantees (enforced by construction + Node test in lane scratch):
 *  - deterministic per room: FNV-1a hash of roomId seeds a mulberry32 PRNG.
 *    No Math.random anywhere.
 *  - every indoor AABB lies inside the room rect (rotDeg is only 0 or 90,
 *    so the AABB is exact), except wall-mounted items which may touch the
 *    wall line but never cross it.
 *  - no object overlaps the doorway clearance zone (doorwayForRoom hole
 *    widened by 12px each side, 34px deep into the room) nor the central
 *    label zone (centre 46% x 38% of the rect, where the room label sprite
 *    and the walk-in path sit).
 *  - placement = template preference slot, then deterministic perimeter
 *    candidates with hash jitter; first non-conflicting candidate wins.
 *    Items are placed core-first, so a dropped optional item never loses
 *    the room's signature piece.
 *  - colliders: `collider: true` objects become AABBs via
 *    `furnitureColliders` (same shape as sceneSpec's AABB) for root to
 *    merge into the walk collision set. Wall-mounted tall items are
 *    colliders; the projector and small movable items are not.
 *
 * Data source: CLINIC_ROOMS rects + ROOM_FURNITURE effective kind via
 * `furnitureKindFor` (sceneSpec) — the data layer is never modified here.
 * Outdoor items reuse the lane24 px anchors: entranceRects() for the
 * south forecourt road and erYardRect() for the ER ambulance yard.
 */

import {
  ENTRANCE_POINT,
  ER_ENTRANCE_POINT,
  type ClinicRoom,
} from "@/lib/clinic2d-data";
import {
  S,
  toWorld,
  doorwayForRoom,
  entranceRects,
  erYardRect,
  furnitureKindFor,
  type AABB,
} from "./sceneSpec";

// ------------------------------------------------------------------- kinds
export type FurnitureKind =
  // trong phòng (theo brief lane25)
  | "bed" | "bedside_table" | "exam_table" | "doctor_chair" | "waiting_chair"
  | "reception_counter" | "records_cabinet" | "drug_shelf" | "ecg_monitor"
  | "oxygen_tank" | "cart" | "wheelchair" | "ventilator" | "dental_chair"
  | "indoor_plant" | "cafe_table" | "projector" | "fridge"
  // phụ thêm cho phòng lab / lớp học / văn phòng generic
  | "lab_bench" | "desk"
  // HIDDEN26 visual-only extras derived in furniture3d (never colliders):
  // bed pillow, IV pole+bag, wall screen/sign
  | "bed_pillow" | "iv_pole" | "iv_bag" | "wall_screen"
  // ngoài trời
  | "tree_outdoor" | "car" | "motorcycle" | "ambulance" | "street_light" | "bench_stone";

export interface FurnitureKindDef {
  labelVi: string;
  /** Hex colour root should use for the kind's primary material. */
  color: string;
  /** Footprint at rotDeg=0, metres (real-world furniture scale). */
  w: number; d: number; h: number;
  collider: boolean;
  /** True when the item hugs a wall (allowed to touch the rect edge). */
  wallMount: boolean;
  /** Base height (m). Only projector differs (ceiling-mounted). */
  y0: number;
}

/** Catalogue: w/d/h = metres. Colour tags mirror the 2D SVG palette. */
export const FURNITURE_KINDS: Record<FurnitureKind, FurnitureKindDef> = {
  bed:             { labelVi: "Giường bệnh",        color: "#e2e8f0", w: 2.0, d: 0.95, h: 0.55, collider: true,  wallMount: false, y0: 0 },
  bedside_table:   { labelVi: "Bàn đầu giường",     color: "#b45309", w: 0.45, d: 0.4,  h: 0.6,  collider: true,  wallMount: false, y0: 0 },
  exam_table:      { labelVi: "Bàn khám / bàn mổ",  color: "#f8fafc", w: 1.9, d: 0.65, h: 0.75, collider: true,  wallMount: false, y0: 0 },
  doctor_chair:    { labelVi: "Ghế bác sĩ",         color: "#334155", w: 0.55, d: 0.55, h: 0.95, collider: false, wallMount: false, y0: 0 },
  waiting_chair:   { labelVi: "Ghế chờ",            color: "#b45309", w: 0.55, d: 0.5,  h: 0.8,  collider: false, wallMount: false, y0: 0 },
  reception_counter:{ labelVi: "Quầy tiếp đón",     color: "#0ea5e9", w: 2.2, d: 0.7,  h: 1.05, collider: true,  wallMount: false, y0: 0 },
  records_cabinet: { labelVi: "Tủ hồ sơ",           color: "#94a3b8", w: 1.6, d: 0.45, h: 1.9,  collider: true,  wallMount: true,  y0: 0 },
  drug_shelf:      { labelVi: "Kệ thuốc",           color: "#94a3b8", w: 1.8, d: 0.4,  h: 1.9,  collider: true,  wallMount: true,  y0: 0 },
  ecg_monitor:     { labelVi: "Monitor ECG",        color: "#0f766e", w: 0.55, d: 0.45, h: 1.4,  collider: false, wallMount: false, y0: 0 },
  oxygen_tank:     { labelVi: "Bình oxy",           color: "#22c55e", w: 0.35, d: 0.35, h: 1.3,  collider: true,  wallMount: false, y0: 0 },
  cart:            { labelVi: "Xe đẩy dụng cụ",     color: "#94a3b8", w: 0.9, d: 0.55, h: 0.85, collider: true,  wallMount: false, y0: 0 },
  wheelchair:      { labelVi: "Xe lăn",             color: "#334155", w: 0.65, d: 0.95, h: 0.95, collider: false, wallMount: false, y0: 0 },
  ventilator:      { labelVi: "Máy thở",            color: "#38bdf8", w: 0.6, d: 0.55, h: 1.35, collider: true,  wallMount: false, y0: 0 },
  dental_chair:    { labelVi: "Ghế nha khoa",       color: "#f8fafc", w: 1.8, d: 0.65, h: 0.9,  collider: true,  wallMount: false, y0: 0 },
  indoor_plant:    { labelVi: "Cây xanh trong phòng", color: "#22c55e", w: 0.45, d: 0.45, h: 1.1, collider: false, wallMount: false, y0: 0 },
  cafe_table:      { labelVi: "Bàn căn-tin",        color: "#b45309", w: 0.85, d: 0.85, h: 0.75, collider: true,  wallMount: false, y0: 0 },
  projector:       { labelVi: "Máy chiếu / màn hình", color: "#334155", w: 0.35, d: 0.3, h: 2.55, collider: false, wallMount: true,  y0: 2.3 },
  fridge:          { labelVi: "Tủ lạnh thuốc/máu",  color: "#e2e8f0", w: 0.8, d: 0.7,  h: 1.9,  collider: true,  wallMount: true,  y0: 0 },
  lab_bench:       { labelVi: "Bàn xét nghiệm",     color: "#f8fafc", w: 2.2, d: 0.7,  h: 0.9,  collider: true,  wallMount: false, y0: 0 },
  desk:            { labelVi: "Bàn làm việc / bàn học", color: "#b45309", w: 1.3, d: 0.65, h: 0.75, collider: true, wallMount: false, y0: 0 },
  tree_outdoor:    { labelVi: "Cây sân",            color: "#16a34a", w: 0.9, d: 0.9,  h: 3.2,  collider: true,  wallMount: false, y0: 0 },
  car:             { labelVi: "Xe ô tô bãi Nam",    color: "#64748b", w: 4.2, d: 1.8,  h: 1.45, collider: true,  wallMount: false, y0: 0 },
  motorcycle:      { labelVi: "Xe máy bãi Nam",     color: "#475569", w: 2.0, d: 0.6,  h: 1.1,  collider: false, wallMount: false, y0: 0 },
  ambulance:       { labelVi: "Xe cứu thương bãi ER", color: "#f8fafc", w: 5.2, d: 2.0, h: 2.2,  collider: true,  wallMount: false, y0: 0 },
  street_light:    { labelVi: "Đèn đường",          color: "#facc15", w: 0.25, d: 0.25, h: 4.2,  collider: true,  wallMount: false, y0: 0 },
  bench_stone:     { labelVi: "Ghế đá sân",         color: "#94a3b8", w: 1.8, d: 0.5,  h: 0.45, collider: true,  wallMount: false, y0: 0 },
  // HIDDEN26 visual-only extras (derived in furniture3d, never colliders)
  bed_pillow:       { labelVi: "Gối giường",         color: "#f8fafc", w: 0.35, d: 0.6, h: 0.68, collider: false, wallMount: false, y0: 0.55 },
  iv_pole:          { labelVi: "Cọc truyền dịch",    color: "#94a3b8", w: 0.12, d: 0.12, h: 1.8, collider: false, wallMount: false, y0: 0 },
  iv_bag:           { labelVi: "Túi dịch truyền",    color: "#38bdf8", w: 0.18, d: 0.08, h: 1.78, collider: false, wallMount: false, y0: 1.52 },
  wall_screen:      { labelVi: "Màn hình / biển tường", color: "#1e293b", w: 1.5, d: 0.07, h: 2.25, collider: false, wallMount: true, y0: 1.4 },
};

/** One furniture object in world metres. rotDeg ∈ {0, 90} only (AABB-exact). */
export interface FurnitureObject {
  kind: FurnitureKind;
  /** Room id, or "outdoor" for yard/street objects. */
  roomId: string;
  cx: number; cz: number; // world centre, m
  w: number; d: number; // footprint at rotDeg=0, m
  h: number; // height (or top height for projector), m
  y0: number; // base height, m (0 except projector)
  rotDeg: 0 | 90;
  colorTag: string;
  collider: boolean;
  wallMount: boolean;
}

// -------------------------------------------------------------------- hash
/** FNV-1a 32-bit hash of a string — deterministic across runs/platforms. */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** mulberry32 PRNG seeded from hashString(seed). */
export function seededRng(seed: string): () => number {
  let a = hashString(seed);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// --------------------------------------------------------------- templates
interface TemplateItem {
  kind: FurnitureKind;
  /** Preferred centre as rect fractions (fx, fy) in px space. */
  fx: number; fy: number;
  rotDeg: 0 | 90;
  /** Optional extra copy gated on the room hash (deterministic variant). */
  when?: (rng: () => number) => boolean;
}

const bedItems = (n: number): TemplateItem[] => [
  { kind: "bed", fx: 0.3, fy: 0.22, rotDeg: 0 },
  ...(n > 1 ? [{ kind: "bed", fx: 0.3, fy: 0.78, rotDeg: 0 } as TemplateItem] : []),
  ...(n > 2 ? [{ kind: "bed", fx: 0.72, fy: 0.5, rotDeg: 90 } as TemplateItem] : []),
  { kind: "bedside_table", fx: 0.62, fy: 0.2, rotDeg: 0 },
  { kind: "ecg_monitor", fx: 0.86, fy: 0.2, rotDeg: 0 },
  { kind: "oxygen_tank", fx: 0.88, fy: 0.8, rotDeg: 0 },
  { kind: "indoor_plant", fx: 0.12, fy: 0.85, rotDeg: 0 },
];

function templateFor(kind: string, rng: () => number): TemplateItem[] {
  const maybe = (k: FurnitureKind, fx: number, fy: number, p: number, rotDeg: 0 | 90 = 0): TemplateItem[] =>
    rng() < p ? [{ kind: k, fx, fy, rotDeg }] : [];
  switch (kind) {
    case "bed": case "oncall":
      return bedItems(kind === "bed" ? (rng() < 0.6 ? 3 : 2) : 1);
    case "emergency":
      return [
        { kind: "bed", fx: 0.3, fy: 0.25, rotDeg: 0 },
        { kind: "bed", fx: 0.3, fy: 0.75, rotDeg: 0 },
        { kind: "ecg_monitor", fx: 0.62, fy: 0.22, rotDeg: 0 },
        { kind: "ventilator", fx: 0.62, fy: 0.78, rotDeg: 0 },
        { kind: "oxygen_tank", fx: 0.85, fy: 0.5, rotDeg: 0 },
        { kind: "cart", fx: 0.85, fy: 0.18, rotDeg: 0 },
        ...maybe("wheelchair", 0.85, 0.82, 0.6, 90),
        { kind: "indoor_plant", fx: 0.12, fy: 0.5, rotDeg: 0 },
      ];
    case "surgery":
      return [
        { kind: "exam_table", fx: 0.5, fy: 0.3, rotDeg: 0 },
        { kind: "ecg_monitor", fx: 0.18, fy: 0.75, rotDeg: 0 },
        { kind: "ventilator", fx: 0.82, fy: 0.75, rotDeg: 0 },
        { kind: "cart", fx: 0.85, fy: 0.22, rotDeg: 90 },
        { kind: "drug_shelf", fx: 0.5, fy: 0.1, rotDeg: 0 },
        { kind: "fridge", fx: 0.12, fy: 0.3, rotDeg: 90 },
      ];
    case "infusion":
      return [
        { kind: "bed", fx: 0.25, fy: 0.25, rotDeg: 0 },
        { kind: "bed", fx: 0.25, fy: 0.75, rotDeg: 0 },
        { kind: "bed", fx: 0.75, fy: 0.25, rotDeg: 0 },
        { kind: "bedside_table", fx: 0.75, fy: 0.75, rotDeg: 0 },
        { kind: "indoor_plant", fx: 0.5, fy: 0.12, rotDeg: 0 },
        ...maybe("ecg_monitor", 0.5, 0.88, 0.5),
      ];
    case "lab": case "bloodbank": case "sterile": case "blood": case "vaccination":
      return [
        { kind: "lab_bench", fx: 0.35, fy: 0.2, rotDeg: 0 },
        { kind: "lab_bench", fx: 0.35, fy: 0.8, rotDeg: 0 },
        { kind: "records_cabinet", fx: 0.85, fy: 0.15, rotDeg: 0 },
        { kind: "fridge", fx: 0.85, fy: 0.82, rotDeg: 0 },
        { kind: "cart", fx: 0.65, fy: 0.5, rotDeg: 0 },
        ...maybe("doctor_chair", 0.15, 0.5, 0.6),
      ];
    case "imaging": case "echo": case "endo":
      return [
        { kind: "exam_table", fx: 0.3, fy: 0.28, rotDeg: 0 },
        { kind: "ecg_monitor", fx: 0.78, fy: 0.25, rotDeg: 0 },
        { kind: "doctor_chair", fx: 0.55, fy: 0.72, rotDeg: 0 },
        { kind: "records_cabinet", fx: 0.85, fy: 0.75, rotDeg: 0 },
        ...maybe("indoor_plant", 0.12, 0.8, 0.5),
      ];
    case "dental":
      return [
        { kind: "dental_chair", fx: 0.42, fy: 0.3, rotDeg: 0 },
        { kind: "doctor_chair", fx: 0.75, fy: 0.62, rotDeg: 0 },
        { kind: "cart", fx: 0.82, fy: 0.22, rotDeg: 90 },
        { kind: "records_cabinet", fx: 0.18, fy: 0.82, rotDeg: 0 },
        ...maybe("indoor_plant", 0.15, 0.18, 0.5),
      ];
    case "pharmacy":
      return [
        { kind: "drug_shelf", fx: 0.5, fy: 0.14, rotDeg: 0 },
        { kind: "drug_shelf", fx: 0.5, fy: 0.86, rotDeg: 0 },
        { kind: "reception_counter", fx: 0.5, fy: 0.5, rotDeg: 90 },
        { kind: "fridge", fx: 0.88, fy: 0.5, rotDeg: 90 },
        { kind: "records_cabinet", fx: 0.12, fy: 0.5, rotDeg: 90 },
      ];
    case "retail": case "phoneshop": case "atm": case "locker":
      return [
        { kind: "drug_shelf", fx: 0.5, fy: 0.14, rotDeg: 0 },
        { kind: "reception_counter", fx: 0.5, fy: 0.82, rotDeg: 0 },
        { kind: "records_cabinet", fx: 0.15, fy: 0.5, rotDeg: 90 },
        ...maybe("indoor_plant", 0.85, 0.5, 0.6),
      ];
    case "archive":
      return [
        { kind: "records_cabinet", fx: 0.5, fy: 0.14, rotDeg: 0 },
        { kind: "records_cabinet", fx: 0.5, fy: 0.86, rotDeg: 0 },
        { kind: "records_cabinet", fx: 0.14, fy: 0.5, rotDeg: 90 },
        { kind: "desk", fx: 0.82, fy: 0.5, rotDeg: 90 },
      ];
    case "waiting":
      return [
        { kind: "waiting_chair", fx: 0.2, fy: 0.2, rotDeg: 0 },
        { kind: "waiting_chair", fx: 0.45, fy: 0.2, rotDeg: 0 },
        { kind: "waiting_chair", fx: 0.7, fy: 0.2, rotDeg: 0 },
        { kind: "waiting_chair", fx: 0.2, fy: 0.8, rotDeg: 0 },
        { kind: "waiting_chair", fx: 0.45, fy: 0.8, rotDeg: 0 },
        { kind: "waiting_chair", fx: 0.7, fy: 0.8, rotDeg: 0 },
        { kind: "indoor_plant", fx: 0.88, fy: 0.5, rotDeg: 0 },
        { kind: "projector", fx: 0.5, fy: 0.12, rotDeg: 0 },
      ];
    case "reception": case "info":
      return [
        { kind: "reception_counter", fx: 0.5, fy: 0.3, rotDeg: 0 },
        { kind: "doctor_chair", fx: 0.35, fy: 0.62, rotDeg: 0 },
        { kind: "doctor_chair", fx: 0.65, fy: 0.62, rotDeg: 0 },
        { kind: "records_cabinet", fx: 0.88, fy: 0.2, rotDeg: 90 },
        { kind: "indoor_plant", fx: 0.12, fy: 0.82, rotDeg: 0 },
      ];
    case "classroom":
      return [
        { kind: "projector", fx: 0.5, fy: 0.1, rotDeg: 0 },
        { kind: "desk", fx: 0.3, fy: 0.4, rotDeg: 0 },
        { kind: "desk", fx: 0.68, fy: 0.4, rotDeg: 0 },
        { kind: "desk", fx: 0.3, fy: 0.75, rotDeg: 0 },
        { kind: "desk", fx: 0.68, fy: 0.75, rotDeg: 0 },
        { kind: "waiting_chair", fx: 0.3, fy: 0.58, rotDeg: 0 },
        { kind: "waiting_chair", fx: 0.68, fy: 0.92, rotDeg: 0 },
      ];
    case "cafe":
      return [
        { kind: "reception_counter", fx: 0.5, fy: 0.14, rotDeg: 0 },
        { kind: "cafe_table", fx: 0.25, fy: 0.55, rotDeg: 0 },
        { kind: "cafe_table", fx: 0.72, fy: 0.55, rotDeg: 0 },
        { kind: "cafe_table", fx: 0.25, fy: 0.86, rotDeg: 0 },
        { kind: "fridge", fx: 0.88, fy: 0.2, rotDeg: 90 },
        { kind: "indoor_plant", fx: 0.88, fy: 0.8, rotDeg: 0 },
      ];
    case "rehab":
      return [
        { kind: "exam_table", fx: 0.3, fy: 0.25, rotDeg: 0 },
        { kind: "exam_table", fx: 0.3, fy: 0.75, rotDeg: 0 },
        { kind: "wheelchair", fx: 0.78, fy: 0.5, rotDeg: 90 },
        { kind: "indoor_plant", fx: 0.85, fy: 0.18, rotDeg: 0 },
        ...maybe("doctor_chair", 0.6, 0.85, 0.5),
      ];
    case "kids":
      return [
        { kind: "exam_table", fx: 0.32, fy: 0.28, rotDeg: 0 },
        { kind: "doctor_chair", fx: 0.62, fy: 0.65, rotDeg: 0 },
        { kind: "waiting_chair", fx: 0.2, fy: 0.8, rotDeg: 0 },
        { kind: "waiting_chair", fx: 0.45, fy: 0.8, rotDeg: 0 },
        { kind: "indoor_plant", fx: 0.85, fy: 0.2, rotDeg: 0 },
      ];
    case "office": case "oncall":
      return [
        { kind: "desk", fx: 0.35, fy: 0.3, rotDeg: 0 },
        { kind: "doctor_chair", fx: 0.35, fy: 0.55, rotDeg: 0 },
        { kind: "records_cabinet", fx: 0.85, fy: 0.2, rotDeg: 90 },
        { kind: "indoor_plant", fx: 0.15, fy: 0.85, rotDeg: 0 },
        ...maybe("bed", 0.68, 0.82, 0.5),
      ];
    default: // consult, eye, ent, obgyn, ortho, psych, nutrition + fallback
      return [
        { kind: "exam_table", fx: 0.32, fy: 0.28, rotDeg: 0 },
        { kind: "doctor_chair", fx: 0.62, fy: 0.55, rotDeg: 0 },
        { kind: "records_cabinet", fx: 0.85, fy: 0.18, rotDeg: 90 },
        ...maybe("ecg_monitor", 0.15, 0.8, 0.45),
        ...maybe("indoor_plant", 0.12, 0.15, 0.55),
        ...maybe("bedside_table", 0.85, 0.82, 0.3),
      ];
  }
}

// -------------------------------------------------------------- placement
interface PxBox { x0: number; y0: number; x1: number; y1: number }
const overlaps = (a: PxBox, b: PxBox, pad = 0): boolean =>
  a.x0 - pad < b.x1 && a.x1 + pad > b.x0 && a.y0 - pad < b.y1 && a.y1 + pad > b.y0;

/** Doorway clearance zone (px): hole ±12px along wall, 34px into the room. */
function doorwayZonePx(room: ClinicRoom): PxBox {
  const dw = doorwayForRoom(room);
  const W = dw.widthPx / 2 + 12;
  const D = 34;
  const { x, y, w, h } = room.rect;
  if (dw.side === "bottom") return { x0: dw.cxPx - W, x1: dw.cxPx + W, y0: y + h - D, y1: y + h };
  if (dw.side === "left") return { x0: x, x1: x + D, y0: dw.cyPx - W, y1: dw.cyPx + W };
  return { x0: x + w - D, x1: x + w, y0: dw.cyPx - W, y1: dw.cyPx + W };
}

/** Central label zone (px): middle 46% x 38% of the rect. */
function labelZonePx(room: ClinicRoom): PxBox {
  const { x, y, w, h } = room.rect;
  const zw = w * 0.46, zh = h * 0.38;
  return { x0: x + (w - zw) / 2, x1: x + (w + zw) / 2, y0: y + (h - zh) / 2, y1: y + (h + zh) / 2 };
}

/** Perimeter candidate centres (rect fractions), rotated by room hash. */
function perimeterCandidates(roomId: string): [number, number][] {
  const base: [number, number][] = [
    [0.18, 0.16], [0.82, 0.16], [0.18, 0.84], [0.82, 0.84],
    [0.5, 0.13], [0.13, 0.5], [0.87, 0.5], [0.5, 0.87],
    [0.3, 0.13], [0.7, 0.13], [0.3, 0.87], [0.7, 0.87],
    [0.13, 0.3], [0.87, 0.3], [0.13, 0.7], [0.87, 0.7],
    [0.38, 0.14], [0.62, 0.14], [0.38, 0.86], [0.62, 0.86],
  ];
  const off = hashString(roomId) % base.length;
  return [...base.slice(off), ...base.slice(0, off)];
}

/** All indoor objects for one room, deterministic in room.id. */
export function buildFurnitureForRoom(room: ClinicRoom): FurnitureObject[] {
  const rng = seededRng(`furniture:${room.id}`);
  const kind = furnitureKindFor(room);
  const items = templateFor(kind, rng);
  const { x, y, w: rw, h: rh } = room.rect;
  const doorZone = doorwayZonePx(room);
  const labelZone = labelZonePx(room);
  const perim = perimeterCandidates(room.id);
  const placed: PxBox[] = [];
  const out: FurnitureObject[] = [];

  for (const item of items) {
    const def = FURNITURE_KINDS[item.kind];
    const effW = item.rotDeg === 90 ? def.d : def.w;
    const effD = item.rotDeg === 90 ? def.w : def.d;
    const wp = effW / S, dp = effD / S; // px footprint
    const margin = def.wallMount ? 2 : 4; // px inset from rect walls
    let chosen: PxBox | null = null;

    for (let attempt = 0; attempt < 48 && !chosen; attempt++) {
      let fx: number, fy: number;
      if (attempt === 0) {
        fx = item.fx; fy = item.fy;
      } else {
        const [px0, py0] = perim[(attempt - 1) % perim.length];
        const jx = (rng() - 0.5) * 0.1, jy = (rng() - 0.5) * 0.1;
        fx = px0 + jx; fy = py0 + jy;
      }
      const cxPx = x + fx * rw, cyPx = y + fy * rh;
      const boxPx: PxBox = { x0: cxPx - wp / 2, y0: cyPx - dp / 2, x1: cxPx + wp / 2, y1: cyPx + dp / 2 };
      // inside rect (inset margin), clear of door + label + other objects
      if (boxPx.x0 < x + margin || boxPx.y0 < y + margin || boxPx.x1 > x + rw - margin || boxPx.y1 > y + rh - margin) continue;
      if (overlaps(boxPx, doorZone, 2)) continue;
      if (overlaps(boxPx, labelZone, 2)) continue;
      if (placed.some((p) => overlaps(boxPx, p, 3))) continue;
      chosen = boxPx;
    }
    if (!chosen) continue; // optional item dropped; core items come first

    placed.push(chosen);
    const centrePx = { x: (chosen.x0 + chosen.x1) / 2, y: (chosen.y0 + chosen.y1) / 2 };
    const c = toWorld(centrePx.x, centrePx.y);
    out.push({
      kind: item.kind,
      roomId: room.id,
      cx: c.x, cz: c.z,
      w: def.w, d: def.d, h: def.h, y0: def.y0,
      rotDeg: item.rotDeg,
      colorTag: def.color,
      collider: def.collider,
      wallMount: def.wallMount,
    });
  }
  return out;
}

// ----------------------------------------------------------------- outdoor
function outdoorObject(
  kind: FurnitureKind, px: number, py: number, rotDeg: 0 | 90,
): FurnitureObject {
  const def = FURNITURE_KINDS[kind];
  const c = toWorld(px, py);
  return {
    kind, roomId: "outdoor",
    cx: c.x, cz: c.z,
    w: def.w, d: def.d, h: def.h, y0: def.y0,
    rotDeg, colorTag: def.color,
    collider: def.collider, wallMount: def.wallMount,
  };
}

/**
 * Minimal outdoor set, anchored to lane24 px geometry:
 *  - south forecourt road = entranceRects()[0] (x560 w275, y796..900):
 *    trees + street lights hug its edges, cars/motorcycles park on the
 *    flanking aprons (x<545 / x>850), stone benches by the steps.
 *  - ER yard = erYardRect() (x1180..1350, y452..542): ambulance + car.
 * Positions are fixed px anchors (no rng) so the yard never drifts.
 */
export function buildOutdoorFurniture(): FurnitureObject[] {
  const road = entranceRects()[0]; // {x:560,y:796,w:275,h:104}
  const er = erYardRect();
  const out: FurnitureObject[] = [];

  // Cây sân dọc đường vào chính (hai mép đường, ngoài lòng đường 560..835).
  // Hàng bắc (812) dời +18px nam: AABB 0.9m cũ z[18.75,19.65] chồng lane5
  // (z[17.7,19.4], px y782..816); ở 830 mép bắc = 821px, hở lane5 5px=0.25m.
  // HIDDEN26 round2: sau khi dời cây cổng (793,832)->(793,862), ảnh
  // walk-entry vẫn còn mảng xanh phải do cây bắc-đông (847,830) cách trục
  // nhìn spawn ~7.8m nhưng cao 3.2m lọt rìa phải khung ở yaw đông. Dời
  // riêng cây này xuống (847,862) cùng hàng dưới.
  // HIDDEN26 round3 (root): (847,862) trước đây xuất hiện hai lần chồng
  // khít thành một hộp; bỏ một bản trùng và hạ nốt (847,912) xuống 962 —
  // ở yaw spawn 85.5° cây 912 lệch trục ~32° nên mép tán vẫn lọt rìa phải
  // khung, ở 962 lệch ~44° thì ra ngoài khung. Hàng xe máy x908 không đổi.
  // HIDDEN27-EASTVIEW (round4, spawn 697,818 -> 1002,794, nửa HFOV 29.5°):
  // cây (847,862) lệch trục chỉ 20.8° (góc xấu nhất tới mép tán 16.9°) nên
  // vẫn che nửa phải khung. Hạ xuống (847,930): lệch 41.2°/mép 37.4° > 35°;
  // không chọn 910 vì sẽ chồng đèn đông mới (839,910) ở ngay trên — ở 930
  // mép bắc tán 921px hở mép nam đèn 912.5px 8.5px. Hàng x=847 nay đều
  // 930/962 (cách tâm 32px=1.6m, hở mép tán 14px), mép đông 856px hở hàng
  // xe máy x908 (mép tây 902px) 46px, ngoài lòng đường (<=835px) và nam
  // lane5 (<=816px) nên không lấn.
  for (const [px, py] of [
    [548, 830], [847, 930], [548, 862],
    [548, 912], [847, 962], [610, 962], [785, 962],
  ] as const) out.push(outdoorObject("tree_outdoor", px, py, 0));

  // Đèn đường hai bên đường vào + sân ER. Đèn bắc 816 dời +18px như cây
  // (AABB 0.25m cũ z[19.275,19.525] chồng lane5; ở 834 mép bắc 27.5px, hở 0.18m).
  // HIDDEN27-EASTVIEW: cột đông x=839 cũ py834/856 lệch trục spawn chỉ
  // 10.9°/19.5° nên cột vàng lọt giữa nửa phải khung walk-entry. Tách cột
  // đông khỏi cột tây (tây giữ nguyên 834/856/896): đèn 896 vốn lệch 33.3°
  // > nửa HFOV 29.5° nên đã ngoài khung, giữ nguyên; 834->910 (lệch 37.4°,
  // mép 36.3° > 35°) và 856->985 (54.1°) để giữ khoảng cách hàng hợp lý
  // theo thứ tự bắc->nam 896/910/985, không chồng cây (847,930)/(847,962)
  // (mép cách nhau >=8.5px) hay hàng xe máy x908 (hở >=60px theo trục x).
  for (const py of [834, 856, 896]) {
    out.push(outdoorObject("street_light", road.x - 4, py, 0));
  }
  for (const py of [896, 910, 985]) {
    out.push(outdoorObject("street_light", road.x + road.w + 4, py, 0));
  }
  out.push(outdoorObject("street_light", er.x + 8, er.y + 8, 0));
  out.push(outdoorObject("street_light", er.x + er.w - 8, er.y + er.h - 8, 0));

  // Bãi Nam (phía tây đường vào): 4 ô tô đỗ cạnh nhau, rot 0 (dài 4.2m
  // theo X, rộng 1.8m=36px theo Z). PERF/QA v99: kiểu cũ rot 90 xếp cách
  // 50px=2.5m theo Z trong khi xe dài 4.2m -> 4 hộp chồng lên nhau thành
  // một dải xám liền 11.7m (và hàng xe máy bên đông thành tấm đen lớn
  // chiếm 5.4% khung walk-spawn). Nay cách 44px=2.2m > 36px -> hở 8px,
  // x=470 (mép đông 512px) vẫn hở lòng đường (560px) 48px, py 862..994
  // nằm gọn trên apron (mép nam 1012px < 1060px).
  for (const py of [862, 906, 950, 994]) out.push(outdoorObject("car", 470, py, 0));
  // Xe máy bãi Nam (phía đông): 4 xe đỗ cạnh nhau, rot 0 (dài 2.0m=40px
  // theo X, rộng 0.6m=12px theo Z). v111: cách 20px -> 3 xe cuối chập
  // silhouette trong khung walk-spawn (đo pixel: dải đen liền 625..780px,
  // tâm xe 3 và 4 chồng nhau 13.4px; chiếu hình học cho -13.4px, khớp).
  // Nay cách 30px=1.5m và dời đông x908->940: body gap 12.5px, bóng chân
  // gap 16.7px (bóng đổ 0.513m/trục theo hướng đèn), xe cuối vẫn trong
  // khung (mép đông màn 832.3 < 843), mép tây 920px hở cây/đèn (mép
  // đông 856px) 64px, mép bắc 822px hở lane5 (816px) 6px, mép nam 924px
  // gọn trên apron (<1060px), vẫn ngoài sân ER (x>=1180px).
  // Gap `gap: 22` cũng không dùng: bóng chân 10.3px/trục > 8px hở.
  for (const py of [828, 858, 888, 918]) out.push(outdoorObject("motorcycle", 940, py, 0));

  // Ghế đá trước sảnh (hai bên bậc thềm x648..748, y836)
  out.push(outdoorObject("bench_stone", 612, 852, 0));
  out.push(outdoorObject("bench_stone", 783, 852, 0));

  // Bãi ER: xe cứu thương trước cổng ER + 1 ô tô đỗ cuối bãi.
  // HIDDEN26 round3 (REAL-WALK R1, cách làm gọn hơn dời nam er.y+62 vì
  // phương án đó chồng 24x36px lên xe con): tâm xe cũ er.x+62 có mép tây
  // x=1190px lọt vùng lọc collider quanh spawn ER (1188,484) ±0.35m
  // (x tới 1195px) nên collider bị lọc hết và người đi bộ xuyên thân xe.
  // Dịch xe sang đông 10px (er.x+72): mép tây 1200px, hở vùng lọc 5px
  // (0.25m) và hở tâm spawn 0.6m > bán kính 0.3m nên không kẹt spawn;
  // AABB y460..500 chỉ chạm mép bắc xe con (y498..) 2px theo trục Z.
  out.push(outdoorObject("ambulance", er.x + 72, er.y + 28, 0));
  out.push(outdoorObject("car", er.x + 132, er.y + 64, 0));
  // HIDDEN27-ER (root, ảnh 20-er-entry/after-w): cây cũ (er.x+14,er.y+78)
  // = (1194,530) nằm đúng trục spawn ER (1188,484) -> erCorner (1188,542):
  // AABB x1185..1203 chồng dải người chơi x1179..1197 (bán kính 0.3m=6px)
  // nên đi W nam bị chặn ở mép bắc cây y521 sau ~1.85m và tán 3.2m che
  // gần hết khung. Dời cây sang đông xuống góc (1300,534): tâm cách
  // trục x1188 là 112px=5.6m, AABB x1291..1309 hở trục người chơi 94px;
  // vẫn trong sân ER (x<=1350,y<=542), mép tây 1291 hở xe con (mép đông
  // 1354, mép tây 1270) theo trục x có chồng nhẹ 18px nhưng trục z lệch:
  // cây y525..543 vs xe y498..534 chồng z 9px ở dải x1291..1309 — xe là
  // vật đỗ, cây sau xe không chắn lối đi bộ trục x1188 lẫn lối vòng sân.
  out.push(outdoorObject("tree_outdoor", 1300, er.y + er.h - 8, 0));

  // Cây + đèn ở cổng chính (điểm neo ENTRANCE_POINT 697,818).
  // Cây cổng (py814, AABB z[18.85,19.75]) dời +18px như hàng bắc ở trên.
  // HIDDEN26-QA-FIX: cây đông cũ (793,832) chỉ cách trục spawn ~4.8m và
  // cao 3.2m nên che nửa phải khung walk-entry; dời xuống nam (793,862)
  // cùng hàng cây mép đường (trục nhìn spawn hướng đông dọc lane5, cây
  // nay ra sau lưng người chơi, không lấn lòng đường 560..835).
  // HIDDEN27-EASTVIEW: ở (793,862) cây vẫn lệch trục 29.1° (mép tán
  // 22.9°) nên rìa tán còn lọt nửa HFOV 29.5°. Hạ tiếp xuống (793,912)
  // cùng hàng với cây tây (548,912): lệch 48.9°/mép 43.5°, mép bắc 903px
  // đã nam lòng đường (y<=900) lẫn lane5, mép đông 802px ở trong x<=835
  // nhưng không chồng đèn (839,910) (hở 34.5px theo x) hay cây (847,930).
  out.push(outdoorObject("tree_outdoor", ENTRANCE_POINT.x - 96, ENTRANCE_POINT.y + 14, 0));
  out.push(outdoorObject("tree_outdoor", ENTRANCE_POINT.x + 96, ENTRANCE_POINT.y + 94, 0));
  out.push(outdoorObject("street_light", ER_ENTRANCE_POINT.x + 6, ER_ENTRANCE_POINT.y - 20, 0));

  return out;
}

// ------------------------------------------------------------ whole scene
/** Indoor (all rooms, input order) + outdoor objects. */
export function buildAllFurniture(rooms: ClinicRoom[]): FurnitureObject[] {
  const out: FurnitureObject[] = [];
  for (const r of rooms) out.push(...buildFurnitureForRoom(r));
  out.push(...buildOutdoorFurniture());
  return out;
}

/**
 * Rot-aware AABB of one object (matches sceneSpec's AABB shape) so root
 * can merge furniture colliders with wall colliders from buildColliders.
 * Non-collider objects return null.
 */
export function furnitureAABB(o: FurnitureObject): AABB | null {
  if (!o.collider) return null;
  const w = o.rotDeg === 90 ? o.d : o.w;
  const d = o.rotDeg === 90 ? o.w : o.d;
  return {
    minX: o.cx - w / 2, maxX: o.cx + w / 2,
    minZ: o.cz - d / 2, maxZ: o.cz + d / 2,
    tag: `furniture:${o.kind}:${o.roomId}`,
  };
}

export function furnitureColliders(objects: FurnitureObject[]): AABB[] {
  const out: AABB[] = [];
  for (const o of objects) {
    const a = furnitureAABB(o);
    if (a) out.push(a);
  }
  return out;
}
