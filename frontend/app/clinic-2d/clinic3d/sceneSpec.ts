/**
 * sceneSpec.ts — Scene builder for Clinic 2D -> 3D.
 *
 * Live scene spec for ClinicScene. No `three` import:
 * this file only exports buildSceneSpec + pure helpers/constants,
 * producing a renderer-agnostic SceneSpec (plain data: boxes, floors,
 * instances, sprites, colliders). The real renderer is written in
 * ClinicScene.tsx (new THREE.WebGLRenderer, mergeGeometries,
 * consumes buildSceneSpec).
 *
 *   import { buildSceneSpec } from "./sceneSpec";
 *   const spec = buildSceneSpec({ rooms: CLINIC_ROOMS, routePointsPx: route?.points });
 *   // ClinicScene.tsx builds THREE.Group from spec.
 *
 * INTEGRATION SURFACE FOR ROOT (exports in this file):
 *   Constants : S, WALL_H, WALL_T, DOOR_W_PX, DOOR_H_M, EYE_H
 *   Mapping   : toWorld(px, py, y?), rectToWorld(rect)
 *   Doors     : doorwayForRoom(room)         // doorway ON THE WALL EDGE (visual)
 *   Walls     : wallBoxesForRoom(room), buildWallsByCategory(rooms)
 *   Floors    : corridorRects()              // 6 lanes + 2 spines (px rects)
 *               buildFloors(rooms)           // room floors by category + corridor/outdoor
 *   Entrances : entranceRects(), erYardRect()
 *   Furniture : furnitureKindFor(room), furnitureBoxesForRoom(room), buildFurnitureByKind(rooms)
 *   Labels    : labelSpecForRoom(room)       // canvas-sprite spec (code + <=2 lines)
 *   Route     : routeRibbon(pointsPx), routeMarkers(pointsPx, doorPx)
 *   Collision : buildColliders(rooms), resolveMove(pos, dx, dz, radius, colliders)
 *   Whole     : buildSceneSpec(input)
 *   Renderer  : none here (historical draft createThreeRenderer/applySceneSpec/
 *               SceneRenderer do NOT exist; see ClinicScene.tsx for the real one)
 *
 * COORDINATES (from GEOMETRY.md §4.1):
 *   worldX = (px - FLOOR_W/2) * S      east = +X
 *   worldZ = (py - FLOOR_H/2) * S      south = +Z (py grows southward in SVG)
 *   worldY = up, metres.  S = 0.05 m/px (NOT the data file's PX_TO_M=0.18,
 *   which is only for walked-minutes text and must stay untouched there).
 *
 * KEY RULE (GEOMETRY.md §1.3/§5.3): room.door is a ROUTE waypoint, 6-12px OFF
 * the wall. The physical doorway is always derived from the rect edge
 * (doorwayForRoom). Never drill the hole at room.door.
 */

import {
  FLOOR_W, FLOOR_H, isForecourt, METRES_PER_UNIT, ROW_Y, ROOM_H, ROOM_W, COL_X, AISLE_H, EAST_X, ENTRANCE_POINT, ER_ENTRANCE_POINT, ROOM_FURNITURE,
  type ClinicRoom, type ClinicCategory, type ClinicFurniture,
} from "@/lib/clinic2d-data";
import { roomLabelLinesFor } from "@/lib/clinic2d-i18n";

// ---------------------------------------------------------------- constants
export const GARDENS = [{ x: 532, y: 186 }, { x: 657, y: 438 }] as const;
const liftCourt = { x: 532, y: 312, w: ROOM_W, h: ROOM_H };
// The scene, foliage and collision geometry share these exact planter footprints.
export const exteriorBeds = [
  ...[-74, 1240].flatMap(x => [12, 212, 566, 766].map(y => ({ x, y, w: 34, h: 144 }))),
  ...[10, 204, 398, 842, 1036].map(x => ({ x, y: -48, w: 150, h: 32 })),
  ...[570, 658].map(x => ({ x, y: 1005, w: 42, h: 23 })),
];
export const hedges = GARDENS.flatMap(({ x, y }) => [4, 54].map(dx => ({
  x: x + dx, y: y + 5, w: 22, h: 36, side: dx === 4 ? 1 : -1,
})));

export const S = METRES_PER_UNIT; // metres per SVG px in 3D
export const WALL_H = 3.2;
export const WALL_T = 0.12; // wall thickness, m
export const DOOR_W_PX = 18; // doorway width in SVG px (furnDoor leaf)
export const DOOR_H_M = 2.1;
export const EYE_H = 1.6;

// Category colours: copied from CAT_STYLE in Clinic2DClient.tsx (fill/stroke).
export const CAT_COLORS: Record<ClinicCategory, string> = {
  kham: "#dcfce7", canlam: "#dbeafe", capcuu: "#fee2e2",
  dichvu: "#fef3c7", hanhchinh: "#e2e8f0", daotao: "#ede9fe",
};
export const WALL_COLOR = "#fffaf1";
// Slate corridors separate the pale room floors from the concrete slab.
export const FLOOR_COLOR = "#dbe3ee";
export const CORRIDOR_COLOR = "#7e93ad";
export const OUTDOOR_COLOR = "#94b99b";
export const ER_YARD_COLOR = "#fecaca";

// ------------------------------------------------------------ basic mapping
export interface Pt3 { x: number; y: number; z: number }
export interface PxRect { x: number; y: number; w: number; h: number }
export interface WorldRect { cx: number; cz: number; w: number; d: number }

export function toWorld(px: number, py: number, y = 0): Pt3 {
  return { x: (px - FLOOR_W / 2) * S, y, z: (py - FLOOR_H / 2) * S };
}

/** World centre+size of a px rect. Safe for rects partly outside the floor
 *  (e.g. the ER yard pushed east of x=1180, entrance apron). */
export function rectToWorld(r: PxRect): WorldRect {
  const c = toWorld(r.x + r.w / 2, r.y + r.h / 2);
  return { cx: c.x, cz: c.z, w: r.w * S, d: r.h * S };
}

// ------------------------------------------------------------------- boxes
/** One axis-aligned box in world metres. The unit every mesh/collider uses. */
export interface BoxSpec {
  cx: number; cz: number; // centre on floor plane
  w: number; d: number; // size X / Z, m
  h: number; // height, m
  y0: number; // base height, m (0 = floor)
  color: string;
  tag: string; // e.g. `wall:p101`, `furniture:bed:p601`, `floor:lane0`
}
export const box = (cx: number, cz: number, w: number, d: number, h: number, color: string, tag: string, y0 = 0): BoxSpec =>
  ({ cx, cz, w, d, h, y0, color, tag });

// ------------------------------------------------------------------ doorway
export type WallSide = "bottom" | "right" | "left"; // main=bottom, west=right, east=left
export interface Doorway {
  side: WallSide;
  /** Centre of the hole, ON the wall line (px), from rect edge — not room.door. */
  cxPx: number; cyPx: number;
  widthPx: number; heightM: number;
  /** World centre of the hole. */
  center: Pt3;
  /** Direction into the room (unit, px space) — for leaf hinge / label offset. */
  inward: { x: number; y: number };
  /** Route waypoint (room.door): kept ONLY for waypoint graph + route ribbon end. */
  routeDoorPx: { x: number; y: number };
}

export function doorwayForRoom(room: ClinicRoom): Doorway {
  const { x, y, w, h } = room.rect;
  const d = DOOR_W_PX;
  if (room.zone === "west") {
    return { side: "right", cxPx: x + w, cyPx: y + h / 2, widthPx: d, heightM: DOOR_H_M,
      center: toWorld(x + w, y + h / 2), inward: { x: -1, y: 0 }, routeDoorPx: room.door };
  }
  if (room.zone === "east") {
    return { side: "left", cxPx: x, cyPx: y + h / 2, widthPx: d, heightM: DOOR_H_M,
      center: toWorld(x, y + h / 2), inward: { x: 1, y: 0 }, routeDoorPx: room.door };
  }
  return { side: "bottom", cxPx: x + w / 2, cyPx: y + h, widthPx: d, heightM: DOOR_H_M,
    center: toWorld(x + w / 2, y + h), inward: { x: 0, y: -1 }, routeDoorPx: room.door };
}

const finishes = new Map([
  ["p303", "#e6cfad"], ["p404", "#eeeae0"], ["p203", "#bddbd7"],
]);
export const roomFinish = (room: ClinicRoom) => finishes.get(room.id) ?? CAT_COLORS[room.category];

/**
 * Wall boxes around one room rect, with the doorway hole cut into the door
 * wall (two segments + lintel above DOOR_H_M). 5 boxes/room typical
 * (door wall = 3), 4 when doorway computation is skipped.
 */
export function wallBoxesForRoom(room: ClinicRoom): BoxSpec[] {
  if (isForecourt(room.id)) return [];
  const { x, y, w, h } = room.rect;
  const t = WALL_T;
  const dw = doorwayForRoom(room);
  const color = WALL_COLOR;
  const tag = `wall:${room.id}`;
  const out: BoxSpec[] = [];

  const hWall = (py: number, x0: number, x1: number, y0: number, hh: number, suffix: string) => {
    if (x1 - x0 <= 0) return;
    const c = toWorld((x0 + x1) / 2, py);
    out.push(box(c.x, c.z, (x1 - x0) * S + t, t, hh, color, `${tag}:${suffix}`, y0));
  };
  const vWall = (px: number, y0p: number, y1p: number, y0: number, hh: number, suffix: string) => {
    if (y1p - y0p <= 0) return;
    const c = toWorld(px, (y0p + y1p) / 2);
    out.push(box(c.x, c.z, t, (y1p - y0p) * S + t, hh, color, `${tag}:${suffix}`, y0));
  };
  // Split the door wall around the hole; other walls stay whole.
  const doorRow = (vertical: boolean) => {
    const a0 = vertical ? y : x, a1 = vertical ? y + h : x + w;
    const c = vertical ? dw.cyPx : dw.cxPx;
    const lo = c - dw.widthPx / 2, hi = c + dw.widthPx / 2;
    if (vertical) { vWall(dw.cxPx, a0, lo, 0, WALL_H, "door-a"); vWall(dw.cxPx, hi, a1, 0, WALL_H, "door-b"); }
    else { hWall(dw.cyPx, a0, lo, 0, WALL_H, "door-a"); hWall(dw.cyPx, hi, a1, 0, WALL_H, "door-b"); }
    // Lintel above the hole.
    if (vertical) vWall(dw.cxPx, lo, hi, dw.heightM, WALL_H - dw.heightM, "lintel");
    else hWall(dw.cyPx, lo, hi, dw.heightM, WALL_H - dw.heightM, "lintel");
  };

  if (dw.side === "bottom") {
    hWall(y, x, x + w, 0, WALL_H, "top");
    doorRow(false);
    vWall(x, y, y + h, 0, WALL_H, "left");
    vWall(x + w, y, y + h, 0, WALL_H, "right");
  } else if (dw.side === "right") {
    doorRow(true);
    hWall(y, x, x + w, 0, WALL_H, "top");
    hWall(y + h, x, x + w, 0, WALL_H, "bottom");
    vWall(x, y, y + h, 0, WALL_H, "left");
  } else {
    doorRow(true);
    hWall(y, x, x + w, 0, WALL_H, "top");
    hWall(y + h, x, x + w, 0, WALL_H, "bottom");
    vWall(x + w, y, y + h, 0, WALL_H, "right");
  }
  return out;
}

/** Walls merged-by-category: one entry per category (root merges each list
 *  into few BufferGeometries / one material). Wall colour stays WALL_COLOR;
 *  category colour is carried on the floor (see buildFloors). */
export function buildWallsByCategory(rooms: ClinicRoom[]): Record<ClinicCategory, BoxSpec[]> {
  const out: Record<ClinicCategory, BoxSpec[]> = {
    kham: [], canlam: [], capcuu: [], dichvu: [], hanhchinh: [], daotao: [],
  };
  for (const r of rooms) out[r.category].push(...wallBoxesForRoom(r));
  return out;
}

// ------------------------------------------------------------------- floors
/** Shared geometry keeps horizontal lanes and seven cross-aisles clear of walls. */
export function corridorRects(): { lanes: PxRect[]; spines: PxRect[] } {
  const lanes = ROW_Y.map(ry => ({ x: 20, y: ry + ROOM_H, w: 1160, h: AISLE_H }));
  const spines = ROW_Y.flatMap(y => [...COL_X,EAST_X].map((end,i) => {
    const x = i===0 ? 200 : COL_X[i-1]+ROOM_W;
    return {x,y,w:end-x,h:ROOM_H};
  }));
  return { lanes, spines };
}

/** Continuous stone apron under the open halls and approach. */
export function entranceRects(): PxRect[] {
  return [{ x: 210, y: 816, w: 845, h: 228 }, { x: 555, y: 1044, w: 160, h: FLOOR_H - 1044 }];
}

/** ER ambulance yard. GEOMETRY.md §5.5: the SVG rect (1012,458,178x74) overlaps
 *  p604; the 3D yard therefore starts at the east rooms' right edge (x=1180)
 *  and extends OUTSIDE FLOOR_W. Walkable link: erCorner (1188,542) is inside
 *  this yard's south-west corner region. The north extension accommodates
 *  three ambulance bays between the east planters (y=356..566). */
export function erYardRect(): PxRect {
  return { x: 1180, y: 390, w: 170, h: 160 };
}

export interface FloorSets {
  byCategory: Record<ClinicCategory, BoxSpec[]>;
  corridor: BoxSpec[];
  outdoor: BoxSpec[];
}

/** Flat floor boxes (h=0.045) — room floors tinted by category, corridor white,
 *  outdoor apron + entrance/ER aprons. Root merges each list. */
export function buildFloors(rooms: ClinicRoom[]): FloorSets {
  const byCategory: Record<ClinicCategory, BoxSpec[]> = {
    kham: [], canlam: [], capcuu: [], dichvu: [], hanhchinh: [], daotao: [],
  };
  for (const r of rooms) {
    const w = rectToWorld(r.rect);
    byCategory[r.category].push(box(w.cx, w.cz, w.w, w.d, 0.045, roomFinish(r), `floor:${r.id}`));
  }
  const { lanes, spines } = corridorRects();
  const corridor = [...lanes, ...spines].map((r, i) => {
    const w = rectToWorld(r);
    return box(w.cx, w.cz, w.w, w.d, 0.05, CORRIDOR_COLOR, `corridor:${i}`);
  });
  const outdoor: BoxSpec[] = [];
  const apron = rectToWorld({ x: -300, y: -200, w: 1800, h: FLOOR_H + 300 });
  outdoor.push(box(apron.cx, apron.cz, apron.w, apron.d, 0.02, OUTDOOR_COLOR, "outdoor:apron"));
  const slab = rectToWorld({ x: 10, y: 40, w: 1180, h: 756 });
  outdoor.push(box(slab.cx, slab.cz, slab.w, slab.d, 0.03, FLOOR_COLOR, "outdoor:slab"));
  // Perimeter paths and low planting leave both approaches clear.
  const landscape = (x: number, y: number, w: number, h: number, height: number, color: string) => {
    const r = rectToWorld({ x, y, w, h });
    outdoor.push(box(r.cx, r.cz, r.w, r.d, height, color, "outdoor:landscape"));
  };
  const paving = "#d5cfc1";
  landscape(-32, -2, 1264, 42, 0.035, paving);
  landscape(-32, 40, 42, 756, 0.035, paving);
  landscape(1190, 40, 42, 756, 0.035, paving);
  landscape(-32, 796, 1264, 42, 0.035, paving);

  for (const {x, y, w, h} of exteriorBeds) {
    landscape(x, y, w, h, .24, "#bfa88a");
    landscape(x + 1, y + 1, w - 2, h - 2, .29, "#f0e4ce");
    landscape(x + 3, y + 3, w - 6, h - 6, .30, "#655649");
  }
  landscape(liftCourt.x, liftCourt.y, ROOM_W, ROOM_H, 0.04, paving);
  for (const { x, y } of GARDENS) {
    landscape(x, y, ROOM_W, ROOM_H, 0.04, paving);
    landscape(x + 2, y + 2, ROOM_W - 4, 44, 0.05, "#91b987");
    for (const dy of [3, 18, 33]) landscape(x + 28, y + dy, 24, 13, 0.055, paving);
  }
  for (const { x, y, w, h } of hedges) {
    landscape(x, y, w, h, .39, "#ab724a");
    landscape(x + 1, y + 1, w - 2, h - 2, .44, "#f1ddbd");
    landscape(x + 2, y + 2, w - 4, h - 4, .45, "#5a4838");
  }
  // Stone crosswalk and brass inlays stay below the 0.06 m ribbon.
  landscape(235, 963, 800, 36, 0.052, "#f3f1e9");
  landscape(615, 816, 40, FLOOR_H - 816, 0.054, "#f3f1e9");
  for (const y of [961, 999]) landscape(235, y, 800, 2, 0.051, "#b08753");
  for (const x of [613, 655]) {
    landscape(x, 816, 2, 145, 0.051, "#b08753");
    landscape(x, 1001, 2, FLOOR_H - 1001, 0.051, "#b08753");
  }
  // Narrow slatted eaves along the back of the side halls only.
  for (const room of rooms) {
    if (!isForecourt(room.id)) continue;
    const { x, y, w } = room.rect;
    for (let dx = 20; dx < w; dx += 20) landscape(x + dx, y, 0.6, 140, 0.048, "#acb8b5");
    if (room.id === "p404") continue;
    for (const px of [x + 3, x + w - 9]) landscape(px, y + 3, 6, 6, 3.1, "#37636a");
    for (const dy of [1, 6, 11]) {
      const beam = rectToWorld({ x, y: y + dy, w, h: 3 });
      outdoor.push(box(beam.cx, beam.cz, beam.w, beam.d, 0.14, "#b78757", "outdoor:eave", 3.1));
    }
  }
  for (const r of entranceRects()) {
    const w = rectToWorld(r);
    outdoor.push(box(w.cx, w.cz, w.w, w.d, 0.04, "#a7b6b5", "outdoor:entrance"));
  }
  const er = rectToWorld(erYardRect());
  outdoor.push(box(er.cx, er.cz, er.w, er.d, 0.05, ER_YARD_COLOR, "outdoor:er-yard"));
  return { byCategory, corridor, outdoor };
}

// --------------------------------------------------------------- furniture
/** Same resolution as `furnitureFor` in Clinic2DClient.tsx. */
export function furnitureKindFor(room: ClinicRoom): ClinicFurniture {
  const custom = ROOM_FURNITURE[room.id];
  if (custom) return custom;
  switch (room.category) {
    case "capcuu": return "surgery";
    case "canlam": return "lab";
    case "daotao": return "classroom";
    case "dichvu": return "retail";
    case "hanhchinh": return "info";
    default: return "consult";
  }
}

/** Minimal low-poly stand-in per kind: 1-3 boxes placed RELATIVE to the room
 *  rect (fractions), so furniture scales with west 180px rooms too.
 *  `solid:true` boxes also become colliders. Colours are flat facets. */
interface FurnPiece { fx: number; fy: number; fw: number; fh: number; hM: number; color: string; solid?: boolean }
const FURN_COLORS = {
  desk: "#ffffff", bed: "#ffffff", blanket: "#38bdf8", metal: "#94a3b8",
  dark: "#334155", accent: "#0ea5e9", red: "#dc2626", wood: "#b45309", green: "#22c55e",
} as const;
function furniturePieces(kind: ClinicFurniture): FurnPiece[] {
  switch (kind) {
    case "bed": case "emergency": case "ortho": case "obgyn":
      return [
        { fx: 0.08, fy: 0.62, fw: 0.62, fh: 0.16, hM: 0.55, color: FURN_COLORS.bed, solid: true },
        { fx: 0.08, fy: 0.62, fw: 0.16, fh: 0.16, hM: 0.62, color: FURN_COLORS.blanket },
        { fx: 0.82, fy: 0.6, fw: 0.14, fh: 0.2, hM: 0.9, color: FURN_COLORS.metal },
      ];
    case "surgery":
      return [
        { fx: 0.32, fy: 0.55, fw: 0.36, fh: 0.16, hM: 0.85, color: FURN_COLORS.metal, solid: true },
        { fx: 0.08, fy: 0.2, fw: 0.16, fh: 0.12, hM: 1.3, color: FURN_COLORS.dark },
      ];
    case "lab": case "bloodbank": case "sterile": case "blood": case "vaccination":
      return [
        { fx: 0.06, fy: 0.66, fw: 0.66, fh: 0.14, hM: 0.9, color: FURN_COLORS.desk, solid: true },
        { fx: 0.8, fy: 0.62, fw: 0.14, fh: 0.28, hM: 1.8, color: FURN_COLORS.metal },
      ];
    case "imaging": case "echo": case "endo":
      return [
        { fx: 0.06, fy: 0.66, fw: 0.4, fh: 0.15, hM: 0.7, color: FURN_COLORS.desk, solid: true },
        { fx: 0.78, fy: 0.6, fw: 0.16, fh: 0.22, hM: 1.1, color: FURN_COLORS.dark },
      ];
    case "dental":
      return [
        { fx: 0.3, fy: 0.58, fw: 0.4, fh: 0.16, hM: 0.8, color: FURN_COLORS.desk, solid: true },
        { fx: 0.06, fy: 0.2, fw: 0.24, fh: 0.14, hM: 1.0, color: FURN_COLORS.metal },
      ];
    case "pharmacy": case "retail": case "archive":
      return [
        { fx: 0.06, fy: 0.22, fw: 0.88, fh: 0.13, hM: 1.8, color: FURN_COLORS.metal, solid: true },
        { fx: 0.06, fy: 0.44, fw: 0.88, fh: 0.13, hM: 1.8, color: FURN_COLORS.metal, solid: true },
        { fx: 0.3, fy: 0.76, fw: 0.4, fh: 0.13, hM: 0.9, color: FURN_COLORS.desk },
      ];
    case "waiting": case "classroom":
      return [0.3, 0.55, 0.8].map((fy) => ({ fx: 0.12, fy, fw: 0.5, fh: 0.11, hM: 0.45, color: FURN_COLORS.wood, solid: true }));
    case "reception": case "info":
      return [
        { fx: 0.38, fy: 0.68, fw: 0.3, fh: 0.14, hM: 1.05, color: FURN_COLORS.desk, solid: true },
        { fx: 0.08, fy: 0.2, fw: 0.16, fh: 0.16, hM: 0.8, color: FURN_COLORS.dark },
      ];
    case "infusion":
      return [0.25, 0.5, 0.75].map((fx) => ({ fx, fy: 0.62, fw: 0.18, fh: 0.15, hM: 0.6, color: FURN_COLORS.bed, solid: true }));
    case "cafe":
      return [
        { fx: 0.06, fy: 0.18, fw: 0.6, fh: 0.12, hM: 1.0, color: FURN_COLORS.metal },
        { fx: 0.25, fy: 0.62, fw: 0.2, fh: 0.2, hM: 0.75, color: FURN_COLORS.wood },
        { fx: 0.6, fy: 0.62, fw: 0.2, fh: 0.2, hM: 0.75, color: FURN_COLORS.wood },
      ];
    case "kids":
      return [
        { fx: 0.1, fy: 0.64, fw: 0.32, fh: 0.15, hM: 0.5, color: FURN_COLORS.wood },
        { fx: 0.68, fy: 0.6, fw: 0.2, fh: 0.2, hM: 0.6, color: "#fbbf24" },
      ];
    case "rehab": case "psych": case "nutrition":
      return [
        { fx: 0.1, fy: 0.64, fw: 0.3, fh: 0.14, hM: 0.55, color: FURN_COLORS.desk },
        { fx: 0.58, fy: 0.64, fw: 0.3, fh: 0.14, hM: 0.55, color: FURN_COLORS.desk },
      ];
    case "oncall": case "office": case "consult":
      return [
        { fx: 0.08, fy: 0.66, fw: 0.42, fh: 0.14, hM: 0.75, color: FURN_COLORS.desk, solid: true },
        { fx: 0.1, fy: 0.45, fw: 0.16, fh: 0.1, hM: 1.05, color: FURN_COLORS.dark },
        { fx: 0.8, fy: 0.16, fw: 0.14, fh: 0.14, hM: 1.4, color: FURN_COLORS.metal },
      ];
    case "eye": case "ent":
      return [
        { fx: 0.06, fy: 0.66, fw: 0.4, fh: 0.15, hM: 0.75, color: FURN_COLORS.desk, solid: true },
        { fx: 0.76, fy: 0.6, fw: 0.16, fh: 0.2, hM: 1.0, color: FURN_COLORS.dark },
      ];
    default: // atm, locker, phoneshop and any future kind
      return [
        { fx: 0.08, fy: 0.66, fw: 0.84, fh: 0.13, hM: 0.8, color: FURN_COLORS.desk, solid: true },
        { fx: 0.08, fy: 0.2, fw: 0.2, fh: 0.24, hM: 1.7, color: FURN_COLORS.metal },
      ];
  }
}

export interface FurnitureInstance { kind: ClinicFurniture; roomId: string; boxes: BoxSpec[] }

/** World boxes for one room's minimal furniture (pieces relative to rect). */
export function furnitureBoxesForRoom(room: ClinicRoom): BoxSpec[] {
  if (isForecourt(room.id)) return [];
  const kind = furnitureKindFor(room);
  const { x, y, w, h } = room.rect;
  return furniturePieces(kind).map((p, i) => {
    const c = toWorld(x + (p.fx + p.fw / 2) * w, y + (p.fy + p.fh / 2) * h);
    const bs = box(c.x, c.z, p.fw * w * S, p.fh * h * S, p.hM, p.color, `furniture:${kind}:${room.id}:${i}`);
    return bs;
  });
}

/** Grouped by kind — one InstancedMesh per kind at render time (root side). */
export function buildFurnitureByKind(rooms: ClinicRoom[]): Record<string, FurnitureInstance[]> {
  const out: Record<string, FurnitureInstance[]> = {};
  for (const r of rooms) {
    const kind = furnitureKindFor(r);
    if (isForecourt(r.id)) continue;
    (out[kind] ??= []).push({ kind, roomId: r.id, boxes: furnitureBoxesForRoom(r) });
  }
  return out;
}

/** Door leaves: instanced thin boxes, hinged at one doorway jamb, opened inward. */
export interface DoorLeaf { roomId: string; hinge: Pt3; angleRad: number; }
export function doorLeafForRoom(room: ClinicRoom): DoorLeaf {
  const dw = doorwayForRoom(room);
  const jambPx = dw.side === "bottom"
    ? { x: dw.cxPx - dw.widthPx / 2, y: dw.cyPx }
    : { x: dw.cxPx, y: dw.cyPx - dw.widthPx / 2 };
  const hinge = toWorld(jambPx.x, jambPx.y);
  // Leaf swings against the inward direction so it rests along the wall inside.
  const angleRad = dw.side === "bottom" ? Math.PI / 2 : dw.side === "right" ? Math.PI : -Math.PI / 2;
  return { roomId: room.id, hinge, angleRad };
}

// ------------------------------------------------------------------- labels
export interface LabelSpec {
  roomId: string; code: string; lines: string[];
  /** Sprite centre: just inside the doorway, above head height. */
  position: Pt3;
  /** Canvas size root should rasterise (2x for crispness). */
  canvasW: number; canvasH: number;
  /** World size of the sprite plane, m. */
  worldW: number; worldH: number;
  bg: string; fg: string;
}

/** Canvas-sprite label: room CODE + up to 2 labelLines. No 3D text geometry.
 *  Status/queue text stays in the 2D HTML panel (GEOMETRY.md §4.2).
 *  v125: the short lines follow the locale, so an English viewer sees the
 *  authored English map labels instead of the Vietnamese ones. */
export function labelSpecForRoom(room: ClinicRoom, locale = "vi"): LabelSpec {
  const dw = doorwayForRoom(room);
  const insetPx = room.id === "p404" ? 70 : isForecourt(room.id) ? room.rect.h - 42 : 26;
  const px = dw.cxPx + dw.inward.x * insetPx;
  const py = dw.cyPx + dw.inward.y * insetPx;
  const lines = roomLabelLinesFor(room, locale).slice(0, 2);
  const worldW = Math.min(2.6, room.rect.w * S * 0.8);
  return {
    roomId: room.id, code: room.code, lines,
    position: toWorld(px, py, isForecourt(room.id) ? 3.2 : 2.25),
    canvasW: 256, canvasH: lines.length > 1 ? 160 : 128,
    worldW, worldH: worldW * (lines.length > 1 ? 0.625 : 0.5),
    bg: CAT_COLORS[room.category], fg: "#0f172a",
  };
}

// -------------------------------------------------------------------- route
export interface RibbonSeg { a: Pt3; b: Pt3; widthM: number; y: number }
export interface RouteMarker { label: "A" | "B"; position: Pt3; color: string }

/** Flat ribbon segments from already-simplified route px points
 *  (buildRoute / routeBetweenRooms output). Y=0.06 sits above corridor floor. */
export function routeRibbon(pointsPx: { x: number; y: number }[], widthM = 0.9): RibbonSeg[] {
  const segs: RibbonSeg[] = [];
  for (let i = 0; i < pointsPx.length - 1; i++) {
    segs.push({
      a: toWorld(pointsPx[i].x, pointsPx[i].y, 0.06),
      b: toWorld(pointsPx[i + 1].x, pointsPx[i + 1].y, 0.06),
      widthM, y: 0.06,
    });
  }
  return segs;
}

/** A = origin (entrance or erOutside point), B = selected room's route door. */
export function routeMarkers(originPx: { x: number; y: number }, doorPx: { x: number; y: number }): RouteMarker[] {
  return [
    { label: "A", position: toWorld(originPx.x, originPx.y, 0.9), color: "#059669" },
    { label: "B", position: toWorld(doorPx.x, doorPx.y, 0.9), color: "#dc2626" },
  ];
}

export const MAIN_ORIGIN_PX = ENTRANCE_POINT;
export const ER_ORIGIN_PX = ER_ENTRANCE_POINT;

// ---------------------------------------------------------------- collision
export interface AABB { minX: number; maxX: number; minZ: number; maxZ: number; tag: string }
const toAABB = (b: Pick<BoxSpec, "cx" | "cz" | "w" | "d" | "tag">): AABB =>
  ({ minX: b.cx - b.w / 2, maxX: b.cx + b.w / 2, minZ: b.cz - b.d / 2, maxZ: b.cz + b.d / 2, tag: b.tag });

/**
 * Colliders = every wall segment box (door walls already split around the
 * doorway hole, so walking through the hole is free) + SOLID furniture boxes.
 * Open door leaves are thin and ignored (documented simplification).
 * NOT included: floor edges — root adds outer boundary walls with gaps at
 * the main entrance and ER yard if it wants a hard world bound.
 */
export function buildColliders(rooms: ClinicRoom[]): AABB[] {
  const out: AABB[] = [liftCourt, ...hedges, ...exteriorBeds].map(rect => {
    const { cx, cz, w, d } = rectToWorld(rect);
    const tag = rect === liftCourt ? "wall:lift-court" : "wall:garden-hedge";
    return toAABB({ cx, cz, w, d, tag });
  });
  for (const r of rooms) {
    // Skip elevated boxes (door lintels y0=DOOR_H_M) — they must not block walking.
    for (const b of wallBoxesForRoom(r)) if (b.y0 === 0) out.push(toAABB(b));
    const kind = furnitureKindFor(r);
    const pieces = furniturePieces(kind);
    const boxes = furnitureBoxesForRoom(r);
    boxes.forEach((b, i) => { if (pieces[i]?.solid) out.push(toAABB(b)); });
  }
  return out;
}

/**
 * Axis-separated movement with wall sliding (no physics engine):
 * Sweep X, then Z against radius-expanded boxes. Stop at the nearest
 * face even when a long step would land beyond the opposite face.
 * Controls also subdivide diagonal motion to track corners closely.
 */
export function resolveMove(
  pos: { x: number; z: number }, dx: number, dz: number,
  radius: number, colliders: AABB[],
): { x: number; z: number; hitX: boolean; hitZ: boolean } {
  let x = pos.x + dx, z = pos.z + dz;
  for (const c of colliders) {
    if (pos.z <= c.minZ - radius || pos.z >= c.maxZ + radius) continue;
    if (pos.x <= c.minX - radius) x = Math.min(x, c.minX - radius);
    else if (pos.x >= c.maxX + radius) x = Math.max(x, c.maxX + radius);
  }
  for (const c of colliders) {
    if (x <= c.minX - radius || x >= c.maxX + radius) continue;
    if (pos.z <= c.minZ - radius) z = Math.min(z, c.minZ - radius);
    else if (pos.z >= c.maxZ + radius) z = Math.max(z, c.maxZ + radius);
  }
  return { x, z, hitX: x !== pos.x + dx, hitZ: z !== pos.z + dz };
}

// ------------------------------------------------------------- whole scene
export interface SceneSpec {
  wallsByCategory: Record<ClinicCategory, BoxSpec[]>;
  floors: FloorSets;
  furnitureByKind: Record<string, FurnitureInstance[]>;
  doorLeaves: DoorLeaf[];
  labels: LabelSpec[];
  colliders: AABB[];
  route: RibbonSeg[];
  markers: RouteMarker[];
  /** Spawn points (first-person start), world coords at EYE_H. */
  spawns: { main: Pt3; er: Pt3 };
  doorwayCount: number;
}

export interface BuildSceneInput {
  rooms: ClinicRoom[];
  /** Locale for the sprite label lines (defaults to Vietnamese). */
  locale?: string;
  /** Already-simplified px points from buildRoute/routeBetweenRooms (optional). */
  routePointsPx?: { x: number; y: number }[];
  /** Origin px for marker A; defaults per selected room category when given. */
  routeOriginPx?: { x: number; y: number };
  routeTargetDoorPx?: { x: number; y: number };
}

/** Assemble the full renderer-agnostic scene description (~35-55 draw calls
 *  once merged/instanced by the renderer; see GEOMETRY.md §4.2). */
export function buildSceneSpec(input: BuildSceneInput): SceneSpec {
  const { rooms } = input;
  const route = input.routePointsPx ? routeRibbon(input.routePointsPx) : [];
  const markers = input.routeTargetDoorPx
    ? routeMarkers(input.routeOriginPx ?? MAIN_ORIGIN_PX, input.routeTargetDoorPx)
    : [];
  return {
    wallsByCategory: buildWallsByCategory(rooms),
    floors: buildFloors(rooms),
    furnitureByKind: buildFurnitureByKind(rooms),
    doorLeaves: rooms.filter((room) => !isForecourt(room.id)).map(doorLeafForRoom),
    labels: rooms.map((r) => labelSpecForRoom(r, input.locale)),
    colliders: buildColliders(rooms),
    route, markers,
    spawns: {
      main: toWorld(ENTRANCE_POINT.x, ENTRANCE_POINT.y, EYE_H),
      er: toWorld(ER_ENTRANCE_POINT.x, ER_ENTRANCE_POINT.y, EYE_H),
    },
    doorwayCount: rooms.filter(room => !isForecourt(room.id)).length,
  };
}
