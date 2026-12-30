"use client";

/**
 * scenery.tsx — R3F static scenery for /clinic-2d (lane scenery, HANDOFF-3D-R3F).
 *
 * Render INSIDE the root-owned <Canvas> (root lo Canvas/CameraRig/controls).
 * This component owns ONLY: lights, merged walls, floors, doorways + door
 * leaves, room-label sprites, pick proxies, selection outline, route ribbon.
 *
 * Geometry source of truth: ./sceneSpec `buildSceneSpec({ rooms: CLINIC_ROOMS })`
 * (wallsByCategory / floors / doorLeaves / labels), `routeRibbon`, `routeMarkers`,
 * `doorwayForRoom`, `rectToWorld`. Colours: walls = WALL_COLOR (off-white with
 * baked vertical AO vertex shading) so the category-tinted floors (roomFinish)
 * carry the colour coding. The key directional light casts soft shadows (root
 * Canvas shadows="soft"); floors/slab/walls receive, walls/doors/furniture cast.
 */

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { CLINIC_ROOMS, isForecourt, roomById, type ClinicCategory, type RouteResult } from "@/lib/clinic2d-data";
import {
  buildSceneSpec, routeRibbon, routeMarkers, doorwayForRoom, rectToWorld, toWorld,
  erYardRect,
  WALL_COLOR, WALL_H, WALL_T, DOOR_H_M, DOOR_W_PX, S, roomFinish, FLOOR_COLOR,
  MAIN_ORIGIN_PX, ER_ORIGIN_PX,
  type BoxSpec, type LabelSpec,
} from "./sceneSpec";

import { roomNameFor } from "@/lib/clinic2d-i18n";
import { Doors } from "./Doors";

export interface ClinicSceneryProps {
  doorStates: import("./doorPhysics").SlidingDoor[];
  onDoor(id: string, exiting: boolean): void;
  closedDoorId: string | null;
  openDoorId: string | null;
  reducedMotion?: boolean;
  selectedId: string;
  matchIds: ReadonlySet<string>;
  filtering: boolean;
  route: RouteResult | null;
  showRoute: boolean;
  onSelectRoom(id: string, source: "mesh" | "keyboard"): void;
  onZoomRoom(id: string): void;
  /** Scales wall/leaf height when baked into geometry (overview lowering). Default 1. */
  wallHeightScale?: number;
  /**
   * Culling nhãn theo khoảng cách (walk): khi true, ẩn nhãn phòng KHÔNG
   * phải selected ở xa camera > 12 m — đúng bản imperative ClinicScene.tsx.
   * Scenery không nhận prop `mode`: wrapper truyền labelCulling={mode === "walk"}.
   * Mặc định false = giữ hành vi cũ (chỉ ẩn nhãn bị filtering làm mờ).
   */
  labelCulling?: boolean;
  /** Localized badge text for rooms with a long wait (parity 2D `clinic.longWait`). */
  busyRooms: ReadonlySet<string>;
  calls: readonly { code: string; token: number }[];
  longWaitLabel?: string;
  /** Active UI locale: drives the room sprite lines and the 5 area signs (v125). */
  locale?: string;
}

// Tint individual instances so all 48 rooms still share a material and draw call.
const QUEUE_LONG_WAIT_TINT = "#b45309";
const QUEUE_LONG_WAIT_MIX = 0.45;
const QUEUE_CLOSED_TINT = "#94a3b8";
const QUEUE_CLOSED_MIX = 0.62;
/** Long wait threshold, identical to the 2D `hasLongWaitBadge` rule. */

// Audit vòng54: cleanup chạy lại (StrictMode double-effect/rebuild) phải idempotent.
// Trước đây all.forEach(x => x.dispose()) dispose cùng object 2 lần.
const disposedObjects = new WeakSet<object>();
function disposeOnce(resource: { dispose: () => void }) {
  if (disposedObjects.has(resource)) return;
  disposedObjects.add(resource);
  resource.dispose();
}
const DIM_FLOOR_LERP = 0.7;

/** One BoxSpec -> translated unit-box geometry. `heightScale` scales both the
 *  box height and its base (y0), so lintels stay above the doorway hole. */
function boxGeometry(b: BoxSpec, heightScale = 1): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(1, 1, 1);
  const h = Math.max(b.h * heightScale, 0.001);
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(b.cx, (b.y0 + b.h / 2) * heightScale, b.cz),
    new THREE.Quaternion(),
    new THREE.Vector3(Math.max(b.w, 0.001), h, Math.max(b.d, 0.001)),
  );
  g.applyMatrix4(m);
  return g;
}

/** PERF v97: merge BoxSpecs into ONE geometry carrying a per-vertex colour
 *  (THREE.Color converts the hex the same way material.color does, so the
 *  linear vertex colour reproduces each box's exact original hex). One
 *  vertexColors material renders all boxes of any colour in a single draw
 *  call instead of one mesh/material per colour. */
function mergeColoredBoxes(boxes: BoxSpec[]): THREE.BufferGeometry | null {
  if (!boxes.length) return null;
  const geos = boxes.map((b) => {
    const g = boxGeometry(b);
    const c = new THREE.Color(b.color);
    const pos = g.getAttribute("position");
    const arr = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      arr[i * 3] = c.r;
      arr[i * 3 + 1] = c.g;
      arr[i * 3 + 2] = c.b;
    }
    g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
    return g;
  });
  const merged = mergeGeometries(geos, false);
  geos.forEach((g) => g.dispose());
  return merged;
}

/** Bake a vertical ambient-occlusion gradient into vertex colours: the base of a
 *  volume is slightly darker than its top, so walls and furniture read as solid
 *  objects under the key light even where no shadow map reaches. */
function addVerticalShade(geo: THREE.BufferGeometry, bottom: number, top: number): THREE.BufferGeometry {
  const pos = geo.getAttribute("position");
  if (!pos) return geo;
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  if (!bb) return geo;
  const minY = bb.min.y;
  const span = Math.max(bb.max.y - minY, 1e-4);
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const t = Math.min(1, Math.max(0, (pos.getY(i) - minY) / span));
    const c = bottom + (top - bottom) * (t * t * (3 - 2 * t));
    colors[i * 3] = c;
    colors[i * 3 + 1] = c;
    colors[i * 3 + 2] = c;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geo;
}

/**
 * Ground plate under everything.
 *
 * The apron from sceneSpec is only 90 x 62.8 m, so at the default overview the
 * floor plate used to run straight into the sky gradient with no horizon at
 * all: the building looked pasted on a white page rather than standing on
 * something. This quad is 260 m square at y = 0.012 (under the apron's 0.02),
 * painted with a deterministic two-stop vertical gradient so it darkens toward
 * the far edge and the silhouette of the apron reads against it.
 *
 * Cheap: one static quad, one texture, no shadow work, no raycast. Scene fog
 * stays ON: the plate is unlit and dark, so the light haze takes its far edge
 * back toward the sky value instead of leaving a hard rectangle across the
 * backdrop, which is exactly the soft horizon the diorama was missing.
 */
function GroundPlate() {
  const texture = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 8;
    c.height = 256;
    const ctx = c.getContext("2d");
    if (ctx) {
      const g = ctx.createLinearGradient(0, 0, 0, 256);
      // near edge (bottom of the plane, toward the camera) lighter, far edge
      // darker so the ground falls away and the slab sits in front of it.
      g.addColorStop(0, "#51766e");
      g.addColorStop(0.45, "#658b80");
      g.addColorStop(0.78, "#82a697");
      g.addColorStop(1, "#9cbcad");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 8, 256);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  const geometry = useMemo(() => new THREE.PlaneGeometry(260, 260), []);
  useEffect(() => () => {
    disposeOnce(texture);
    disposeOnce(geometry);
  }, [texture, geometry]);
  return (
    <mesh
      geometry={geometry}
      position={[0, 0.012, 0]}
      rotation={[-Math.PI / 2, 0, 0]}
      renderOrder={-2}
      castShadow={false}
      receiveShadow={false}
      raycast={() => null}
    >
      <meshBasicMaterial map={texture} toneMapped={false} />
    </mesh>
  );
}

/** Gradient sky dome: replaces the flat single-colour backdrop so the diorama
 *  sits under a soft atmospheric gradient instead of a hard horizon band.
 *  fog={false} so the dome (radius 280) is not tinted by the scene fog. */
function SkyDome() {
  const texture = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 16;
    c.height = 256;
    const ctx = c.getContext("2d");
    if (ctx) {
      const g = ctx.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0, "#a9c8e8");
      g.addColorStop(0.42, "#c9dcf0");
      g.addColorStop(0.68, "#e3eef9");
      g.addColorStop(1, "#eef4fa");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 16, 256);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  const geometry = useMemo(() => new THREE.SphereGeometry(280, 24, 16), []);
  useEffect(() => () => {
    disposeOnce(texture);
    disposeOnce(geometry);
  }, [texture, geometry]);
  return (
    <mesh geometry={geometry} renderOrder={-10} frustumCulled={false} raycast={() => null}>
      <meshBasicMaterial
        map={texture}
        side={THREE.BackSide}
        fog={false}
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
}

/**
 * Soft drop shadow hugging the building footprint.
 * One transparent plane with a deterministic radial-gradient canvas texture
 * (no runtime randomness, no extra shadow map cost). Stacking order in the
 * scene (sceneSpec buildFloors): apron top 0.02 < this plane 0.029 < slab top
 * 0.03 < room floors 0.04 < corridors/roads 0.05. So the opaque slab hides the
 * dark core and what stays visible is the falloff ring on the apron around the
 * slab edge, which is what makes the diorama read as sitting on the ground.
 * plane 78x58 sits inside the apron (90 x 62.8), never hangs off its edge.
 * polygonOffset keeps the quad in front of the apron at every camera distance
 * (near 0.1 / far 500 gives ~mm depth resolution out near the 95 m max orbit),
 * depthWrite=false so it never occludes anything, no raycast.
 */
function ContactShadow() {
  const texture = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext("2d");
    if (ctx) {
      const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, "rgba(15, 23, 42, 0.30)");
      g.addColorStop(0.6, "rgba(15, 23, 42, 0.22)");
      g.addColorStop(0.8, "rgba(15, 23, 42, 0.1)");
      g.addColorStop(1, "rgba(15, 23, 42, 0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  const geometry = useMemo(() => new THREE.PlaneGeometry(78, 70), []);
  useEffect(() => () => {
    disposeOnce(texture);
    disposeOnce(geometry);
  }, [texture, geometry]);
  return (
    <mesh
      geometry={geometry}
      position={[0, 0.029, 0]}
      rotation={[-Math.PI / 2, 0, 0]}
      renderOrder={-1}
      castShadow={false}
      receiveShadow={false}
      raycast={() => null}
    >
      <meshBasicMaterial
        map={texture}
        transparent
        depthWrite={false}
        polygonOffset
        polygonOffsetFactor={-2}
        polygonOffsetUnits={-2}
      />
    </mesh>
  );
}

/** Parity 2D -> texture nhan 3D (lane25, khong tang mesh/sprite/draw call):
 *  cham trang thai goc tren-phai theo `open` (xanh #22c55e / xam #94a3b8,
 *  nhu circle 2D), vien net dut khi dong, va badge 'Cho lau' khi du dieu
 *  kien 2D `open && queueNow > 0 && waitMins >= 20` (Clinic2DClient
 *  hasLongWaitBadge). Canvas/sprite giu nguyen kich thuoc spec; chi cac
 *  nhan co badge moi dich cac dong ten len de tranh de len badge. */
interface LabelRoomStatus { open: boolean; longWait: boolean }

// One texture holds the full card and its compact overview code in each cell.
const ATLAS_COLS = 8;
const ATLAS_CELL_W = 256;
const CODE_HEIGHT = 96;
const ATLAS_CELL_H = 160 + CODE_HEIGHT;

function drawLabelCell(
  ctx: CanvasRenderingContext2D, spec: LabelSpec, status: LabelRoomStatus, ox: number, oy: number,
  longWaitLabel: string,
): void {
  ctx.fillStyle = spec.bg;
  ctx.fillRect(ox, oy, spec.canvasW, spec.canvasH);
  ctx.lineWidth = 8; ctx.strokeStyle = status.open ? "#334155" : "#94a3b8";
  if (!status.open) ctx.setLineDash([18, 10]);
  ctx.strokeRect(ox + 4, oy + 4, spec.canvasW - 8, spec.canvasH - 8);
  ctx.setLineDash([]);
  // Cham mo/dong goc tren-phai (parity circle 2D r=5 tai x+w-10,y+12).
  ctx.beginPath();
  ctx.arc(ox + spec.canvasW - 24, oy + 24, 10, 0, Math.PI * 2);
  ctx.fillStyle = status.open ? "#22c55e" : "#94a3b8";
  ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = "#ffffff"; ctx.stroke();
  ctx.fillStyle = spec.fg;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.font = `900 ${Math.round(spec.canvasH * 0.3)}px system-ui, sans-serif`;
  ctx.fillText(spec.code, ox + spec.canvasW / 2, oy + (status.longWait ? 32 : spec.canvasH * 0.3), 176);
  const lineBase = status.longWait ? (spec.lines.length > 1 ? 0.45 : 0.55) : 0.62;
  const lineStep = status.longWait ? 0.17 : 0.2;
  spec.lines.forEach((line, i) => {
    ctx.font = `800 ${status.longWait ? 21 : Math.round(spec.canvasH * (spec.lines.length === 1 ? 0.21 : 0.175))}px system-ui, sans-serif`;
    ctx.fillText(line, ox + spec.canvasW / 2, oy + spec.canvasH * (lineBase + i * lineStep), spec.canvasW - 24);
  });
  if (status.longWait) {
    // Badge goc duoi-phai nhu 2D (#b45309, chu trang lay tu clinic.longWait);
    // width theo measureText de chu EN/HI khong tran badge.
    ctx.font = `800 ${Math.round(spec.canvasH * 0.13)}px system-ui, sans-serif`;
    const bw = Math.min(216, Math.max(104, Math.ceil(ctx.measureText(longWaitLabel).width + 24)));
    const bh = 26, bx = ox + spec.canvasW - bw - 10, by = oy + spec.canvasH - bh - 10;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, bh / 2);
    ctx.fillStyle = "#b45309"; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = "#ffffff"; ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.fillText(longWaitLabel, bx + bw / 2, by + bh / 2 + 1, bw - 14);
  }
}

interface LabelAtlas {
  geometry: THREE.InstancedBufferGeometry;
  material: THREE.ShaderMaterial;
  texture: THREE.CanvasTexture;
  /** Base world sizes per instance (iScale is rewritten in walk, see useFrame). */
  baseScale: Float32Array;
  fullUv?: Float32Array;
}

/** Shared billboard material for instanced label atlases (room labels + area
 *  signs + A/B markers). Vertex shader billboards the quad in view space from
 *  the per-instance centre/scale/UV rect; fragment decodes the sRGB atlas
 *  then re-encodes to the renderer output space (parity with SpriteMaterial). */
function createBillboardAtlasMaterial(texture: THREE.CanvasTexture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    toneMapped: false,
    uniforms: { uMap: { value: texture } },
    vertexShader: /* glsl */ `
      attribute vec3 iPos;
      attribute vec2 iScale;
      attribute vec4 iUvRect;
      attribute float iVisible;
      varying vec2 vUv;
      varying float vVisible;
      void main() {
        vUv = mix(vec2(iUvRect.x, iUvRect.y), vec2(iUvRect.z, iUvRect.w), uv);
        vVisible = iVisible;
        vec4 mv = viewMatrix * vec4(iPos, 1.0);
        mv.xy += position.xy * iScale;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      varying vec2 vUv;
      varying float vVisible;
      void main() {
        if (vVisible < 0.5) discard;
        gl_FragColor = texture2D(uMap, vUv);
        // Parity spriteMaterial: decode atlas sRGB (CanvasTexture) roi encode
        // lai theo output color space cua renderer, tranh nhan bi toi mau.
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
  });
}

/** Generic coll-less billboard atlas: `cells` painted into a uniform grid of
 *  cols x rows cells (cellW x cellH each), one instanced billboard per cell.
 *  Used for the 5 fixed area signs (was 5 <sprite> = 5 draw calls) and the
 *  A/B route markers (was 2 sprites + 2 textures). UV rects inset 2px to stop
 *  mipmap bleed between neighbouring cells. */
interface BillboardCell {
  position: [number, number, number];
  scale: [number, number];
  paint: (ctx: CanvasRenderingContext2D, ox: number, oy: number) => void;
}

function buildBillboardAtlas(
  cells: BillboardCell[],
  cols: number,
  cellW: number,
  cellH: number,
): LabelAtlas | null {
  if (!cells.length) return null;
  const rows = Math.ceil(cells.length / cols);
  const atlasW = cols * cellW;
  const atlasH = rows * cellH;
  const canvas = document.createElement("canvas");
  canvas.width = atlasW;
  canvas.height = atlasH;
  const ctx = canvas.getContext("2d")!;
  const n = cells.length;
  const positions = new Float32Array(n * 3);
  const scales = new Float32Array(n * 2);
  const uvRects = new Float32Array(n * 4);
  const visible = new Float32Array(n).fill(1);
  const insetU = 2 / atlasW;
  const insetV = 2 / atlasH;
  cells.forEach((cell, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const ox = col * cellW;
    const oy = row * cellH;
    cell.paint(ctx, ox, oy);
    positions.set(cell.position, i * 3);
    scales.set(cell.scale, i * 2);
    uvRects.set(
      [
        ox / atlasW + insetU,
        1 - (oy + cellH) / atlasH + insetV,
        (ox + cellW) / atlasW - insetU,
        1 - oy / atlasH - insetV,
      ],
      i * 4,
    );
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3),
  );
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  geometry.setAttribute("iPos", new THREE.InstancedBufferAttribute(positions, 3));
  geometry.setAttribute("iScale", new THREE.InstancedBufferAttribute(scales, 2));
  geometry.setAttribute("iUvRect", new THREE.InstancedBufferAttribute(uvRects, 4));
  geometry.setAttribute("iVisible", new THREE.InstancedBufferAttribute(visible, 1));
  geometry.instanceCount = n;
  return { geometry, material: createBillboardAtlasMaterial(texture), texture, baseScale: scales.slice() };
}

/** Build the room-label atlas + instanced billboard geometry/material.
 *  One instance per label, in spec.labels order. Billboard in the vertex
 *  shader (right/up taken from viewMatrix, centre+scale from instance
 *  attributes) — the same facing THREE.Sprite gives for free, static
 *  under frameloop="demand" (no per-frame matrix work, HIDDEN27-LABELMERGE
 *  spec item 3/4). Visibility (filter dim + walk distance cull) is the
 *  per-instance `iVisible` attribute, updated in-place by useFrame. */
function buildLabelAtlas(labels: LabelSpec[], statusOf: (roomId: string) => LabelRoomStatus, longWaitLabel: string): LabelAtlas | null {
  if (!labels.length) return null;
  const rows = Math.ceil(labels.length / ATLAS_COLS);
  const atlasW = ATLAS_COLS * ATLAS_CELL_W;
  const atlasH = rows * ATLAS_CELL_H;
  const canvas = document.createElement("canvas");
  canvas.width = atlasW; canvas.height = atlasH;
  const ctx = canvas.getContext("2d")!;
  const positions = new Float32Array(labels.length * 3);
  const scales = new Float32Array(labels.length * 2);
  const uvRects = new Float32Array(labels.length * 4);
  const visible = new Float32Array(labels.length).fill(1);
  labels.forEach((label, i) => {
    const col = i % ATLAS_COLS;
    const row = Math.floor(i / ATLAS_COLS);
    const ox = col * ATLAS_CELL_W;
    const oy = row * ATLAS_CELL_H;
    const status = statusOf(label.roomId);
    drawLabelCell(ctx, label, status, ox, oy, longWaitLabel);
    const codeY = oy + ATLAS_CELL_H - CODE_HEIGHT;
    ctx.fillStyle = !status.open ? "#475569" : status.longWait ? "#92400e" : "#10243c";
    ctx.fillRect(ox, codeY, ATLAS_CELL_W, CODE_HEIGHT);
    ctx.fillStyle = "white";
    ctx.font = "bold 78px Arial, sans-serif";
    ctx.fillText(label.code, ox + 112, codeY + 51, 200);
    ctx.fillStyle = !status.open ? "#cbd5e1" : status.longWait ? "#fcd34d" : "#4ade80";
    ctx.fillRect(ox + 220, codeY + 12, 23, 72);
    positions.set([label.position.x, label.position.y, label.position.z], i * 3);
    scales.set([label.worldW, label.worldH], i * 2);
    // UV rect (flipY=true): v1 = top of the drawn rect, v0 = its bottom.
    // Inset 2px on every side against mipmap bleed from adjacent cells.
    const insetU = 2 / atlasW;
    const insetV = 2 / atlasH;
    const u0 = ox / atlasW + insetU;
    const u1 = (ox + ATLAS_CELL_W) / atlasW - insetU;
    const v1 = 1 - oy / atlasH - insetV;
    const v0 = 1 - (oy + label.canvasH) / atlasH + insetV;
    uvRects.set([u0, v0, u1, v1], i * 4);
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;

  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  geometry.setAttribute("iPos", new THREE.InstancedBufferAttribute(positions, 3));
  geometry.setAttribute("iScale", new THREE.InstancedBufferAttribute(scales, 2));
  geometry.setAttribute("iUvRect", new THREE.InstancedBufferAttribute(uvRects, 4));
  geometry.setAttribute("iVisible", new THREE.InstancedBufferAttribute(visible, 1));
  geometry.instanceCount = labels.length;

  const material = createBillboardAtlasMaterial(texture);
  return { geometry, material, texture, baseScale: scales.slice(), fullUv: uvRects.slice() };
}

/** Circular A/B marker painted into an atlas cell — ported from
 *  ClinicScene.tsx `letterTexture` (128x128, circle + white ring + letter). */
function drawLetterCell(
  ctx: CanvasRenderingContext2D,
  letter: string,
  bg: string,
  ox: number,
  oy: number,
): void {
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.arc(ox + 64, oy + 64, 58, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 8; ctx.strokeStyle = "#ffffff"; ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 64px system-ui, sans-serif";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(letter, ox + 64, oy + 68);
}

/**
 * Area sign painted into an atlas cell (lane25 HANDOFF 4.4 / audit 35).
 *
 * At the default overview the 7 m pills read as unreadable specks, so the
 * text is auto-fitted to the cell instead of using one fixed 40 px size: start
 * at 52 px and shrink only if the measured string would overflow the usable
 * width. Short strings (WEST WING, CANH TAY) therefore get much larger glyphs,
 * long ones (EMERGENCY - EAST, BAI XE CUU THUONG) still fit with no clipping.
 * A heavier outline plus a soft drop shadow keeps the pill legible against
 * both the dark ground plate and the pale floor plate.
 */
function drawAreaLabelCell(
  ctx: CanvasRenderingContext2D,
  text: string,
  bg: string,
  fg: string,
  ox: number,
  oy: number,
): void {
  const usableW = 468;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  let fontSize = 52;
  ctx.font = `900 ${fontSize}px system-ui, sans-serif`;
  while (fontSize > 26 && ctx.measureText(text).width > usableW) {
    fontSize -= 2;
    ctx.font = `900 ${fontSize}px system-ui, sans-serif`;
  }
  ctx.save();
  ctx.shadowColor = "rgba(15, 23, 42, 0.45)";
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  ctx.beginPath();
  ctx.roundRect(ox + 4, oy + 4, 504, 88, 44);
  ctx.fillStyle = bg; ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.roundRect(ox + 4, oy + 4, 504, 88, 44);
  ctx.lineWidth = 8; ctx.strokeStyle = fg; ctx.stroke();
  ctx.fillStyle = fg;
  ctx.fillText(text, ox + 256, oy + 52, usableW);
}

const doorInk: Record<ClinicCategory, string> = {
  kham: "#116451", canlam: "#205589", capcuu: "#a52839",
  dichvu: "#89511c", hanhchinh: "#36485e", daotao: "#60468d",
};

function buildDoorCodes(locale: string, calls: ClinicSceneryProps["calls"]) {
  const rooms = CLINIC_ROOMS.filter(room => !isForecourt(room.id));
  const canvas = document.createElement("canvas");
  const columns = 8;
  const rows = Math.ceil(rooms.length / columns);
  canvas.width = columns * 256;
  canvas.height = rows * 96;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const planes = rooms.map((room, i) => {
    const col = i % columns;
    const row = Math.floor(i / columns);
    const x = col * 256;
    const y = row * 96;
    const center = x + 128;
    const call = calls.find(c => c.code === room.code);
    ctx.fillStyle = doorInk[room.category];
    ctx.fillRect(x, y, 256, 46);
    ctx.fillStyle = "white";
    ctx.fillRect(x, y + 46, 256, 50);
    ctx.font = "bold 40px Arial, sans-serif";
    if (call) {
      ctx.fillText(room.code, x + 69, y + 26, 112);
      ctx.fillRect(x + 128, y + 11, 2, 28);
      ctx.font = "bold 34px Arial, sans-serif";
      ctx.fillText(`#${call.token}`, x + 191, y + 26, 106);
    } else {
      ctx.fillText(room.code, center, y + 26, 228);
    }

    // Balance by rendered width so both lines keep the full localized name.
    const name = roomNameFor(room, locale);
    ctx.fillStyle = "#10243c";
    ctx.font = "bold 29px Arial, sans-serif";
    if (ctx.measureText(name).width <= 228 || !name.includes(" ")) {
      ctx.fillText(name, center, y + 69, 228);
    } else {
      ctx.font = "bold 20px Arial, sans-serif";
      let split = 0;
      let best = Infinity;
      for (let j = 1; j < name.length; j++) {
        if (name[j] !== " ") continue;
        const width = Math.max(ctx.measureText(name.slice(0, j)).width,
          ctx.measureText(name.slice(j + 1)).width);
        if (width < best) {
          best = width;
          split = j;
        }
      }
      ctx.fillText(name.slice(0, split), center, y + 59, 228);
      ctx.fillText(name.slice(split + 1), center, y + 80, 228);
    }

    const door = doorwayForRoom(room);
    const plane = new THREE.PlaneGeometry(door.widthPx * S + (room.zone === "east" ? 0.03 : 0.23), 0.46);
    const uv = plane.getAttribute("uv");
    for (let j = 0; j < uv.count; j++) {
      uv.setXY(j, (col + 0.02 + uv.getX(j) * 0.96) / columns,
        1 - (row + 0.96 - uv.getY(j) * 0.92) / rows);
    }
    plane.translate(0, 0, WALL_T / 2 + 0.012);
    plane.rotateY(door.side === "bottom" ? 0 : door.side === "left" ? -Math.PI / 2 : Math.PI / 2);
    plane.translate(door.center.x, DOOR_H_M + 0.4, door.center.z);
    return plane;
  });
  const geometry = mergeGeometries(planes, false);
  planes.forEach(plane => plane.dispose());
  if (!geometry) return null;
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return { geometry, map };
}

function DoorCodes({ locale, calls }: { locale: string; calls: ClinicSceneryProps["calls"] }) {
  const atlas = useMemo(() => buildDoorCodes(locale, calls), [locale, calls]);
  useEffect(() => () => {
    if (!atlas) return;
    disposeOnce(atlas.geometry);
    disposeOnce(atlas.map);
  }, [atlas]);
  return atlas && (
    <mesh geometry={atlas.geometry} raycast={() => null}>
      <meshBasicMaterial map={atlas.map} toneMapped={false} />
    </mesh>
  );
}

export function ClinicScenery(props: ClinicSceneryProps) {
  const { selectedId, matchIds, filtering, route, showRoute, onSelectRoom, onZoomRoom } = props;
  const wallHeightScale = props.wallHeightScale ?? 1;
  const labelCulling = props.labelCulling ?? false;
  const longWaitLabel = props.longWaitLabel ?? "Long wait";
  // HIDDEN28: nhan phong la 1 instanced atlas; trang thai an/hien (dim loc +
  // cull khoang cach walk) nam o thuoc tinh iVisible cua geometry, cap nhat
  // tai cho trong useFrame ben duoi ma khong re-render React.
  // Trạng thái lọc mới nhất cho useFrame (subscribers ổn định, không stale closure).
  // Cập nhật trong effect thay vì gán ref khi render (react-hooks/refs).
  const cullingRef = useRef({ labelCulling, selectedId, filtering, matchIds });
  useEffect(() => {
    cullingRef.current = { labelCulling, selectedId, filtering, matchIds };
  }, [labelCulling, selectedId, filtering, matchIds]);
  // D4 (PERF-OPT 4.2): useFrame cull nhan chi chay khi co frame duoi demand.
  // Khi loc/chon doi ma camera dung yen, xin 1 frame de nhan + san cap nhat
  // ngay thay vi cho tuong tac ke tiep. invalidate idempotent, rat re.
  // Under frameloop="always" hien tai day la no-op thuc te (frame nao cung chay).
  const invalidate = useThree((s) => s.invalidate);
  const [hoverId, setHoverId] = useState<string | null>(null);
  useEffect(() => {
    invalidate();
  }, [filtering, matchIds, selectedId, labelCulling, invalidate]);
  useEffect(() => {
    invalidate();
  }, [hoverId, invalidate]);
  // Desktop pointer feedback: rooms are clickable (pick proxy mesh), so show a
  // pointer cursor while a room is hovered and reset on leave/unmount. Touch
  // never emits hover here (handlers ignore non-mouse pointers).
  useEffect(() => {
    const canvas = document.querySelector<HTMLCanvasElement>("[data-testid='clinic3d-canvas-host'] canvas");
    if (!canvas) return;
    const prev = canvas.style.cursor;
    canvas.style.cursor = hoverId ? "pointer" : "";
    return () => { canvas.style.cursor = prev; };
  }, [hoverId]);

  // v125: labels follow the locale, so the (cheap, pure) spec is rebuilt only
  // when the locale changes. Geometry inputs are identical, so the vertex and
  // wall builders below recompute the same values.
  const sceneLocale = props.locale ?? "vi";
  const spec = useMemo(() => buildSceneSpec({ rooms: CLINIC_ROOMS, locale: sceneLocale }), [sceneLocale]);

  // Walls: PERF v94 — ONE mesh for ALL categories (was 6: one per category,
  // all sharing WALL_COLOR + vertexColors). Shade is still baked per category
  // first (identical vertex colours to before, same per-category bbox), then
  // the shaded geometries are merged. Saves 5 draw calls in the main pass and
  // 5 in the shadow pass (walls cast shadows).
  const wallGeometry = useMemo(() => {
    const inShaded: THREE.BufferGeometry[] = [];
    for (const cat of Object.keys(spec.wallsByCategory) as ClinicCategory[]) {
      const boxes = spec.wallsByCategory[cat];
      if (!boxes.length) continue;
      const geos = boxes.map((b) => boxGeometry(b, wallHeightScale));
      const merged = mergeGeometries(geos, false);
      geos.forEach((g) => g.dispose());
      if (merged) inShaded.push(addVerticalShade(merged, 0.48, 1.0));
    }
    if (!inShaded.length) return null;
    const all = mergeGeometries(inShaded, false);
    inShaded.forEach((g) => g.dispose());
    return all;
  }, [spec, wallHeightScale]);

// Shared matte material for plaster and timber.
  const structureMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: WALL_COLOR,
        vertexColors: true,
        roughness: 0.9,
        metalness: 0,
      }),
    [],
  );
  useEffect(() => () => disposeOnce(structureMaterial), [structureMaterial]);

// Ground and scaled doorway trim share one draw call.
  const groundGeometry = useMemo(() => {
    const enclosed = CLINIC_ROOMS.filter((room) => !isForecourt(room.id));
    const thresholds: BoxSpec[] = enclosed.map((room) => {
      const dw = doorwayForRoom(room);
      const alongX = dw.side === "bottom";
      return {
        cx: dw.center.x, cz: dw.center.z,
        w: alongX ? dw.widthPx * S : WALL_T,
        d: alongX ? WALL_T : dw.widthPx * S,
        y0: 0.005, h: 0.05,
        color: "#dbe3ec", tag: `threshold:${room.id}`,
      };
    });
    const frames: BoxSpec[] = [];
    for (const room of enclosed) {
      const dw = doorwayForRoom(room);
      const alongX = dw.side === "bottom";
      const width = dw.widthPx * S;
      const height = DOOR_H_M * wallHeightScale;
      const color = doorInk[room.category];
      const trim = (offset: number, span: number, y0: number, h: number) => {
        frames.push({
          cx: dw.center.x + (alongX ? offset : 0), cz: dw.center.z + (alongX ? 0 : offset),
          w: alongX ? span : WALL_T + 0.05, d: alongX ? WALL_T + 0.05 : span,
          color, y0, h, tag: "frame:" + room.id,
        });
      };
      trim(-(width + 0.09) / 2, 0.09, 0, height);
      trim((width + 0.09) / 2, 0.09, 0, height);
      trim(0, width + 0.18, height, 0.14 * wallHeightScale);
    }
    // Follow the split wall spans so neither skirting nor crash rails cross a door.
    for (const category of Object.keys(spec.wallsByCategory) as ClinicCategory[]) {
      for (const wall of spec.wallsByCategory[category]) {
        const horizontal = wall.w > wall.d;
        const section = (y: number, height: number, color: string) => {
          frames.push({
            ...wall, color, y0: y * wallHeightScale, h: height * wallHeightScale,
            w: horizontal ? wall.w : WALL_T + 0.032,
            d: horizontal ? WALL_T + 0.032 : wall.d,
          });
        };
        section(WALL_H - 0.1, 0.105, "#849bad");
        if (wall.y0 > 0) continue;
        section(0, 0.22, "#536977");
        section(0.88, 0.115, doorInk[category]);
      }
    }
    return mergeColoredBoxes([...spec.floors.outdoor, ...spec.floors.corridor, ...thresholds, ...frames]);
  }, [spec, wallHeightScale]);

  // Door leaves: thin box hinged at the jamb, swung by spec angleRad.
  // P1-B (PERF-OPT): 48 per-leaf meshes -> 1 InstancedMesh over the shared
  // hinge-origin leafGeometry. Matrices are (re)set whenever
  // wallHeightScale changes (overview lowering) without rebuilding geometry.
  // They draw with structureMaterial (the wall material), so the leaf geometry
  // carries the same baked vertical AO vertex colours the walls have.
  const leafMeshRef = useRef<THREE.InstancedMesh | null>(null);
  useLayoutEffect(() => {
    const mesh = leafMeshRef.current;
    if (!mesh) return;
    const matrix = new THREE.Matrix4();
    const quaternion = new THREE.Quaternion();
    const euler = new THREE.Euler();
    const position = new THREE.Vector3();
    const scale = new THREE.Vector3(1, wallHeightScale, 1);
    spec.doorLeaves.forEach((leaf, i) => {
      euler.set(0, leaf.angleRad, 0);
      quaternion.setFromEuler(euler);
      position.set(leaf.hinge.x, (DOOR_H_M / 2) * wallHeightScale, leaf.hinge.z);
      matrix.compose(position, quaternion, scale);
      mesh.setMatrixAt(i, matrix);
    });
    mesh.count = spec.doorLeaves.length;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  }, [spec, wallHeightScale, labelCulling]);

  const leafGeometry = useMemo(() => {
    const doorW = DOOR_W_PX * S;
    const g = new THREE.BoxGeometry(doorW, DOOR_H_M, 0.05);
    g.translate(doorW / 2, 0, 0); // origin at hinge jamb
    // Baked vertical AO matching the walls (0.8 base -> 1.0 top) so the shared
    // structureMaterial lights the leaves exactly like the wall they hang in.
    const pos = g.getAttribute("position");
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const t = Math.min(1, Math.max(0, pos.getY(i) / DOOR_H_M + 0.5));
      const c = 0.8 + 0.2 * (t * t * (3 - 2 * t));
      colors[i * 3] = c;
      colors[i * 3 + 1] = c * 0.62;
      colors[i * 3 + 2] = c * 0.32;
    }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return g;
  }, []);

  // P2-B (PERF-OPT): 48 pick proxies -> 1 InstancedMesh (count = CLINIC_ROOMS.length).
  // Instance index IS the CLINIC_ROOMS index: matrices set in CLINIC_ROOMS order,
  // centre y=1.2, scale w x 2.4 x d — identical volumes to the old per-room meshes.
  // Invisible-but-raycastable material kept verbatim (transparent opacity=0,
  // depthWrite=false, colorWrite=false; visible=false would be skipped by raycast),
  // renderOrder=-1 on the mesh below.
  const pickMeshRef = useRef<THREE.InstancedMesh | null>(null);
  // IMPROVE vòng57: pick + floor instanced meshes share ONE unit box (was two
  // identical BoxGeometry(1,1,1)). Disposal stays once-per-object via disposeOnce.
  const unitBoxGeometry = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  const pickGeometry = unitBoxGeometry;
  const pickMaterial = useMemo(
    () => new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }),
    [],
  );
  useLayoutEffect(() => {
    const mesh = pickMeshRef.current;
    if (!mesh) return;
    const matrix = new THREE.Matrix4();
    const quaternion = new THREE.Quaternion();
    const position = new THREE.Vector3();
    const scale = new THREE.Vector3();
    CLINIC_ROOMS.forEach((room, i) => {
      const w = rectToWorld(room.rect);
      position.set(w.cx, 1.2, w.cz);
      scale.set(w.w, 2.4, w.d);
      matrix.compose(position, quaternion, scale);
      mesh.setMatrixAt(i, matrix);
    });
    mesh.count = CLINIC_ROOMS.length;
    mesh.instanceMatrix.needsUpdate = true;
    // Unit-geometry bounds sit at the origin; without this the whole proxy set
    // could be frustum-culled (and silently stop picking) off-screen.
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
  }, []);

  // P2-A (PERF-OPT): 48 room floors -> 1 InstancedMesh over a unit box.
  // Keep room indices aligned with picking. Floor tops stay below the route.
  const floorMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const floorGeometry = unitBoxGeometry;
  const floorMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#ffffff", // tint comes from instanceColor; NEVER transparent
        // Room floors: tighter/cleaner than the outdoor concrete (roughness
        // 0.82 vs ground 0.86) so the 48 category tints read crisply against
        // the corridor lanes without any specular hotspots from the key light.
        roughness: 0.82,
        metalness: 0.01,
      }),
    [],
  );
  useLayoutEffect(() => {
    const mesh = floorMeshRef.current;
    if (!mesh) return;
    const matrix = new THREE.Matrix4();
    const quaternion = new THREE.Quaternion();
    const position = new THREE.Vector3();
    const scale = new THREE.Vector3();
    CLINIC_ROOMS.forEach((room, i) => {
      const w = rectToWorld(room.rect);
      position.set(w.cx, 0.0225, w.cz);
      scale.set(w.w, 0.045, w.d);
      matrix.compose(position, quaternion, scale);
      mesh.setMatrixAt(i, matrix);
    });
    mesh.count = CLINIC_ROOMS.length;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
  }, []);
  // Colour effect as LAYOUT effect: runs in the same commit as a filter
  // change (before paint, no one-frame white flash), and sets mount colours.
  useLayoutEffect(() => {
    const mesh = floorMeshRef.current;
    if (!mesh) return;
    const base = new THREE.Color();
    const dimmed = new THREE.Color(FLOOR_COLOR);
    const longWaitTint = new THREE.Color(QUEUE_LONG_WAIT_TINT);
    const closedTint = new THREE.Color(QUEUE_CLOSED_TINT);
    CLINIC_ROOMS.forEach((room, i) => {
      base.set(roomFinish(room));
      if (!isForecourt(room.id)) base.offsetHSL(0, 0.08, -0.055);
      const longWait = room.open && props.busyRooms.has(room.id);
      if (longWait) base.lerp(longWaitTint, QUEUE_LONG_WAIT_MIX);
      else if (!room.open) base.lerp(closedTint, QUEUE_CLOSED_MIX);
      const isDimmed = filtering && !matchIds.has(room.id) && room.id !== selectedId;
      mesh.setColorAt(i, isDimmed ? base.lerp(dimmed, DIM_FLOOR_LERP) : base);
    });
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [filtering, matchIds, selectedId, props.busyRooms]);

  // HIDDEN28-LABELATLAS: 1 atlas texture cho ca 48 nhan phong (thay 48
  // CanvasTexture rieng). Trang thai that lay tu CLINIC_ROOMS theo id.
  const labelAtlas = useMemo<LabelAtlas | null>(() => {
    const byId = new Map(CLINIC_ROOMS.map((r) => [r.id, r]));
    return buildLabelAtlas(spec.labels, (roomId) => {
      const room = byId.get(roomId);
      const open = room?.open ?? false;
      return { open, longWait: open && props.busyRooms.has(roomId) };
    }, longWaitLabel);
  }, [spec, longWaitLabel, props.busyRooms]);

  // P404 uses its own room label rather than a second gate billboard.
  const areaLabels = useMemo(() => {
    const er = erYardRect();
    const mk = (key: string, text: string, bg: string, fg: string, px: number, py: number, y: number, w = 4.2) => {
      const pos = toWorld(px, py, y);
      return { key, text, bg, fg, position: [pos.x, pos.y, pos.z] as [number, number, number], scale: [w, w * (96 / 512)] as [number, number] };
    };
    // Copy per locale. The English strings were measured with the same 40px
    // canvas font the cell painter uses (probe_v125_area3d): every one is
    // <= 496px, the usable width of the 512px sign cell.
    const en = sceneLocale === "en";
    // Wing pills widened 7 -> 9.5 m and raised 3.4 -> 3.9 m so the text is
    // legible at the default overview without overlapping the top room row
    // (west 22..212 px, main 537..727, east 945..1135 in SVG space; room
    // columns start at x=225 and the next wing pair is >300 px away).
    return [
      mk("area-west", en ? "WEST WING" : "CÁNH TÂY", "#fde68a", "#713f12", 117, 58, 3.9, 9.5),
      mk("area-main", en ? "MAIN BUILDING" : "TÒA CHÍNH", "#dbe4ee", "#0f172a", 632, 58, 3.9, 9.5),
      mk("area-east-er", en ? "EMERGENCY · EAST" : "CẤP CỨU · ĐÔNG", "#fecaca", "#7f1d1d", 1040, 58, 3.9, 9.5),
      mk("er-yard", en ? "AMBULANCE BAY" : "BÃI XE CỨU THƯƠNG", "#fee2e2", "#991b1b", er.x + er.w / 2, er.y + er.h / 2, 2.8, 6.2),
    ];
  }, [sceneLocale]);
  // PERF v94: 5 <sprite> (5 draw call + 5 CanvasTexture) -> 1 atlas 512x480
  // (5 cell 512x96 xep doc) + 1 InstancedBufferGeometry billboard (1 draw
  // call, 1 texture). Cùng shader/UV inset như atlas nhãn phòng.
  const areaAtlas = useMemo<LabelAtlas | null>(
    () =>
      buildBillboardAtlas(
        areaLabels.map((a) => ({
          position: a.position,
          scale: a.scale,
          paint: (ctx, ox, oy) => drawAreaLabelCell(ctx, a.text, a.bg, a.fg, ox, oy),
        })),
        1,
        512,
        96,
      ),
    [areaLabels],
  );

  // Route ribbon + markers from the LIVE route prop (not the static spec).
  // Marker A parity 2D (DEEPEN-PARITY 30 / HANDOFF-FULLQUYEN 4.6): 2D con
  // ve A tai ENTRANCE_POINT khi route tat (Clinic2DClient fallback). Wrapper
  // truyen route=null khi !showRoute, nen neu chi co route thi A bien mat.
  // Khi !showRoute: chi A, o dung origin cua phong dang chon (capcuu ->
  // ER_ORIGIN_PX nhu buildRoute, con lai MAIN_ORIGIN_PX); ribbon + B an.
  const ribbon = useMemo(() => (showRoute && route ? routeRibbon(route.points) : []), [showRoute, route]);
  const hiddenOriginPx = useMemo(() => {
    const room = selectedId ? roomById(selectedId) : undefined;
    return room?.category === "capcuu" ? ER_ORIGIN_PX : MAIN_ORIGIN_PX;
  }, [selectedId]);
  const markers = useMemo(() => {
    if (!route || route.points.length < 2) {
      if (showRoute) return [];
      const ms = routeMarkers(hiddenOriginPx, hiddenOriginPx);
      return ms.slice(0, 1);
    }
    const ms = routeMarkers(route.points[0], route.points[route.points.length - 1]);
    const visible = showRoute ? ms : ms.slice(0, 1);
    return visible;
  }, [showRoute, route, hiddenOriginPx]);
  // PERF v94: A/B markers — 2 sprite texture -> 1 atlas 256x128 (2 cell 128x128)
  // billboard instanced; 2 base + 2 pole mesh -> 2 InstancedMesh (instanceColor).
  // Route bat: 6 draw call -> 3; route tat (chi A): 3 -> 3 (khong hoi quy).
  const lowMarker = labelCulling && isForecourt(selectedId);
  const markerAtlas = useMemo<LabelAtlas | null>(
    () =>
      buildBillboardAtlas(
        markers.map((m) => ({
          position: [m.position.x, lowMarker ? 0.85 : 2.25, m.position.z] as [number, number, number],
          scale: lowMarker ? [0.72, 0.72] as [number, number] : [1.35, 1.35] as [number, number],
          paint: (ctx, ox, oy) => drawLetterCell(ctx, m.label, m.color, ox, oy),
        })),
        markers.length,
        128,
        128,
      ),
    [markers, lowMarker],
  );
  const markerBaseGeometry = useMemo(() => new THREE.CylinderGeometry(0.55, 0.55, 0.07, 24), []);
  const markerPoleGeometry = useMemo(() => new THREE.CylinderGeometry(0.045, 0.045, 2.0, 8), []);
  const markerBaseMaterial = useMemo(
    () => new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.8, metalness: 0 }),
    [],
  );
  const markerPoleMaterial = useMemo(
    () => new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.75, depthWrite: false }),
    [],
  );
  const markerBaseRef = useRef<THREE.InstancedMesh | null>(null);
  const markerPoleRef = useRef<THREE.InstancedMesh | null>(null);
  useLayoutEffect(() => {
    const matrix = new THREE.Matrix4();
    const color = new THREE.Color();
    const base = markerBaseRef.current;
    const pole = markerPoleRef.current;
    if (base) {
      markers.forEach((m, i) => {
        matrix.makeTranslation(m.position.x, 0.12, m.position.z);
        base.setMatrixAt(i, matrix);
        base.setColorAt(i, color.set(m.color));
      });
      base.count = markers.length;
      base.instanceMatrix.needsUpdate = true;
      if (base.instanceColor) base.instanceColor.needsUpdate = true;
      base.frustumCulled = false;
      base.castShadow = false;
      base.receiveShadow = false;
    }
    if (pole) {
      markers.forEach((m, i) => {
        const height = lowMarker ? 0.35 : 1;
        matrix.makeScale(1, height, 1).setPosition(m.position.x, height, m.position.z);
        pole.setMatrixAt(i, matrix);
        pole.setColorAt(i, color.set(m.color));
      });
      pole.count = markers.length;
      pole.instanceMatrix.needsUpdate = true;
      if (pole.instanceColor) pole.instanceColor.needsUpdate = true;
      pole.frustumCulled = false;
      pole.castShadow = false;
      pole.receiveShadow = false;
    }
  }, [markers, lowMarker]);

  // Route ribbon merged (PERF-RIBBON.md): N segment boxes + N joint cylinders
  // baked into ONE geometry (route bật 2N+4 -> 5 draw calls). Geometry
  // identical to the old per-segment meshes (position/rotation/size unchanged);
  // rebuilt only when [route, showRoute] changes via the ribbon memo.
  const ribbonGeometry = useMemo(() => {
    if (!ribbon.length) return null;
    const geos: THREE.BufferGeometry[] = [];
    ribbon.forEach((seg, i) => {
      const len = Math.max(0.05, Math.hypot(seg.b.x - seg.a.x, seg.b.z - seg.a.z));
      const joint = i > 0 ? ribbon[i - 1].b : seg.a;
      const box = new THREE.BoxGeometry(1, 1, 1);
      const quat = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(0, -Math.atan2(seg.b.z - seg.a.z, seg.b.x - seg.a.x), 0),
      );
      box.applyMatrix4(
        new THREE.Matrix4().compose(
          new THREE.Vector3((seg.a.x + seg.b.x) / 2, seg.y + 0.025, (seg.a.z + seg.b.z) / 2),
          quat,
          new THREE.Vector3(len, 0.05, seg.widthM),
        ),
      );
      geos.push(box);
      const cyl = new THREE.CylinderGeometry(seg.widthM / 2, seg.widthM / 2, 0.05, 20);
      cyl.translate(joint.x, seg.y + 0.025, joint.z);
      geos.push(cyl);
    });
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    return merged;
  }, [ribbon]);

  // HIDDEN26 (HIDDEN-ROUTE P1): static direction chevrons. One InstancedMesh
  // (+1 draw call, only while showRoute) of flattened cones at each ribbon
  // segment midpoint, yawed exactly like the ribbon boxes above
  // (-atan2(dz, dx)) so the tip points a->b (origin -> destination, the
  // route point order). No animation / useFrame of its own: matrices are
  // baked in a layout effect, so frameloop="demand" idle cost stays 0.
  // Segments shorter than 0.7 m get no chevron (a 0.5 m wedge would spill
  // past the joint). No collider, raycast off — picking stays with the
  // pick proxies.
  const chevronSegs = useMemo(
    () =>
      showRoute
        ? ribbon.filter((seg) => Math.hypot(seg.b.x - seg.a.x, seg.b.z - seg.a.z) >= 0.7)
        : [],
    [showRoute, ribbon],
  );
  const chevronMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const chevronGeometry = useMemo(() => {
    // Cone tip +Y -> rotateZ(-90deg) maps it to +X (ribbon length axis), then
    // flatten Y so the wedge lies flat on the ribbon (0.6 m wide x ~0.12 m thick).
    const g = new THREE.ConeGeometry(0.3, 0.5, 16);
    g.rotateZ(-Math.PI / 2);
    g.scale(1, 0.2, 1);
    return g;
  }, []);
  const chevronMaterial = useMemo(
    () => new THREE.MeshBasicMaterial({ color: "#ffffff" }),
    [],
  );
  useLayoutEffect(() => {
    const mesh = chevronMeshRef.current;
    if (!mesh) return;
    const matrix = new THREE.Matrix4();
    const quaternion = new THREE.Quaternion();
    const euler = new THREE.Euler();
    const position = new THREE.Vector3();
    const scale = new THREE.Vector3(1, 1, 1);
    chevronSegs.forEach((seg, i) => {
      euler.set(0, -Math.atan2(seg.b.z - seg.a.z, seg.b.x - seg.a.x), 0);
      quaternion.setFromEuler(euler);
      // Ribbon top is seg.y + 0.05 (centre seg.y+0.025, height 0.05); sit the
      // wedge centre 0.03 above it so its base embeds slightly, no z-fight.
      position.set((seg.a.x + seg.b.x) / 2, seg.y + 0.08, (seg.a.z + seg.b.z) / 2);
      matrix.compose(position, quaternion, scale);
      mesh.setMatrixAt(i, matrix);
    });
    mesh.count = chevronSegs.length;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
  }, [chevronSegs]);


  const selectedRoom = roomById(selectedId);
  const selectedWorld = useMemo(
    () => (selectedRoom ? rectToWorld(selectedRoom.rect) : null),
    [selectedRoom],
  );
  // PERF v94: 2 lineSegments (khung thể tích + khung sàn) -> 1 geometry gộp
  // (dịch sẵn về toạ độ local của group đặt tại [cx, 0, cz]). Màu từng phần
  // giữ nguyên bằng vertexColors (#059669 khung hộp, #34d399 khung sàn).
  const selectionFrameGeometry = useMemo(() => {
    if (!selectedWorld) return null;
    const h = Math.max(WALL_H * wallHeightScale + 0.1, 0.2);
    const box = new THREE.BoxGeometry(selectedWorld.w + 0.3, h, selectedWorld.d + 0.3);
    const edges = new THREE.EdgesGeometry(box);
    box.dispose();
    const floorBox = new THREE.BoxGeometry(selectedWorld.w + 0.24, 0.1, selectedWorld.d + 0.24);
    const floorEdges = new THREE.EdgesGeometry(floorBox);
    floorBox.dispose();
    const paintEdges = (geo: THREE.BufferGeometry, hex: string) => {
      const pos = geo.getAttribute("position");
      const col = new THREE.Color(hex);
      const arr = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        arr[i * 3] = col.r;
        arr[i * 3 + 1] = col.g;
        arr[i * 3 + 2] = col.b;
      }
      geo.setAttribute("color", new THREE.BufferAttribute(arr, 3));
      return geo;
    };
    edges.translate(0, h / 2, 0);
    floorEdges.translate(0, 0.09, 0);
    paintEdges(edges, "#059669");
    paintEdges(floorEdges, "#34d399");
    const merged = mergeGeometries([edges, floorEdges], false);
    edges.dispose();
    floorEdges.dispose();
    return merged;
  }, [selectedWorld, wallHeightScale]);

  // Thick accent ring around the selected room plate, built as 4 bars in the
  // group's local space (already centred on the room). One merged geometry so
  // it stays a single draw call.
  const selectionRingGeometry = useMemo(() => {
    if (!selectedWorld) return null;
    const bar = 0.22; // ring thickness, m
    const w = selectedWorld.w + 0.34;
    const d = selectedWorld.d + 0.34;
    const geos: THREE.BufferGeometry[] = [];
    const addBar = (cx: number, cz: number, bw: number, bd: number) => {
      const g = new THREE.BoxGeometry(bw, 0.04, bd);
      g.translate(cx, 0, cz);
      geos.push(g);
    };
    addBar(0, d / 2 - bar / 2, w, bar);
    addBar(0, -(d / 2 - bar / 2), w, bar);
    addBar(w / 2 - bar / 2, 0, bar, d - bar * 2);
    addBar(-(w / 2 - bar / 2), 0, bar, d - bar * 2);
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    return merged;
  }, [selectedWorld]);

  // Hover highlight: thin sky outline over the room under the mouse so the
  // 3D map communicates "clickable" before the first click. Skipped for the
  // already-selected room (selection has its own emerald frame + beacon).
  const hoverRoom = hoverId && hoverId !== selectedId ? roomById(hoverId) : null;
  const hoverWorld = useMemo(
    () => (hoverRoom ? rectToWorld(hoverRoom.rect) : null),
    [hoverRoom],
  );
  const hoverEdges = useMemo(() => {
    if (!hoverWorld) return null;
    const h = Math.max(WALL_H * wallHeightScale + 0.14, 0.24);
    const box = new THREE.BoxGeometry(hoverWorld.w + 0.36, h, hoverWorld.d + 0.36);
    const edges = new THREE.EdgesGeometry(box);
    box.dispose();
    return edges;
  }, [hoverWorld, wallHeightScale]);
  useEffect(() => {
    const all = hoverEdges ? [hoverEdges] : [];
    return () => all.forEach(disposeOnce);
  }, [hoverEdges]);

  // Dispose every GPU resource created above in the scope that owns its lifetime.
  // Static resources live for the component lifetime; resources rebuilt from
  // props (walls on wallHeightScale, selection edges, route ribbon/markers) are
  // disposed only when their own memo replaces them. One shared cleanup effect
  // previously depended on [selectionEdges, markers, ...], so selecting a room
  // or toggling the route disposed the live walls/floors/label atlas and forced
  // the whole scenery to be re-uploaded to the GPU.
  useEffect(() => {
    const all = [
      leafGeometry,
      pickGeometry,
      pickMaterial,
      floorGeometry,
      floorMaterial,
      chevronGeometry,
      chevronMaterial,
      ...(labelAtlas ? [labelAtlas.geometry, labelAtlas.material, labelAtlas.texture] : []),
      ...(areaAtlas ? [areaAtlas.geometry, areaAtlas.material, areaAtlas.texture] : []),
      markerBaseGeometry,
      markerPoleGeometry,
      markerBaseMaterial,
      markerPoleMaterial,
    ];
    return () => all.forEach(disposeOnce);
  }, [leafGeometry, pickGeometry, pickMaterial, floorGeometry, floorMaterial, chevronGeometry, chevronMaterial, labelAtlas, areaAtlas, markerBaseGeometry, markerPoleGeometry, markerBaseMaterial, markerPoleMaterial]);
  useEffect(() => {
    const all = groundGeometry ? [groundGeometry] : [];
    return () => all.forEach(disposeOnce);
  }, [groundGeometry]);
  useEffect(() => {
    const all = wallGeometry ? [wallGeometry] : [];
    return () => all.forEach(disposeOnce);
  }, [wallGeometry]);
  useEffect(() => {
    const all = ribbonGeometry ? [ribbonGeometry] : [];
    return () => all.forEach(disposeOnce);
  }, [ribbonGeometry]);
  useEffect(() => {
    const all = selectionFrameGeometry ? [selectionFrameGeometry] : [];
    return () => all.forEach(disposeOnce);
  }, [selectionFrameGeometry]);
  useEffect(() => {
    const all = selectionRingGeometry ? [selectionRingGeometry] : [];
    return () => all.forEach(disposeOnce);
  }, [selectionRingGeometry]);
  useEffect(() => {
    const all = markerAtlas ? [markerAtlas.geometry, markerAtlas.material, markerAtlas.texture] : [];
    return () => all.forEach(disposeOnce);
  }, [markerAtlas]);

  // P2-B: room id from the raycast instance index (== CLINIC_ROOMS index).
  // Guard undefined: non-instanced hits / R3F builds without instanceId must
  // no-op, never select CLINIC_ROOMS[undefined] or throw.
  const pick = (e: ThreeEvent<MouseEvent>) => {
    const id = e.instanceId != null ? CLINIC_ROOMS[e.instanceId]?.id : undefined;
    if (!id) return;
    if (e.delta < 6) { // drag-orbit must not select (R3F provides pointer delta)
      e.stopPropagation();
      onSelectRoom(id, "mesh");
    }
  };
  const pickDouble = (e: ThreeEvent<MouseEvent>) => {
    const id = e.instanceId != null ? CLINIC_ROOMS[e.instanceId]?.id : undefined;
    if (!id) return;
    e.stopPropagation();
    onZoomRoom(id);
  };
  // Hover only for mouse (touch has no hover; synthesised pointermove would
  // leave a stuck outline after a tap). Ignore while dragging so orbit/pan
  // does not thrash React state or the cursor.
  const pickHover = (e: ThreeEvent<PointerEvent>) => {
    const pe = e.nativeEvent;
    if (pe && (pe.pointerType !== "mouse" || pe.buttons !== 0)) return;
    const id = e.instanceId != null ? CLINIC_ROOMS[e.instanceId]?.id : undefined;
    if (id) {
      if (id !== hoverId) setHoverId(id);
    } else if (hoverId) {
      setHoverId(null);
    }
  };
  const clearHover = (e?: ThreeEvent<PointerEvent>) => {
    const pe = e?.nativeEvent;
    if (pe && pe.pointerType !== "mouse") return;
    if (hoverId) setHoverId(null);
  };

  // Culling nhan theo khoang cach camera — chi khi wrapper bat labelCulling
  // (thuong la mode === "walk"). Ghi thang thuoc tinh iVisible (1 float/
  // instance), khong re-render React. Khi tat: khoi phuc dung logic loc cu.
  // Shadow map tĩnh (ClinicSceneR3F đặt autoUpdate=false): vật castShadow chỉ
  // đổi hình khi wallHeightScale đổi (overview 0.42 <-> walk 1: tường + cánh
  // cửa scale lại). useFrame chạy TRƯỚC gl.render của R3F nên bật needsUpdate
  // ở đây vừa bảo đảm frame đầu có bóng, vừa vẽ lại đúng frame đầu sau khi
  // đổi mode; các frame chỉ đổi camera (orbit/walk) bỏ toàn bộ shadow pass.
  // v97: walk-mode label readability. Room labels are 2.6 m wide billboards at
  // y=2.25; standing 2-4 m from a doorway (e.g. P704 from the main gate) made
  // the card fill the viewport (gate baseline: 8.1% of all pixels, ~50% wide).
  // In walk (labelCulling=true) cap the angular WIDTH of every label to 15% of
  // the viewport by scaling its iScale instance attribute by distance
  // (factor = 0.30 * d * tanHalfH / worldW); far labels keep their full world
  // size (factor clamps at 1 beyond the 12 m cull range). With 15% width a
  // 2-line card is ~1.8% of viewport area, so at most two visible doorway
  // labels stay under 4.5% (gate_v97 threshold). Area signs get the
  // same treatment (26% width cap) and hidden when the camera is inside them.
  // v99: the width cap alone leaves labels tiny on narrow canvases (mobile
  // canvas is ~356 CSS px wide -> 15% = 53 px; the 0.16 cell line font is
  // ~5 px, unreadable). Floor the capped width at a legible pixel width,
  // computed from the canvas CSS width; on wide desktop (>=640px) the 15%
  // cap is already above that floor so pixels are unchanged. Same floor for
  // area signs, and route A/B markers now use the same walk-only cap/hide
  // (a 1.35 m billboard at 2.8 m filled 76% of the desktop width; at the
  // origin it was hidden only because the plane passed through the camera).
  // Overview (cull=false) always restores factor 1 / visible 1.
  const shadowScaleRef = useRef<number | null>(null);
  useFrame(({ camera, gl }) => {
    if (shadowScaleRef.current !== wallHeightScale) {
      shadowScaleRef.current = wallHeightScale;
      gl.shadowMap.needsUpdate = true;
    }
    const { labelCulling: cull, selectedId: sel, filtering: filt, matchIds: matches } = cullingRef.current;
    const camPos = camera.position;
    const persp = camera as THREE.PerspectiveCamera;
    const tanH = Math.tan((persp.fov * Math.PI) / 360) * persp.aspect;
    const vw = Math.max(1, gl.domElement.clientWidth || 1);
    const labelCoeff = Math.max(0.30, (2 * 96) / vw);
    const areaCoeff = Math.max(0.52, (2 * 110) / vw);
    const markerCoeff = Math.max(0.30, (2 * 72) / vw);
    if (labelAtlas?.fullUv) {
      const uv = labelAtlas.geometry.getAttribute("iUvRect") as THREE.InstancedBufferAttribute;
      const full = labelAtlas.fullUv;
      const textureHeight = labelAtlas.texture.image.height;
      let uvChanged = false;
      // Desktop overview: aim for 64 CSS px per card, capped at 3.51 m
      // against the 6.25 m column pitch. Limit close-ups to 156 CSS px.
      const overviewWidth = !cull && vw >= 768 ? (2 * 64 * tanH) / vw : 0;
      if (!cull) camera.updateMatrixWorld(); // Demand frames can end immediately after a camera jump.
      const view = camera.matrixWorldInverse.elements;
      const attr = labelAtlas.geometry.getAttribute("iVisible") as THREE.InstancedBufferAttribute;
      const arr = attr.array as Float32Array;
      const scaleAttr = labelAtlas.geometry.getAttribute("iScale") as THREE.InstancedBufferAttribute;
      const sc = scaleAttr.array as Float32Array;
      const base = labelAtlas.baseScale;
      let dirty = false;
      let dirtyScale = false;
      const labels = spec.labels;
      for (let i = 0; i < labels.length; i++) {
        const label = labels[i];
        const dimmed = filt && !matches.has(label.roomId) && label.roomId !== sel;
        const dx = label.position.x - camPos.x;
        const dz = label.position.z - camPos.z;
        const d2 = dx * dx + dz * dz;
        let v = 1;
        if (dimmed || (cull && isForecourt(label.roomId) && d2 < 64)) {
          v = 0;
        } else if (cull && label.roomId !== sel) {
          // 12 m outer (imperative parity), 0.5 m inner (don't paste a sign on
          // the camera when standing inside its plane).
          v = d2 < 144 && d2 > 0.25 ? 1 : 0;
        }
        let f = 1;
        let compact = false;
        if (cull) {
          const d = Math.sqrt(d2);
          f = Math.min(1, Math.max(0.05, (labelCoeff * d * tanH) / Math.max(label.worldW, 1e-3)));
        } else {
          const { x, y, z } = label.position;
          const depth = -(view[2] * x + view[6] * y + view[10] * z + view[14]);
          const maxWidth = Math.min(156, vw * 0.36);
          const cap = (2 * maxWidth * tanH * Math.max(0, depth)) / (vw * label.worldW);
          f = Math.min(cap, 1.35, Math.max(1, (overviewWidth * depth) / label.worldW));
          const pixels = label.worldW * vw / (2 * tanH * Math.max(0.01, depth));
          compact = pixels * f < 44;
          if (compact) f = Math.min(1.85, 40 / pixels);
        }
        const k = i * 4;
        const top = full[k + 3] - (compact ? (ATLAS_CELL_H - CODE_HEIGHT) / textureHeight : 0);
        if (Math.abs(uv.getW(i) - top) > 1e-6) {
          uv.setY(i, compact ? top - (CODE_HEIGHT - 4) / textureHeight : full[k + 1]);
          uv.setW(i, top);
          uvChanged = true;
        }
        if (arr[i] !== v) { arr[i] = v; dirty = true; }
        const sx = base[i * 2] * f;
        const sy = compact ? sx * CODE_HEIGHT / ATLAS_CELL_W : base[i * 2 + 1] * f;
        if (Math.abs(sc[i * 2] - sx) > 1e-4 || Math.abs(sc[i * 2 + 1] - sy) > 1e-4) {
          sc[i * 2] = sx;
          sc[i * 2 + 1] = sy;
          dirtyScale = true;
        }
      }
      if (uvChanged) uv.needsUpdate = true;
      if (dirty) attr.needsUpdate = true;
      if (dirtyScale) scaleAttr.needsUpdate = true;
    }
    if (areaAtlas) {
      const attr = areaAtlas.geometry.getAttribute("iVisible") as THREE.InstancedBufferAttribute;
      const arr = attr.array as Float32Array;
      const scaleAttr = areaAtlas.geometry.getAttribute("iScale") as THREE.InstancedBufferAttribute;
      const sc = scaleAttr.array as Float32Array;
      const posAttr = areaAtlas.geometry.getAttribute("iPos") as THREE.InstancedBufferAttribute;
      const pp = posAttr.array as Float32Array;
      const base = areaAtlas.baseScale;
      let dirty = false;
      let dirtyScale = false;
      for (let i = 0; i < areaLabels.length; i++) {
        const dx = pp[i * 3] - camPos.x;
        const dz = pp[i * 3 + 2] - camPos.z;
        const d2 = dx * dx + dz * dz;
        const v = cull && d2 < 0.64 ? 0 : 1;
        let f = 1;
        if (cull) {
          const d = Math.sqrt(d2);
          f = Math.min(1, Math.max(0.05, (areaCoeff * d * tanH) / Math.max(base[i * 2], 1e-3)));
        }
        if (arr[i] !== v) { arr[i] = v; dirty = true; }
        const sx = base[i * 2] * f;
        const sy = base[i * 2 + 1] * f;
        if (Math.abs(sc[i * 2] - sx) > 1e-4 || Math.abs(sc[i * 2 + 1] - sy) > 1e-4) {
          sc[i * 2] = sx;
          sc[i * 2 + 1] = sy;
          dirtyScale = true;
        }
      }
      if (dirty) attr.needsUpdate = true;
      if (dirtyScale) scaleAttr.needsUpdate = true;
    }
    if (markerAtlas) {
      const attr = markerAtlas.geometry.getAttribute("iVisible") as THREE.InstancedBufferAttribute;
      const arr = attr.array as Float32Array;
      const scaleAttr = markerAtlas.geometry.getAttribute("iScale") as THREE.InstancedBufferAttribute;
      const sc = scaleAttr.array as Float32Array;
      const posAttr = markerAtlas.geometry.getAttribute("iPos") as THREE.InstancedBufferAttribute;
      const pp = posAttr.array as Float32Array;
      const base = markerAtlas.baseScale;
      let dirty = false;
      let dirtyScale = false;
      for (let i = 0; i < markers.length; i++) {
        const dx = pp[i * 3] - camPos.x;
        const dz = pp[i * 3 + 2] - camPos.z;
        const d2 = dx * dx + dz * dz;
        const v = cull && d2 < 0.2 ? 0 : 1;
        let f = 1;
        if (cull) {
          const d = Math.sqrt(d2);
          f = Math.min(1, Math.max(0.05, (markerCoeff * d * tanH) / Math.max(base[i * 2], 1e-3)));
        }
        if (arr[i] !== v) { arr[i] = v; dirty = true; }
        const sx = base[i * 2] * f;
        const sy = base[i * 2 + 1] * f;
        if (Math.abs(sc[i * 2] - sx) > 1e-4 || Math.abs(sc[i * 2 + 1] - sy) > 1e-4) {
          sc[i * 2] = sx;
          sc[i * 2 + 1] = sy;
          dirtyScale = true;
        }
      }
      if (dirty) attr.needsUpdate = true;
      if (dirtyScale) scaleAttr.needsUpdate = true;
    }
  });

  return (
    <group name="clinic3d-scenery">
      {/* Sky dome + three-point daylight rig. The key light casts soft shadows
          (root Canvas shadows="soft"); fill keeps shaded faces readable. */}
      <SkyDome />
      {/* Warm sky / cool ground bounce: lifts shaded wall faces and the floor
          without flattening the key light. Tuned (0.5 -> 0.62) together with
          the fill so greys stay readable across the 48 category floors. */}
      <hemisphereLight args={["#fff6e8", "#adbbcb", 0.62]} />
      {/* Soft floor bounce (keeps undersides of desks/beds from dropping to
          black; 1 extra light, no shadow cost). */}
      <ambientLight intensity={0.16} color="#eef4fb" />
      <directionalLight
        position={[28, 60, 28]}
        intensity={2.25}
        color="#fff1dc"
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-camera-left={-38}
        shadow-camera-right={38}
        shadow-camera-top={38}
        shadow-camera-bottom={-38}
        shadow-camera-near={1}
        shadow-camera-far={160}
      />
      {/* Cool fill from the opposite corner: gives shaded faces a distinct
          blue-grey tone so lit vs. shaded sides of walls read as volume. */}
      <directionalLight position={[-34, 26, -30]} intensity={0.52} color="#d2e3ff" />

      {/* Contact shadow under the building footprint (1 transparent quad). */}
      <ContactShadow />

      {/* Ground plate: 260 m dark gradient quad under the 90 x 62.8 m apron, so
          the plate has a horizon and the building reads as a model on a table.
          1 draw call, no shadow work. */}
      <GroundPlate />

      {/* Ground: outdoor apron/slab/entrance/ER yard + corridor floors +
          doorway thresholds in ONE merged vertex-coloured mesh (PERF v97,
          was 5 draw calls). Flat diffuse, receiveShadow only. */}
      {groundGeometry && (
        <mesh geometry={groundGeometry} receiveShadow>
          {/* Ground/corridor: rough satin concrete, slightly less matte than
              the room floors so the white corridor lanes separate from the
              category-tinted room floors. */}
          <meshStandardMaterial color="#ffffff" vertexColors roughness={0.86} metalness={0.02} />
        </mesh>
      )}

      {/* Room floors: P2-A one InstancedMesh (unit box scaled w x 0.045 x d,
          instanceColor from roomFinish, dimming as colour fade — matrices and
          colours set in layout effects above). Raycast off: picking owned
          by the P2-B pick proxies below. */}
      {CLINIC_ROOMS.length > 0 && (
        <instancedMesh
          ref={floorMeshRef}
          args={[floorGeometry, floorMaterial, CLINIC_ROOMS.length]}
          dispose={null}
          frustumCulled={false}
          castShadow={false}
          receiveShadow
          raycast={() => null}
        />
      )}

      {labelCulling && <DoorCodes locale={sceneLocale} calls={props.calls} />}

      {/* Walls: ONE merged mesh over all categories (PERF v94) */}
      {wallGeometry && (
        <mesh geometry={wallGeometry} material={structureMaterial} castShadow receiveShadow />
      )}

      {/* Door leaves: P1-B one InstancedMesh from hinge jamb, matrices set
          in useLayoutEffect from hinge/angleRad/wallHeightScale */}
      {labelCulling ? (
        <Doors
          states={props.doorStates}
          onDoor={props.onDoor}
          openDoorId={props.openDoorId}
          closedDoorId={props.closedDoorId}
          reducedMotion={props.reducedMotion}
        />
      ) : spec.doorLeaves.length > 0 && (
        <instancedMesh
          ref={leafMeshRef}
          args={[leafGeometry, structureMaterial, spec.doorLeaves.length]}
          frustumCulled={false}
          castShadow
          receiveShadow
          raycast={() => null}
        />
      )}

      {/* Room labels: HIDDEN28-LABELATLAS — 48 nhan phong trong 1 atlas
          texture + 1 InstancedBufferGeometry billboard (1 draw call, thay
          48 sprite/48 call). renderOrder=20, depthTest=true,
          depthWrite=false giu nguyen nhu sprite cu: tuong that che nhan
          phong khac; o overview tuong ha thap nen nhan van doc duoc.
          iVisible lo loc dim + cull walk 12m (useFrame o tren). */}
      {labelAtlas && (
        <mesh
          geometry={labelAtlas.geometry}
          material={labelAtlas.material}
          renderOrder={20}
          frustumCulled={false}
          castShadow={false}
          receiveShadow={false}
          raycast={() => null}
        />
      )}

      {/* Lane25: 4 area signs (west/main/east + ER yard) — PERF v94
          one instanced atlas billboard (1 draw call, was 5 sprites). renderOrder
          19 < room labels 20; depthTest like room labels; raycast off. */}
      {areaAtlas && (
        <mesh
          geometry={areaAtlas.geometry}
          material={areaAtlas.material}
          renderOrder={19}
          frustumCulled={false}
          castShadow={false}
          receiveShadow={false}
          raycast={() => null}
        />
      )}

      {/* Pick proxies: P2-B one InstancedMesh over all rooms (one instance per
          CLINIC_ROOMS entry). PERF v97: visible={false} so the renderer skips
          it entirely (was 1 main draw call of colorWrite=false geometry).
          three r186 Raycaster only checks layers (Raycaster.js intersect()),
          not object.visible, and R3F events call raycaster.intersectObject
          directly, so pressing/clicking still raycasts this mesh
          (gate_v97: canvas click picks P101). Material stays raycast-only
          (colorWrite/depthWrite false, opacity 0) in case visibility flips. */}
      {CLINIC_ROOMS.length > 0 && (
        <instancedMesh
          ref={pickMeshRef}
          args={[pickGeometry, pickMaterial, CLINIC_ROOMS.length]}
          dispose={null}
          visible={false}
          renderOrder={-1}
          frustumCulled={false}
          castShadow={false}
          receiveShadow={false}
          onClick={pick}
          onDoubleClick={pickDouble}
          onPointerMove={pickHover}
          onPointerOut={clearHover}
        />
      )}

      {/* Hover: sky outline around the room under a mouse pointer */}
      {hoverWorld && hoverEdges && (
        <lineSegments
          geometry={hoverEdges}
          position={[hoverWorld.cx, (WALL_H * wallHeightScale + 0.14) / 2, hoverWorld.cz]}
          renderOrder={25}
        >
          <lineBasicMaterial color="#0ea5e9" transparent opacity={0.85} />
        </lineSegments>
      )}

      {/* Selection: emerald edges around the room volume + bright floor frame
          + a translucent vertical beacon so the chosen room is easy to find
          from the full-floor overview. Static: demand frameloop idle cost 0. */}
      {selectedWorld && selectionFrameGeometry && (
        <group name="clinic3d-selection" visible={!labelCulling}>
          <lineSegments
            geometry={selectionFrameGeometry}
            position={[selectedWorld.cx, 0, selectedWorld.cz]}
          >
            <lineBasicMaterial vertexColors />
          </lineSegments>
          {/* Accent border: a thick emerald ring drawn as 4 thin bars around the
              room plate. A lineSegments outline is one pixel wide on most
              drivers and was unreadable at overview distance; bars have real
              world thickness. 1 merged geometry, 1 draw call. */}
          {selectionRingGeometry && (
            <mesh geometry={selectionRingGeometry} position={[selectedWorld.cx, 0.072, selectedWorld.cz]} raycast={() => null}>
              <meshBasicMaterial color="#059669" />
            </mesh>
          )}
          {/* Raised plate: a brighter emerald wash on the selected room floor,
              stacked just above the ring so the whole thing reads as one tile
              standing proud of the plan instead of a hairline outline. */}
          <mesh position={[selectedWorld.cx, 0.078, selectedWorld.cz]} raycast={() => null}>
            <boxGeometry args={[selectedWorld.w + 0.24, 0.03, selectedWorld.d + 0.24]} />
            <meshBasicMaterial color="#059669" transparent opacity={0.18} depthWrite={false} />
          </mesh>
          <mesh position={[selectedWorld.cx, 0.088, selectedWorld.cz]} raycast={() => null}>
            <boxGeometry args={[selectedWorld.w + 0.06, 0.02, selectedWorld.d + 0.06]} />
            <meshBasicMaterial color="#10b981" transparent opacity={0.3} depthWrite={false} />
          </mesh>
          <mesh position={[selectedWorld.cx, 2.15, selectedWorld.cz]} renderOrder={18} raycast={() => null}>
            <cylinderGeometry args={[0.12, 0.12, 4.1, 12, 1, true]} />
            <meshBasicMaterial color="#10b981" transparent opacity={0.32} depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
        </group>
      )}

      {/* Route: merged emerald ribbon (1 mesh, geometry baked above) + A/B markers.
          Khi !showRoute chi marker A (parity 2D fallback), ribbon + B an. */}
      {(showRoute || markers.length > 0) && (
        <group name="clinic3d-route">
          {showRoute && ribbonGeometry && (
            <mesh geometry={ribbonGeometry} raycast={() => null}>
              <meshBasicMaterial color="#007653" toneMapped={false} />
            </mesh>
          )}
          {/* HIDDEN26: static direction wedges, 1 instanced draw call, route-on only */}
          {showRoute && chevronSegs.length > 0 && (
            <instancedMesh
              ref={chevronMeshRef}
              args={[chevronGeometry, chevronMaterial, chevronSegs.length]}
              frustumCulled={false}
              castShadow={false}
              receiveShadow={false}
              raycast={() => null}
            />
          )}
          {/* PERF v94: A/B markers — 1 InstancedMesh đế (màu instance), 1
              InstancedMesh cột, 1 atlas billboard chữ A/B (tổng 3 draw call,
              trước là 3/marker). Vị trí/tỉ lệ/màu giữ nguyên bản cũ. */}
          {markers.length > 0 && (
            <>
              <instancedMesh
                ref={markerBaseRef}
                args={[markerBaseGeometry, markerBaseMaterial, markers.length]}
                dispose={null}
                frustumCulled={false}
                castShadow={false}
                receiveShadow={false}
                raycast={() => null}
              />
              <instancedMesh
                ref={markerPoleRef}
                args={[markerPoleGeometry, markerPoleMaterial, markers.length]}
                dispose={null}
                frustumCulled={false}
                castShadow={false}
                receiveShadow={false}
                raycast={() => null}
              />
              {markerAtlas && (
                <mesh
                  geometry={markerAtlas.geometry}
                  material={markerAtlas.material}
                  renderOrder={30}
                  frustumCulled={false}
                  castShadow={false}
                  receiveShadow={false}
                  raycast={() => null}
                />
              )}
            </>
          )}
        </group>
      )}
    </group>
  );
}
