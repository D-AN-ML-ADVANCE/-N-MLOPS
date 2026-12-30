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
 * Open halls use fixed fixtures and route clearances instead of room templates.
 */

import {
  ER_ENTRANCE_POINT,
  type ClinicRoom,
} from "@/lib/clinic2d-data";
import {
  S,
  toWorld,
  doorwayForRoom,
  erYardRect,
  furnitureKindFor,
  GARDENS,
  type AABB,
} from "./sceneSpec";

// ------------------------------------------------------------------- kinds
export type FurnitureKind =
  | "personal_locker" | "checkin" | "ticket" | "queue" | "seat_bank" | "calls" | "gate_post" | "gate_beam"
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
  /** Base height (m). Projector and overhead gate beam differ (ceiling-mounted). */
  y0: number;
}

/** Catalogue: w/d/h = metres. Colour tags mirror the 2D SVG palette. */
export const FURNITURE_KINDS: Record<FurnitureKind, FurnitureKindDef> = {
  personal_locker: { labelVi: "Tủ đồ cá nhân", color: "#147a86", w: .84, d: .54, h: 1.8, collider: true, wallMount: false, y0: 0 },
  checkin: { labelVi: "Quầy đăng ký", color: "#147a86", w: 1.9, d: 1.55, h: 1.45, collider: true, wallMount: false, y0: 0 },
  ticket: { labelVi: "Máy lấy số", color: "#147a86", w: 0.76, d: 0.56, h: 1.86, collider: true, wallMount: false, y0: 0 },
  queue: { labelVi: "Dây phân luồng", color: "#147a86", w: 0.32, d: 3.2, h: 0.98, collider: true, wallMount: false, y0: 0 },
  seat_bank: { labelVi: "Ghế chờ liên kết", color: "#147a86", w: 3.6, d: 0.6, h: 0.87, collider: true, wallMount: false, y0: 0 },
  calls: { labelVi: "Bảng gọi số", color: "#147a86", w: 2.2, d: 0.48, h: 2.45, collider: true, wallMount: false, y0: 0 },
  gate_post: { labelVi: "Trụ cổng", color: "#147a86", w: 0.6, d: 0.8, h: 3.3, collider: true, wallMount: false, y0: 0 },
  gate_beam: { labelVi: "Dầm cổng", color: "#147a86", w: 8.3, d: 0.8, h: 3.7, collider: false, wallMount: false, y0: 3.3 },
  bed:             { labelVi: "Giường bệnh",        color: "#e2e8f0", w: 2.0, d: 0.95, h: 0.55, collider: true,  wallMount: false, y0: 0 },
  bedside_table:   { labelVi: "Bàn đầu giường",     color: "#c89160", w: 0.45, d: 0.4,  h: 0.6,  collider: true,  wallMount: false, y0: 0 },
  exam_table:      { labelVi: "Bàn khám / bàn mổ",  color: "#f8fafc", w: 1.9, d: 0.65, h: 0.75, collider: true,  wallMount: false, y0: 0 },
  doctor_chair:    { labelVi: "Ghế bác sĩ",         color: "#334155", w: 0.55, d: 0.55, h: 0.95, collider: false, wallMount: false, y0: 0 },
  waiting_chair:   { labelVi: "Ghế chờ",            color: "#278395", w: 0.55, d: 0.5,  h: 0.8,  collider: false, wallMount: false, y0: 0 },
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
  desk:            { labelVi: "Bàn làm việc / bàn học", color: "#c89160", w: 1.3, d: 0.65, h: 0.75, collider: true, wallMount: false, y0: 0 },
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
  garden?: number;
  station?: number;
  // Numbered pair outside a consulting room, never a patient assignment.
  doorSeat?: 1 | 2;
  kind: FurnitureKind;
  /** Room id, or "outdoor" for yard/street objects. */
  roomId: string;
  cx: number; cz: number; // world centre, m
  w: number; d: number; // footprint at rotDeg=0, m
  h: number; // height (or top height for projector), m
  y0: number; // base height, m (0 for floor fixtures)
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
  const fixtures: FurnitureObject[] = [];
  function place(kind: FurnitureKind, x: number, y: number, station?: number) {
    fixtures.push({ ...fixedObject(kind, x, y, 0), roomId: room.id, station });
  }
  switch (room.id) {
    case "p203":
      // Desk depth includes the operator's chair on the north side.
      [881, 919, 957, 995].forEach((x, i) => place("checkin", x, 843, i + 1));
      for (const x of [862, 900, 938, 976, 1014]) place("queue", x, 918);
      place("personal_locker", 815, 839, 1);
      for (const x of [798, 831]) place("ticket", x, 884);
      return fixtures;
    case "p303":
      // Two banks flank a 2.9 m centre aisle with space for wheelchairs.
      [300, 430].forEach((x, i) => {
        place("calls", x, 828, i + 1);
        for (const y of [856, 895, 934]) place("seat_bank", x, y);
      });
      return fixtures;
    case "p404":
      for (const y of [856, 1016]) {
        for (const x of [558, 712]) place("gate_post", x, y);
        place("gate_beam", 635, y);
      }
      return fixtures;
  }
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
    let rotDeg = item.rotDeg;
    const fits = (box: PxBox) =>
      box.x0 >= x + margin && box.y0 >= y + margin &&
      box.x1 <= x + rw - margin && box.y1 <= y + rh - margin &&
      !overlaps(box, doorZone, 2) && !overlaps(box, labelZone, 2) &&
      !placed.some(p => overlaps(box, p, 3));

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
      if (fits(boxPx)) chosen = boxPx;
    }
    // A narrow room can miss all sampled positions. Try flush against free
    // wall edges, turning desks and cabinets to follow the wall if needed.
    const canTurn = item.kind === "desk" || item.kind === "records_cabinet";
    for (let turn = 0; !chosen && turn <= Number(canTurn); turn++) {
      const w = turn ? dp : wp, h = turn ? wp : dp;
      const xs = [x + margin, x + rw - margin - w, ...placed.flatMap(p => [p.x1 + 3, p.x0 - 3 - w])];
      const ys = [y + margin, y + rh - margin - h, ...placed.flatMap(p => [p.y1 + 3, p.y0 - 3 - h])];
      for (const x0 of xs) {
        for (const y0 of ys) {
          const box = { x0, y0, x1: x0 + w, y1: y0 + h };
          if (!fits(box)) continue;
          chosen = box;
          if (turn) rotDeg = item.rotDeg === 90 ? 0 : 90;
          break;
        }
        if (chosen) break;
      }
    }
    if (!chosen) continue;

    placed.push(chosen);
    const centrePx = { x: (chosen.x0 + chosen.x1) / 2, y: (chosen.y0 + chosen.y1) / 2 };
    const c = toWorld(centrePx.x, centrePx.y);
    out.push({
      kind: item.kind,
      roomId: room.id,
      cx: c.x, cz: c.z,
      w: def.w, d: def.d, h: def.h, y0: def.y0,
      rotDeg,
      colorTag: def.color,
      collider: def.collider,
      wallMount: def.wallMount,
    });
  }
  return out;
}

// ----------------------------------------------------------------- outdoor
function fixedObject(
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

export function buildOutdoorFurniture(): FurnitureObject[] {
  const er = erYardRect();
  const out: FurnitureObject[] = [];
  GARDENS.forEach(({ x, y }, index) => {
    for (const dx of [20, 60]) {
      out.push({ ...fixedObject("bench_stone", x + dx, y + 56, 0), garden: index + 1 });
    }
  });
  for (const y of [852, 902, 952, 1002]) {
    out.push(fixedObject("car", 105, y, 0), fixedObject("motorcycle", 1130, y, 0));
  }
  for (const x of [180, 1080]) {
    for (const y of [842, 906, 1034]) out.push(fixedObject("tree_outdoor", x, y, 0));
    for (const y of [874, 938]) out.push(fixedObject("street_light", x, y, 0));
    out.push(fixedObject("bench_stone", x, 1008, 0));
  }
  out.push(fixedObject("street_light", er.x + 8, er.y + 8, 0));
  out.push(fixedObject("street_light", er.x + er.w - 8, er.y + er.h - 8, 0));

  // Bãi ER: xe cứu thương trước cổng ER + 1 ô tô đỗ cuối bãi.
  // HIDDEN26 round3 (REAL-WALK R1, cách làm gọn hơn dời nam er.y+62 vì
  // phương án đó chồng 24x36px lên xe con): tâm xe cũ er.x+62 có mép tây
  // x=1190px lọt vùng lọc collider quanh spawn ER (1188,484) ±0.35m
  // (x tới 1195px) nên collider bị lọc hết và người đi bộ xuyên thân xe.
  // Dịch xe sang đông 10px (er.x+72): mép tây 1200px, hở vùng lọc 5px
  // (0.25m) và hở tâm spawn 0.6m > bán kính 0.3m nên không kẹt spawn;
  // AABB y460..500 chỉ chạm mép bắc xe con (y498..) 2px theo trục Z.
  out.push(fixedObject("ambulance", er.x + 72, er.y + 28, 0));
  out.push(fixedObject("car", er.x + 132, er.y + 64, 0));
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
  out.push(fixedObject("tree_outdoor", 1300, er.y + er.h - 8, 0));

  out.push(fixedObject("street_light", ER_ENTRANCE_POINT.x + 6, ER_ENTRANCE_POINT.y - 20, 0));

  return out;
}

// ------------------------------------------------------------ whole scene
/** Indoor (all rooms, input order) + outdoor objects. */
export function buildAllFurniture(rooms: ClinicRoom[]): FurnitureObject[] {
  const out: FurnitureObject[] = [];
  for (const r of rooms) {
    out.push(...buildFurnitureForRoom(r));
    out.push(...doorSeats(r));
  }
  out.push(...buildOutdoorFurniture());
  return out;
}

export function doorSeats(r: ClinicRoom): FurnitureObject[] {
    const out: FurnitureObject[]=[];
    if(['p203','p303','p404'].includes(r.id)) return out;
    const {center,inward}=doorwayForRoom(r);
    for(const doorSeat of [1,2] as const){
      const along=doorSeat===1?1.03:1.65;
      out.push({...fixedObject('waiting_chair',0,0,inward.x?90:0),
        roomId:r.id,doorSeat,station:doorSeat,collider:true,w:.55,d:.275,h:.88,
        cx:center.x-inward.x*.202+(inward.x?0:along),
        cz:center.z-inward.y*.202+(inward.x?along:0)});
    }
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
