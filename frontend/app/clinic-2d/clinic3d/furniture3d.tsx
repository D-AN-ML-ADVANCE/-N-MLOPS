"use client";

/**
 * furniture3d.tsx — R3F renderer for ./furnitureSpec (lane furniture-r3f).
 *
 * Render INSIDE the same R3F <Canvas> as ClinicScenery/CameraRig:
 *
 *   <ClinicFurniture />                       // all 48 rooms + outdoor
 *   <ClinicFurniture visible={false} />       // render nothing
 *   <ClinicFurniture objects={customList} />  // optional override (tests/root)
 *
 * Contract: see `_clinic2d_safe/lane25/furniture/FURNITURE-RENDER.md`.
 * Source of truth for data: `buildAllFurniture(CLINIC_ROOMS)` from
 * ./furnitureSpec (deterministic, renderer-agnostic). This file only turns
 * that data into instanced boxes; it does not place furniture itself.
 *
 * Filtering/dimming (matchIds etc.) is intentionally NOT done here:
 * scenery owns dimming the floor, furniture always renders in full.
 */

import { useDisplayGroups } from './useDisplayGroups';
import { boardLabels, type BoardLine } from '../LiveBoard';
import { useEffect, useState, useLayoutEffect, useMemo, useRef, Suspense } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { useGLTF } from "@react-three/drei";
import { BatchLOD } from "./BatchLOD";
import { hiddenByWall } from "./lineOfSight";
import { useThree, type ThreeEvent } from "@react-three/fiber";
import { CLINIC_ROOMS, ROOM_FURNITURE } from "@/lib/clinic2d-data";
import {
  buildAllFurniture,
  FURNITURE_KINDS,
  type FurnitureKind,
  type FurnitureObject,
} from "./furnitureSpec";

// HIDDEN26: cheap parity extras derived from objects already placed.
// Visual-only (collider:false in spec), no new placement/conflict pass:
// each extra sits on or beside its anchor object, so walkways do not narrow.
const VISUAL_EXTRA_KINDS: ReadonlySet<FurnitureKind> = new Set([
  "bed_pillow", "iv_pole", "iv_bag", "wall_screen",
]);

// Audit vòng54: cleanup có thể chạy lại (StrictMode double-effect) với cùng
// geometry/material đã memo; dispose phải idempotent.
const disposedObjects = new WeakSet<object>();
function disposeOnce(resource: { dispose: () => void }) {
  if (disposedObjects.has(resource)) return;
  disposedObjects.add(resource);
  resource.dispose();
}

function extraObject(
  kind: FurnitureKind,
  anchor: FurnitureObject,
  dx: number,
  dz: number,
): FurnitureObject {
  const def = FURNITURE_KINDS[kind];
  return {
    kind, roomId: anchor.roomId,
    cx: anchor.cx + dx, cz: anchor.cz + dz,
    w: def.w, d: def.d, h: def.h, y0: def.y0,
    rotDeg: anchor.rotDeg, colorTag: def.color,
    collider: false, wallMount: def.wallMount,
  };
}

/**
 * Pillows on every bed, IV pole+bag beside beds in infusion/emergency
 * rooms (2D draws an IV stand at every infusion bed), and one wall
 * screen per room that has a projector (waiting/classroom) or a
 * reception/info counter (2D queue-number / info displays).
 */
export function deriveVisualExtras(objects: FurnitureObject[]): FurnitureObject[] {
  const out: FurnitureObject[] = [];
  const screened = new Set<string>();
  const ivCount = new Map<string, number>();
  for (const o of objects) {
    if (VISUAL_EXTRA_KINDS.has(o.kind)) continue;
    const rotated = o.rotDeg === 90;
    if (o.kind === "bed") {
      // Head end = -length axis, inset 0.32m from the end, on top of the bed.
      const inset = o.w / 2 - 0.32;
      out.push(extraObject("bed_pillow", o, rotated ? 0 : -inset, rotated ? -inset : 0));
      const fk = ROOM_FURNITURE[o.roomId];
      const isIvRoom = fk === "infusion" || fk === "emergency";
      const n = ivCount.get(o.roomId) ?? 0;
      if (isIvRoom && n < 3) {
        ivCount.set(o.roomId, n + 1);
        // Beside the bed (+width side), toward the head half.
        const side = o.d / 2 + 0.14;
        const along = -(o.w / 2 - 0.55);
        const dx = rotated ? side : along;
        const dz = rotated ? along : side;
        out.push(extraObject("iv_pole", o, dx, dz));
        out.push(extraObject("iv_bag", o, dx, dz));
      }
    }
    if (o.kind === "projector" && !screened.has(o.roomId)) {
      screened.add(o.roomId);
      out.push(extraObject("wall_screen", o, 0, -0.4));
    }
    if (o.kind === "reception_counter" && !screened.has(o.roomId)) {
      const fk = ROOM_FURNITURE[o.roomId];
      if (fk === "reception" || fk === "info") {
        screened.add(o.roomId);
        out.push(extraObject("wall_screen", o, 0, -0.85));
      }
    }
  }
  return out;
}

// HIDDEN29-ASSET (root, thu hẹp sau đo round asset1): chỉ giữ cây sân
// ngoài trời bằng GLB vì đó là nơi asset cải thiện thị giác rõ nhất ở
// overview/walk. Giường/ghế/bàn trong phòng đã thử clone GLB cho từng
// instance nhưng overview vọt 43 -> 330 draw calls (mỗi mẫu nhiều mesh
// riêng) trong khi ảnh cận cảnh bị nhãn che nên lợi ích không xứng chi
// phí; các kind đó quay về hộp instanced theo màu như cũ. Chỉ đổi HÌNH
// VẼ của cây; placement/collider/y0 lấy nguyên từ FurnitureObject. Mẫu
// được chuẩn hoá bằng bounding box thật: trục dài nhất của mẫu khớp trục
// dài nhất của hộp spec, tâm bbox khớp tâm instance, đáy bbox khớp y0.
const ASSET_MODELS: Partial<Record<FurnitureKind, string>> = {
  tree_outdoor: (process.env.NEXT_PUBLIC_RECOVERY_BASE ?? "") + "/clinic3d/models/kenney-nature/tree_detailed.glb",
};

function AssetInstances({ kind, items }: { kind: FurnitureKind; items: FurnitureObject[] }) {
  const url = ASSET_MODELS[kind];
  const gltf = useGLTF(url as string);
  // Static shadow map (ClinicSceneR3F sets autoUpdate=false): the GLB loads
  // asynchronously inside Suspense fallback=null, so the first shadow pass on
  // mount can run before these instanced trees exist (instrumented 3 shadow
  // draws instead of 5). Request one shadow refresh + render as soon as the
  // asset instances are laid out so the initial overview has tree shadows.
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  const shadowMapRef = useRef<{ needsUpdate: boolean } | null>(null);
  // PERF v94: GLB tinh (vd tree_detailed: 2 primitive) truoc day clone scene
  // cho tung item -> moi cay 2 draw call main + 2 shadow (8 cay = 32 call ca
  // hai pass). Nay gom thanh 1 InstancedMesh / primitive: 2 call main + 2
  // shadow cho toan bo cay. Geometry/vat lieu lay nguyen tu gltf cache (KHONG
  // dispose — cache dung chung), ma tran instance = transform item * ma tran
  // primitive, dung dung cong thuc cua <group><primitive> cu (T*R * T*S *
  // matrixWorld cua mesh) nen hinh ve giong tung pixel.
  const parts = useMemo(() => {
    const root = gltf.scene;
    root.updateMatrixWorld(true);
    const out: {
      geometry: THREE.BufferGeometry;
      material: THREE.Material;
      matrix: THREE.Matrix4;
    }[] = [];
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || Array.isArray(mesh.material) || !mesh.geometry) return;
      out.push({
        geometry: mesh.geometry,
        material: mesh.material as THREE.Material,
        matrix: mesh.matrixWorld.clone(),
      });
    });
    return out;
  }, [gltf.scene]);
  // bbox mot lan tren mau goc (nhu ban clone cu)
  const base = useMemo(() => {
    const box = new THREE.Box3().setFromObject(gltf.scene);
    return {
      size: box.getSize(new THREE.Vector3()),
      center: box.getCenter(new THREE.Vector3()),
      minY: box.min.y,
    };
  }, [gltf.scene]);
  const meshRefs = useRef<(THREE.InstancedMesh | null)[]>([]);
  const mergedRef = useRef<THREE.InstancedMesh | null>(null);
  // PERF v97: GLB tree có 2 primitive (woodBark + leafsGreen) cùng tham số PBR
  // (metalness/roughness) và không có texture map: bake part.matrix + vertex
  // colour (= material.color linear) rồi gộp thành 1 geometry + 1 material
  // vertexColors -> 1 InstancedMesh (main 2->1 call, shadow 2->1 call). Nếu
  // GLB sau này khác tham số/texture thì rơi về đường nhiều mesh như cũ.
  const mergedParts = useMemo(() => {
    if (parts.length < 2) return null;
    const mats = parts.map((p) => p.material as THREE.MeshStandardMaterial);
    const m0 = mats[0];
    if (!m0 || !("color" in m0)) return null;
    const sig = (m: THREE.MeshStandardMaterial) =>
      [m.type, m.metalness, m.roughness, m.side, m.transparent, m.opacity, m.depthWrite,
        m.map ? 1 : 0, m.normalMap ? 1 : 0, m.alphaMap ? 1 : 0, m.vertexColors ? 1 : 0,
        m.emissive ? m.emissive.getHexString() : "", m.emissiveIntensity ?? 1].join("|");
    const s0 = sig(m0);
    if (!mats.every((m) => sig(m) === s0)) return null;
    if (m0.map || m0.normalMap || m0.alphaMap || m0.vertexColors) return null;
    const geos = parts.map((p, i) => {
      const g = p.geometry.clone();
      g.applyMatrix4(p.matrix);
      const pos = g.getAttribute("position");
      if (!pos) { g.dispose(); return null; }
      const c = mats[i].color;
      const arr = new Float32Array(pos.count * 3);
      for (let k = 0; k < pos.count; k++) {
        arr[k * 3] = c.r;
        arr[k * 3 + 1] = c.g;
        arr[k * 3 + 2] = c.b;
      }
      g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
      return g;
    });
    if (geos.some((g) => g === null)) { geos.forEach((g) => g?.dispose()); return null; }
    const merged = mergeGeometries(geos as THREE.BufferGeometry[], false);
    geos.forEach((g) => g?.dispose());
    if (!merged) return null;
    const material = new THREE.MeshStandardMaterial({
      color: "#ffffff",
      vertexColors: true,
      metalness: m0.metalness,
      roughness: m0.roughness,
      side: m0.side,
      emissive: m0.emissive ? m0.emissive.clone() : new THREE.Color(0x000000),
      emissiveIntensity: m0.emissiveIntensity ?? 1,
    });
    return { geometry: merged, material };
  }, [parts]);

  useLayoutEffect(() => {
    if (!parts.length) return;
    const one = new THREE.Vector3(1, 1, 1);
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const euler = new THREE.Euler();
    const offset = new THREE.Vector3();
    const uniformScale = new THREE.Vector3();
    const itemGroup = new THREE.Matrix4(); // T(pos) * RY(rot)
    const itemChild = new THREE.Matrix4(); // T(offset) * S(uniform)
    const inst = new THREE.Matrix4();
    const nativeLong = Math.max(base.size.x, base.size.y, base.size.z) || 1;
    const place = (mesh: THREE.InstancedMesh, partMatrix?: THREE.Matrix4) => {
      items.forEach((o, i) => {
        const boxH = o.y0 > 0 ? Math.max(o.h - o.y0, 0.1) : o.h;
        const specLong = Math.max(o.w, boxH, o.d);
        const uniform = specLong / nativeLong;
        const radial = Math.min(o.w / base.size.x, o.d / base.size.z);
        euler.set(0, THREE.MathUtils.degToRad(o.rotDeg), 0);
        quat.setFromEuler(euler);
        pos.set(o.cx, o.y0, o.cz);
        offset.set(-base.center.x * radial, -base.minY * uniform, -base.center.z * radial);
        itemGroup.compose(pos, quat, one);
        itemChild.compose(offset, new THREE.Quaternion(), uniformScale.set(radial, uniform, radial));
        inst.multiplyMatrices(itemGroup, itemChild);
        if (partMatrix) inst.multiply(partMatrix);
        mesh.setMatrixAt(i, inst);
      });
      mesh.count = items.length;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.frustumCulled = false;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    };
    if (mergedParts) {
      // part.matrix đã bake vào merged geometry -> chỉ còn itemGroup * itemChild.
      if (mergedRef.current) place(mergedRef.current);
    } else {
      parts.forEach((part, pi) => {
        const mesh = meshRefs.current[pi];
        if (mesh) place(mesh, part.matrix);
      });
    }
    shadowMapRef.current = gl.shadowMap;
    shadowMapRef.current.needsUpdate = true;
    invalidate();
  }, [parts, mergedParts, items, base, gl, invalidate]);

  // Chi giai phong instance buffer (geometry/material thuoc gltf cache);
  // mergedParts (clone + material riêng) thì dispose bằng disposeOnce.
  useEffect(() => () => {
    meshRefs.current.forEach((m) => m?.dispose());
    meshRefs.current = [];
  }, []);
  useEffect(() => () => {
    if (mergedParts) {
      disposeOnce(mergedParts.geometry);
      disposeOnce(mergedParts.material);
    }
  }, [mergedParts]);

  if (!url || base.size.length() === 0 || !parts.length) return null;
  return (
    <group>
      {mergedParts ? (
        <instancedMesh
          key={`${kind}-merged`}
          ref={mergedRef}
          args={[mergedParts.geometry, mergedParts.material, Math.max(1, items.length)]}
          dispose={null}
          frustumCulled={false}
          castShadow
          receiveShadow
          raycast={() => null}
        />
      ) : (
        parts.map((part, pi) => (
          <instancedMesh
            key={`${kind}-${pi}`}
            ref={(m) => { meshRefs.current[pi] = m; }}
            args={[part.geometry, part.material, Math.max(1, items.length)]}
            dispose={null}
            frustumCulled={false}
            castShadow
            receiveShadow
            raycast={() => null}
          />
        ))
      )}
    </group>
  );
}

export interface ClinicFurnitureProps {
  locale?: string;
  lines?: readonly BoardLine[];
  boardState?: 'loading' | 'ready' | 'failed';
  pauseBoard?: boolean;
  onAsset?: (item: FurnitureObject) => void;
  /** Default true. `false` renders nothing (empty group). */
  visible?: boolean;
  /**
   * Optional explicit object list. Omit to use
   * `buildAllFurniture(CLINIC_ROOMS)` (48 rooms + outdoor), memoised.
   */
  objects?: FurnitureObject[];
}

// Local centre X/Z, bottom and dimensions as fractions of the placement box.
// The rotated bed's head must point toward -Z to match deriveVisualExtras.
type Part = readonly [x: number, bottom: number, z: number, width: number, height: number, depth: number, tint?: string];
const steel = "#829bad";
const enamel = "#edf5fa";
const rubber = "#314655";
const teal = "#198c91";
const pedestal: Part[] = [
  [0, 0, 0, .62, .1, .88, steel],
  [0, .1, 0, .26, .64, .56, enamel],
];
const monitor: Part[] = [
  [0, 0, 0, .92, .06, .9, rubber],
  [0, .06, 0, .19, .6, .2, steel],
  [0, .66, 0, 1, .34, .38, enamel],
  [0, .7, .2, .9, .26, .03, "#102d3a"],
  [-.23, .8, .22, .36, .015, .02, "#44efad"],
  [-.04, .77, .22, .035, .13, .02, "#44efad"],
  [.14, .8, .22, .33, .015, .02, "#44efad"],
  [.37, .87, .22, .09, .035, .02, "#ffbd53"],
];
// Lobby drawings use metres. Normalize once for the shared box batch.
function metric(kind: FurnitureKind, pieces: Part[]): Part[] {
  const { w, d, h, y0 } = FURNITURE_KINDS[kind];
  return pieces.map(([x, y, z, width, height, depth, tint]) =>
    [x / w, y / (h - y0), z / d, width / w, height / (h - y0), depth / d, tint]);
}

const oak = "#cf9962";
const ink = "#113348";
const skin = "#d99973";
const checkin: Part[] = [
  // Low writing surface with open knee space and a raised transaction shelf.
  [0, .74, .36, 1.9, .05, .83, enamel],
  [0, .69, .74, 1.9, .05, .06, oak],
  [0, .05, .03, 1.87, .64, .08, teal],
  [-.55, .79, .56, .78, .21, .08, oak],
  [-.55, 1, .6, .8, .045, .35, enamel],
  [-.55, 1.045, .66, .5, .25, .06, ink],
  // Monitor, keyboard, printer with paper, card terminal and document tray.
  [-.36, .79, .25, .28, .025, .18, rubber],
  [-.36, .815, .25, .055, .25, .05, steel],
  [-.36, .96, .25, .55, .34, .05, rubber],
  [-.36, .98, .221, .51, .3, .01, "#6dd4da"],
  [-.16, .79, .04, .38, .024, .14, rubber],
  [.68, .79, .19, .34, .22, .33, steel],
  [.68, .98, .19, .36, .06, .34, enamel],
  [.68, .9, -.01, .23, .01, .14, enamel],
  [.35, .79, .58, .15, .08, .21, rubber],
  [.35, .87, .55, .12, .01, .1, "#40dbc0"],
  [.7, .79, .56, .28, .03, .32, teal], [.7, .82, .56, .23, .014, .29, enamel],
  // Operator and task chair.
  [0, 0, -.44, .55, .095, .53, rubber], [0, .095, -.44, .09, .36, .09, steel],
  [0, .44, -.44, .52, .09, .5, rubber], [0, .5, -.73, .48, .55, .09, rubber],
  [0, .53, -.45, .4, .55, .28, "#2988af"], [.1, .94, -.304, .1, .07, .015, enamel],
  [0, 1.08, -.43, .12, .08, .12, skin], [0, 1.16, -.41, .22, .24, .22, skin],
  [0, 1.36, -.41, .24, .09, .24, "#382f33"], [0, 1.19, -.298, .225, .087, .02, enamel],
];
for (const side of [-1, 1]) {
  checkin.push(
    [side * .92, 0, .36, .06, .74, .8, oak],
    [side * .23, .82, -.37, .1, .25, .19, "#2988af"],
    [side * .21, .81, -.17, .1, .09, .3, skin],
    [side * .05, 1.3, -.296, .026, .018, .01, ink],
    [side * .12, .46, -.24, .15, .16, .42, rubber],
    [side * .12, .07, -.11, .13, .4, .14, rubber],
  );
}
const rail: Part[] = [[0, .83, 0, .028, .095, 2.88, "#1673ba"]];
for (const z of [-1.44, 0, 1.44]) {
  rail.push([0, 0, z, .32, .038, .32, rubber], [0, .038, z, .064, .84, .064, steel],
    [0, .81, z, .098, .17, .098, ink], [0, .951, z, .1, .018, .1, "#ffc15a"]);
}

const seats: Part[] = [[0, .31, 0, 3.6, .09, .12, rubber]];
for (const x of [-1.42, 0, 1.42]) {
  seats.push([x, 0, 0, .13, .05, .6, rubber], [x, .05, 0, .085, .26, .1, steel]);
}
for (let i = 0; i < 6; i++) {
  const x = (i - 2.5) * .59;
  const fabric = i === 0 ? "#ce772e" : "#267e98";
  // Seats face north toward the call boards.
  seats.push([x, .4, -.035, .54, .07, .5, fabric], [x, .38, .2, .5, .46, .065, steel],
    [x, .47, .15, .52, .4, .09, fabric], [x + .29, .32, 0, .035, .29, .045, steel],
    [x + .29, .61, 0, .055, .04, .35, rubber]);
}
seats.push([-1.765, .32, 0, .035, .29, .045, steel], [-1.765, .61, 0, .055, .04, .35, rubber]);

const glass = "#416680";
const rescue = "#e44536";
const headlight = "#fff4bc";
const sedans = ["#4686b8", "#d96548", "#e5ecef", "#288e88"].map(body => metric("car", [
  [0, .24, 0, 4.2, .16, 1.58, rubber], [0, .4, 0, 4.12, .46, 1.68, body],
  [-.16, .86, 0, 2.68, .24, 1.55, glass], [-.16, 1.1, 0, 2.22, .25, 1.48, glass],
  [-.16, 1.35, 0, 2.06, .09, 1.49, body], [-.24, .86, 0, .11, .49, 1.57, body],
  [2.07, .43, 0, .06, .21, .78, ink], [2.085, .65, 0, .03, .035, .88, steel],
  [-2.08, .47, 0, .04, .14, .48, enamel], [2.08, .32, 0, .04, .11, .4, enamel],
  [-.16, 1.44, 0, .83, .01, 1.04, glass],
  ...[-1, 1].flatMap((side): Part[] => [
    [2.06, .63, side * .58, .08, .16, .4, headlight],
    [-2.06, .59, side * .57, .08, .2, .44, rescue],
    [.92, .88, side * .82, .21, .12, .16, body],
    [2.06, .63, side * .805, .08, .16, .055, "#ffae38"],
    [-.16, .85, side * .78, 2.7, .036, .04, ink],
    [-.24, .4, side * .84, .018, .45, .012, rubber],
    [-.98, .75, side * .85, .17, .04, .03, steel],
    [-.08, .75, side * .85, .17, .04, .03, steel],
    ...[-1, 1].map((end): Part => [-.16 + end * 1.07, 1.1, side * .74, .085, .25, .035, body]),
  ]),
]));

// Tires and hubs share a single cylinder batch, axle along local Z.
function wheels(axle: number, track: number, diameter: number, depth: number): Part[] {
  const pieces: Part[] = [];
  for (const x of [-axle, axle]) for (const z of track ? [-track, track] : [0]) {
    // Nested discs expose a silver rim, dark rotor and axle cap on both sides.
    const disc = (ratio: number, extra: number, tint: string): Part =>
      [x, diameter * (1 - ratio) / 2, z, diameter * ratio, diameter * ratio, depth + extra, tint];
    pieces.push(disc(1, 0, "#17202b"), disc(.68, .014, "#d6e1eb"),
      disc(.49, .026, rubber), disc(.24, .038, steel));
  }
  return pieces;
}
const wheelParts: Partial<Record<FurnitureKind, Part[]>> = {
  car: metric("car", wheels(1.36, .77, .66, .22)),
  ambulance: metric("ambulance", wheels(1.73, .86, .76, .24)),
  motorcycle: metric("motorcycle", wheels(.7, 0, .6, .15)),
};

const parts: Partial<Record<FurnitureKind, Part[]>> = {
  ambulance: metric("ambulance", [
    [0, .27, 0, 5.2, .18, 1.78, rubber], [0, .45, 0, 5.1, .56, 1.87, enamel],
    [-.78, 1.01, 0, 3.54, 1.13, 1.92, enamel], [1.64, 1.01, 0, 1.3, .72, 1.76, glass],
    [1.58, 1.73, 0, 1.23, .13, 1.81, enamel], [1.6, 1.86, 0, .27, .15, 1.32, rescue],
    [1.6, 1.86, -.33, .28, .16, .64, "#278cff"], [2.56, .48, 0, .08, .29, .88, ink],
    [-2.55, .29, 0, .1, .14, 1.94, steel],
    [-2.575, 1.95, 0, .04, .09, .48, rescue],
    [-2.56, .44, 0, .025, 1.67, .035, rubber],
    [2.57, .68, 0, .06, .04, .87, steel], [2.57, .51, 0, .06, .13, .46, enamel],
    [2.29, 1.59, 0, .035, .08, 1.76, "#739ab5"],
    ...[-1,1].flatMap((side): Part[]=>[
      [-2.56, 1.26, side*.46, .03, .57, .65, glass],
      [-2.57, .55, side * .845, .055, .26, .13, rescue],
      [-2.57, 1.94, side * .79, .05, .12, .24, rescue],
      // Patient compartment door, recessed handle and roof clearance lights.
      ...[.03, .87].map((x): Part => [x, .56, side * .965, .025, 1.46, .018, steel]),
      [.45, 1.99, side * .965, .84, .03, .018, steel],
      [.21, 1.12, side * .97, .19, .055, .025, rubber],
      [.45, 1.35, side * .96, .59, .46, .025, glass],
      ...[-2.3, .77].map((x): Part => [x, 2, side * .97, .25, .09, .04, headlight]),
      [-1.98, 1.32, side * .96, .78, .46, .025, glass],
      [2.23, 1.01, side * .88, .12, .72, .045, enamel],
      [2.12, 1.12, side * .94, .17, .22, .12, rubber],
      [1.22, .96, side * .94, .2, .045, .035, ink],
      [-2.56, .83, side*.46, .03, .13, .9, rescue],
      [-2.57, 1.02, side*.13, .04, .05, .17, rubber],
    ]),
    [-.8, 2.14, 0, 1.2, .06, .36, rescue], [-.8, 2.14, 0, .36, .06, 1.2, rescue],
    ...[-1, 1].flatMap((side): Part[] => [
      [0, .78, side * .962, 5.1, .16, .04, rescue], [2.56, .8, side * .68, .08, .16, .36, headlight],
      [-.8, 1.13, side * .96, .23, .83, .04, rescue], [-.8, 1.43, side * .96, .83, .23, .04, rescue],
    ]),
  ]),
  motorcycle: metric("motorcycle", [
    [-.28, .28, 0, .94, .11, .22, steel], [-.07, .32, 0, .61, .32, .35, rubber],
    [-.46, .57, 0, .88, .14, .34, teal], [-.39, .71, 0, .83, .1, .37, ink],
    [.24, .51, 0, .48, .37, .4, teal], [.57, .72, 0, .29, .21, .31, headlight],
    [.48, .91, 0, .08, .11, .08, steel], [.48, 1, 0, .1, .1, .6, rubber],
    [-.91, .62, 0, .08, .1, .29, rescue], [-.87, .49, 0, .05, .12, .2, enamel],
    [-.49, .32, .21, .76, .1, .105, steel], [.7, .61, 0, .44, .065, .22, teal],
    [.54, .93, 0, .055, .17, .32, glass],
    ...[-1, 1].map((side): Part => [.59, .76, side * .19, .115, .085, .07, "#ffae38"]),
    [.65, .27, .11, .1, .47, .06, steel], [.65, .27, -.11, .1, .47, .06, steel],
  ]),
  bench_stone: metric("bench_stone", [
    [-.64, 0, 0, .22, .34, .42, steel], [.64, 0, 0, .22, .34, .42, steel],
    [0, .28, 0, 1.72, .08, .44, rubber],
    ...[-.17, 0, .17].map((z): Part => [0, .36, z, 1.8, .09, .16, "#d8cabe"]),
  ]),
  street_light: [
    [0, 0, 0, 1, .04, 1, ink], [0, .04, 0, .72, .12, .72, steel],
    [0, .16, 0, .38, .7, .38, rubber], [0, .86, 0, .94, .02, .94, ink],
    [0, .88, 0, .86, .09, .86, headlight], [0, .97, 0, 1, .02, 1, ink],
    [0, .99, 0, .54, .01, .54, steel],
  ],
  seat_bank: metric("seat_bank", seats),
  calls: metric("calls", [
    [0, 0, 0, 1.35, .06, .48, rubber], [0, .06, 0, .25, 1.32, .13, steel],
    [0, .06, 0, .59, .13, .32, ink], [0, 1.26, 0, .49, .09, .15, teal],
    [0, 1.35, 0, 2.2, 1.1, .16, ink], [0, 1.35, .08, 2.2, .035, .012, teal],
  ]),
  gate_post: metric("gate_post", [
    [0, 0, 0, .6, .28, .8, rubber], [0, .28, 0, .54, 3.02, .74, enamel],
    [0, .28, .37, .42, 3.02, .04, teal], [0, .28, -.37, .42, 3.02, .04, teal],
    [0, .4, .395, .045, 2.76, .01, "#fff4ba"], [0, 3.14, 0, .6, .16, .8, oak],
  ]),
  gate_beam: metric("gate_beam", [
    [0, 0, 0, 8.3, .34, .75, ink], [0, .34, 0, 8.3, .06, .8, enamel],
    [0, .04, .38, 8.3, .05, .02, teal], [0, .04, -.38, 8.3, .05, .02, teal],
    [0, .08, .39, .07, .23, .02, enamel], [0, .16, .39, .23, .07, .02, enamel],
  ]),
  checkin: metric("checkin", checkin),
  queue: metric("queue", rail),
  ticket: metric("ticket", [
    [0, 0, 0, .76, .06, .56, rubber], [0, .06, -.03, .54, .9, .38, enamel],
    [0, .1, .168, .42, .58, .02, teal], [0, .77, .17, .32, .07, .06, ink],
    [0, .8, .225, .16, .012, .1, enamel], [0, .96, 0, .74, .9, .36, teal],
    [0, 1, .19, .68, .82, .04, ink], [0, .9, .2, .54, .06, .16, rubber],
    [0, .91, .27, .23, .025, .02, "#69ffcb"],
  ]),
  bed: [
    [-.35, 0, 0, .06, .47, .77, steel], [.35, 0, 0, .06, .47, .77, steel],
    [0, .47, 0, 1, .15, 1, steel], [0, .62, 0, .96, .32, .91],
    [-.28, .94, 0, .4, .06, .91], [.2, .94, 0, .56, .06, .91, "#73c6ce"],
    [-.04, .94, 0, .08, .06, .93, "#c1ecec"],
    // Split safety rails with a contrasting grip, within the existing bed footprint.
    ...[-1, 1].flatMap((s): Part[] => [
      [-.29, .62, s*.48, .055, .32, .04, steel], [.29, .62, s*.48, .055, .32, .04, steel],
      [0, .73, s*.48, .62, .05, .04, enamel], [0, .91, s*.48, .65, .08, .04, teal],
      [s*.35, 0, -.36, .09, .14, .11, rubber], [s*.35, 0, .36, .09, .14, .11, rubber],
    ]),
  ],
  exam_table: [...pedestal, [0, .74, 0, 1, .08, 1, steel],
    [-.35, .82, 0, .28, .18, .96, teal], [.15, .82, 0, .69, .18, .96, "#49afb5"]],
  waiting_chair: [
    [-.39, 0, 0, .08, .5, .77, steel], [.39, 0, 0, .08, .5, .77, steel],
    [0, .5, .06, 1, .12, .88], [0, .5, -.44, .96, .5, .12],
    [0, .68, -.37, .78, .24, .055, teal],
    ...[-1, 1].flatMap((s): Part[] => [
      [s*.45, .62, .19, .055, .13, .07, steel], [s*.45, .75, -.035, .08, .05, .61, rubber],
    ]),
  ],
  doctor_chair: [
    [0, 0, 0, .92, .06, .16, rubber], [0, 0, 0, .16, .06, .92, rubber],
    [0, .06, 0, .16, .38, .16, steel], [0, .44, .07, 1, .11, .86],
    [0, .44, -.43, .86, .56, .14],
  ],
  desk: [[0, .9, 0, 1, .1, 1], [-.43, 0, 0, .05, .9, .87, steel],
    [.43, 0, 0, .05, .9, .87, steel], [0, .4, -.38, .81, .5, .06, enamel]],
  personal_locker: [
    [0,0,0,1,1,.94,ink], [0,.04,.47,.93,.93,.06,teal],
    [.31,.45,.5,.16,.15,.06,rubber], [.31,.53,.535,.08,.02,.01,"#76fbd3"],
    [0,.76,.5,.48,.1,.03,enamel], [0,.78,.52,.06,.06,.02,ink],
    ...[.11,.15,.19].map((y):Part=>[0,y,.5,.56,.014,.02,ink]),
  ],
  bedside_table: [[0, 0, 0, .86, .92, .85, enamel], [0, .92, 0, 1, .08, 1],
    [0, .59, .44, .82, .29, .03], [0, .73, .47, .32, .04, .06, rubber]],
  reception_counter: [[0, 0, 0, .9, .1, .77, rubber], [0, .1, 0, .96, .83, .88],
    [0, .93, 0, 1, .07, 1, enamel], [0, .68, .46, .96, .08, .04, "#9ce5ed"]],
  ecg_monitor: monitor,
  ventilator: [...monitor, [0, .15, 0, .86, .39, .88, enamel], [0, .4, .46, .78, .09, .04]],
  cart: [[0, .1, 0, 1, .08, 1], [0, .5, 0, 1, .07, 1], [0, .89, 0, 1, .11, 1, enamel],
    [-.44, 0, 0, .06, .89, .79, steel], [.44, 0, 0, .06, .89, .79, steel],
    [-.18, .57, 0, .39, .21, .7, teal]],
  oxygen_tank: [[0, 0, 0, 1, .08, 1, rubber], [0, .08, 0, .88, .72, .88],
    [0, .8, 0, .7, .09, .7, enamel], [0, .89, 0, .23, .08, .23, steel],
    [0, .97, 0, .53, .03, .22, "#e9ac45"]],
  iv_pole: [[0, 0, 0, 1, .035, 1, rubber], [0, .035, 0, .24, .945, .24, steel],
    [0, .98, 0, 1, .02, .24, steel]],
};
const doorChair:Part[]=[
  [0,.39,0,1,.09,.91,steel],[0,.48,.04,.96,.09,.90,teal],
  [0,.49,-.44,.96,.51,.11,teal],[0,.89,-.375,.64,.035,.025,enamel],
  ...[-1,1].flatMap((s):Part[]=>[[s*.42,0,0,.07,.42,.16,steel],[s*.42,0,0,.1,.05,.86,rubber],
    [s*.48,.46,0,.04,.24,.12,steel],[s*.48,.7,0,.045,.05,.68,rubber]]),
];
const solid: Part[] = [[0, 0, 0, 1, 1, 1]];
type BoxInstance = { item: FurnitureObject; part: Part };

// All parts share one instanced draw and one shadow draw.
export const interactive = new Set<FurnitureKind>([
  "personal_locker", "bedside_table", "checkin", "ticket", "calls", "waiting_chair", "seat_bank", "bench_stone", "wheelchair", "ambulance",
  "drug_shelf", "reception_counter", "desk", "lab_bench", "exam_table", "bed", "ecg_monitor", "ventilator",
  "dental_chair", "oxygen_tank", "records_cabinet", "cart", "fridge", "wall_screen", "projector",
]);

// Only resolve a pick on click, never for each mouse-look frame. Even a
// passive foreground object must occlude stations behind it.
function pick(event: ThreeEvent<MouseEvent>, item: FurnitureObject | undefined, open: NonNullable<ClinicFurnitureProps["onAsset"]>) {
  event.stopPropagation();
  if (!item || !interactive.has(item.kind) || event.delta >= 6 || event.button !== 0) return;
  const reach = item.kind === "calls" ? 10 : item.kind === "ticket" || item.kind === "checkin" ? 5 : 4;
  if (event.distance > reach) return;
  if (hiddenByWall(event.ray, event.distance)) return;
  open(item);
}

function FurnitureInstances({
  items,
  geometry,
  onAsset,
}: {
  onAsset?: ClinicFurnitureProps["onAsset"];
  items: BoxInstance[];
  geometry: THREE.BufferGeometry;
}) {
  const meshRef = useRef<THREE.InstancedMesh | null>(null);

  // IMPROVE v120: shadow map tĩnh (ClinicSceneR3F đặt autoUpdate=false). Lần layout
  // đầu chạy TRƯỚC shadow pass đầu tiên của three nên bản đồ bóng đã dựng từ ma
  // trận đúng; nhưng nếu `items` đổi SAU đó (prop `objects` động) thì shadow map
  // vẫn giữ silhouette cũ vì không ai xin vẽ lại. Các cụm castShadow khác đã làm
  // việc này (scenery.tsx:1053, AssetInstances bên dưới, ClinicSceneR3F:326/353).
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  // Alias qua ref y như AssetInstances (shadowMapRef) để không mutate giá trị
  // trả từ hook (eslint react-hooks/immutability).
  const shadowMapRef = useRef<{ needsUpdate: boolean } | null>(null);
  const laidOutRef = useRef(false);

  // IMPROVE vòng57: unit box do ClinicFurniture sở hữu và truyền xuống, để mọi
  // instance dùng CHUNG một BoxGeometry.
  // vertexColors: the shared unit box carries baked vertical AO shading
  // (top bright, base darker) so each piece reads as a lit volume.
  const material = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#ffffff",
        // Furniture sits a touch glossier than the matte floor so desks, beds
        // and counters separate from the room surfaces at overview distance.
        roughness: 0.62,
        metalness: 0.1,
        vertexColors: true,
      }),
    [],
  );

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;

    const matrix = new THREE.Matrix4();
    const quaternion = new THREE.Quaternion();
    const euler = new THREE.Euler();
    const position = new THREE.Vector3();
    const scale = new THREE.Vector3();
    const tone = new THREE.Color();

    items.forEach(({ item: o, part }, i) => {
      const [x, bottom, z, w, h, d, color = FURNITURE_KINDS[o.kind].color] = part;
      const height = o.h - o.y0;
      const mirror=o.doorSeat && o.rotDeg===90 && o.cx<0;
      euler.set(0, THREE.MathUtils.degToRad(mirror?90:-o.rotDeg), 0);
      quaternion.setFromEuler(euler);
      position.set(x * o.w, o.y0 + (bottom + h / 2) * height, z * o.d).applyQuaternion(quaternion);
      position.x += o.cx;
      position.z += o.cz;
      scale.set(w * o.w, h * height, d * o.d);
      matrix.compose(position, quaternion, scale);
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, tone.set(color));
    });

    mesh.count = items.length;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    // Instanced bounds do not cover instances: never cull per-mesh.
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    // Chỉ xin vẽ lại bản đồ bóng khi layout KHÔNG phải lần đầu (xem chú thích ở
    // ref): lần đầu đã nằm trước shadow pass nên miễn phí, không thêm draw call.
    if (laidOutRef.current) {
      shadowMapRef.current = gl.shadowMap;
      shadowMapRef.current.needsUpdate = true;
      invalidate();
    }
    laidOutRef.current = true;
  }, [items, gl, invalidate]);

  useEffect(
    () => () => {
      // Geometry is shared and disposed once by ClinicFurniture; only the per-colour
      // material belongs to this component.
      disposeOnce(material);
    },
    [material],
  );

  if (items.length === 0) return null;

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, items.length]}
      dispose={null}
      frustumCulled={false}
      castShadow
      receiveShadow
      onClick={onAsset && (event => pick(event, items[event.instanceId ?? -1]?.item, onAsset))}
    />
  );
}

// One atlas and one draw for all south-facing signs, including the kiosks.
const signWords: Record<string, string[]> = {
  vi: ["LẤY SỐ", "CHẠM ĐỂ CHỌN", "SẢNH CHỜ", "TIẾP ĐÓN"],
  en: ["TICKETS", "TAP TO START", "WAITING", "RECEPTION"],
  fr: ["TICKETS", "TOUCHER ICI", "ATTENTE", "ACCUEIL"],
  es: ["TURNOS", "TOCA AQUÍ", "ESPERA", "RECEPCIÓN"],
  zh: ["取号", "点击开始", "等候区", "接待处"],
  hi: ["टोकन", "यहाँ छुएँ", "प्रतीक्षा", "स्वागत"],
};
function HallSigns({ items, lines, boardState, pauseBoard, onAsset, locale = "en" }: { items: FurnitureObject[] } & Pick<ClinicFurnitureProps, "lines" | "boardState" | "pauseBoard" | "onAsset" | "locale">) {
  const [page, setPage] = useState(0);
  const groups = useDisplayGroups(boardState === 'ready' ? lines : undefined);
  const extra = useMemo(() => boardState === 'ready'
    ? lines?.filter(line => !groups.some(group => group.rows[0] === line)) ?? [] : [], [groups, lines, boardState]);
  const pages = Math.ceil(extra.length / 4);
  useEffect(() => {
    if (pauseBoard || pages < 2) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setPage(n => (n + 1) % pages);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [pages, pauseBoard]);
  const signs = useMemo(() => {
    if (typeof document === "undefined") return null;
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 512 + 5 * 256;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = ink;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    function label(text: string, x: number, y: number, size: number, color = "white") {
      if (!ctx) return;
      ctx.fillStyle = color;
      ctx.font = `bold ${size}px Arial, sans-serif`;
      ctx.fillText(text, x, y);
    }
    const [ticket, tap, waiting, reception] = signWords[locale] ?? signWords.en;
    label(ticket, 200, 60, 70);
    label(tap, 200, 450, 38, "#73f0de");
    // A ticket glyph, not a fake scan target. The full-size public QR opens on tap.
    ctx.fillStyle = "white";
    ctx.fillRect(56, 145, 288, 200);
    ctx.fillStyle = ink;
    for (const x of [56, 344]) {
      ctx.beginPath(); ctx.arc(x, 245, 26, 0, 2 * Math.PI); ctx.fill();
    }
    label("#", 200, 256, 170, ink);
    for (let i = 0; i < 4; i++) {
      label(`0${i + 1}`, 712, 64 + i * 128, 112, "#ffdc91");
    }
    for (let i = 0; i < 10; i++) {
      const y = 512 + Math.floor(i / 2) * 256;
      const x = 256 + (i % 2) * 512;
      const group = groups[i];
      const line = group ? group.rows[0] : extra[(page % (pages || 1)) * 4 + i - groups.length];
      const words = boardLabels[locale as keyof typeof boardLabels] ?? boardLabels.en;
      const accent = line?.phase === 'consulting' ? '#8ed7ff' : line?.phase === 'called' ? '#6affcd' : '#ffda83';
      ctx.fillStyle = '#081d30';
      ctx.fillRect(x - 250, y + 5, 500, 246);
      ctx.fillStyle = accent;
      ctx.fillRect(x - 245, y + 6, 490, 9);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 44px Arial, sans-serif';
      ctx.fillText(group?.name ?? line?.department ?? words[4], x, y + 53, 470);
      if (line) {
        ctx.font = 'bold 75px Arial, sans-serif';
        ctx.fillText([line.code, line.token == null ? String(line.waiting) : '#' + line.token].filter(Boolean).join(' · '), x, y + 133, 465);
        ctx.fillStyle = accent;
        ctx.font = 'bold 42px Arial, sans-serif';
        ctx.fillText(line.token == null ? line.label : line.label + ' · ' + line.waitLabel + ' ' + line.waiting, x, y + 212, 466);
      } else {
        if (group) {
          label(boardState === 'ready' ? '––' : boardState === 'failed' ? '×' : '…', x, y + 140, 72);
          continue;
        }
        const ready = boardState === 'ready';
        // Unused overflow slots: assigned waiters, calls, consultations, pending.
        const metric = i - groups.length;
        const count = (lines ?? []).reduce((sum, row) => {
          if (metric === 0) return sum + (row.code ? row.waiting : 0);
          if (metric === 3) return sum + (row.code ? 0 : row.waiting);
          return sum + Number(row.phase === (metric === 1 ? 'called' : 'consulting'));
        }, 0);
        const summary = words[metric];
        label(ready ? String(count) : boardState === 'failed' ? '×' : '…', x, y + 133, 76);
        ctx.font = 'bold 42px Arial, sans-serif';
        ctx.fillStyle = accent;
        ctx.fillText(ready ? 'Σ ' + summary : boardState === 'failed' ? 'OFFLINE' : '…', x, y + 212, 465);
      }
    }
    label("← P303  " + waiting, 497, 41, 15, "#a4f5e6");
    label("P203  " + reception + " →", 497, 122, 13, "#ffdc91");
    const planes: THREE.PlaneGeometry[] = [];
    const targets: FurnitureObject[] = [];
    for (const item of items) {
      const index = (item.station ?? 1) - 1;
      function panel(x: number, y: number, z: number, w: number, h: number,
        left: number, top: number, width: number, height: number) {
        const plane = new THREE.PlaneGeometry(w, h);
        plane.translate(item.cx + x, y, item.cz + z);
        const uv = plane.getAttribute("uv");
        for (let i = 0; i < uv.count; i++) {
          uv.setXY(i, (left + width * uv.getX(i)) / 1024, 1 - (top + height * (1 - uv.getY(i))) / canvas.height);
        }
        planes.push(plane);
        targets.push(item);
      }
      if (item.kind === "gate_beam") {
        panel(-2.1, 3.48, .405, 3.8, .39, 415, 31, 164, 20);
        panel(2.1, 3.48, .405, 3.8, .39, 415, 112, 164, 20);
      }
      if (item.kind === "ticket") panel(0, 1.41, .213, .64, .8, 0, 0, 400, 500);
      if (item.kind === "checkin") panel(-.55, 1.17, .693, .46, .23, 584, index * 128, 256, 128);
      if (item.kind === "calls") panel(0, 1.9, .085, 2.1, 1, 0, 512 + index * 256, 1024, 256);
    }
    if (!planes.length) return null;
    const geometry = mergeGeometries(planes);
    for (const plane of planes) plane.dispose();
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return { geometry, map, targets };
  }, [items, lines, locale, boardState, page, pages, groups, extra]);
  useEffect(() => () => {
    signs?.geometry.dispose();
    signs?.map.dispose();
  }, [signs]);
  if (!signs) return null;
  return (
    <mesh geometry={signs.geometry} onClick={onAsset && ((event) => {
      if (event.faceIndex != null) pick(event, signs.targets[Math.floor(event.faceIndex / 2)], onAsset);
    })}>
      <meshBasicMaterial map={signs.map} toneMapped={false} />
    </mesh>
  );
}

function DistantTrees({ items, geometry }: { items: FurnitureObject[]; geometry: THREE.BufferGeometry }) {
  const boxes = useMemo(() => items.flatMap((item): BoxInstance[] => [
    { item, part: [0, 0, 0, .2, .42, .2, "#76543b"] },
    { item, part: [0, .32, 0, 1, .46, 1, "#43864a"] },
    { item, part: [0, .78, 0, .72, .22, .72, "#659f51"] },
  ]), [items]);
  return <FurnitureInstances items={boxes} geometry={geometry} />;
}

export function ClinicFurniture({ visible = true, objects, lines, boardState, pauseBoard, onAsset, locale }: ClinicFurnitureProps) {
  // PERF v93: one flat list (item + catalogue colour) for the single
  // instanced mesh; tree asset kinds stay on the GLB path below.
  const base = useMemo(() => objects ?? buildAllFurniture(CLINIC_ROOMS), [objects]);
  const { boxItems, wheelItems, distant, points } = useMemo(() => {
    const boxItems: BoxInstance[] = [];
    const wheelItems: BoxInstance[] = [];
    const distant: BoxInstance[] = [];
    const points = [...base, ...deriveVisualExtras(base)];
    let carIndex = 0;
    for (const item of points) {
      if (ASSET_MODELS[item.kind]) continue;
      const body = item.doorSeat ? doorChair : item.kind === "car" ? sedans[carIndex++ % sedans.length] : parts[item.kind];
      // Keep the largest faces (including thin tabletops), omit trim and hubs.
      const pieces = body ?? solid;
      for (const part of pieces) {
        boxItems.push({ item, part });
        const [, , , w, h, d] = part;
        if (pieces.length <= 3 || part === pieces[0] || Math.max(w*h, h*d, w*d) >= .14)
          distant.push({ item, part });
      }
      for (const part of wheelParts[item.kind] ?? []) {
        if (part[1] === 0) distant.push({ item, part });
      }
      for (const part of wheelParts[item.kind] ?? []) wheelItems.push({ item, part });
    }
    return { boxItems, wheelItems, distant, points };
  }, [base]);

  const groupedByAssetKind = useMemo(() => {
    const groups = new Map<FurnitureKind, FurnitureObject[]>();
    for (const item of [...base, ...deriveVisualExtras(base)]) {
      if (!ASSET_MODELS[item.kind]) continue;
      const bucket = groups.get(item.kind);
      if (bucket) bucket.push(item);
      else groups.set(item.kind, [item]);
    }
    return groups;
  }, [base]);

  // IMPROVE vòng57: ONE unit box for every colour group (was one per group).
  // Owner of the shared geometry: disposed exactly once on unmount; children
  // opt out of R3F auto-disposal with dispose={null} and never dispose it.
  const unitBox = useMemo(() => {
    const g = new THREE.BoxGeometry(1, 1, 1);
    // Baked vertical AO: bottom of every furniture box 0.76, top 1.0.
    const pos = g.getAttribute("position");
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const t = Math.min(1, Math.max(0, pos.getY(i) + 0.5));
      const c = 0.76 + 0.24 * (t * t * (3 - 2 * t));
      colors[i * 3] = c;
      colors[i * 3 + 1] = c;
      colors[i * 3 + 2] = c;
    }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return g;
  }, []);
  useEffect(() => () => disposeOnce(unitBox), [unitBox]);

  const wheel = useMemo(() => {
    const g = new THREE.CylinderGeometry(.5, .5, 1, 12).rotateX(Math.PI / 2);
    const count = g.getAttribute("position").count;
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(count * 3).fill(1), 3));
    return g;
  }, []);
  useEffect(() => () => disposeOnce(wheel), [wheel]);

  if (!visible) return null;

  return (
    <group name="clinic-furniture">
      <HallSigns locale={locale} items={base} lines={lines} boardState={boardState} pauseBoard={pauseBoard} onAsset={onAsset} />
      {/* Only the full batch registers clicks, even when hidden by LOD. */}
      <BatchLOD points={points} near={<>
        {boxItems.length > 0 && <FurnitureInstances onAsset={onAsset} items={boxItems} geometry={unitBox} />}
        {wheelItems.length > 0 && <FurnitureInstances onAsset={onAsset} items={wheelItems} geometry={wheel} />}
      </>} far={distant.length > 0 && <FurnitureInstances items={distant} geometry={unitBox} />} />
      {[...groupedByAssetKind.entries()].map(([kind, items]) => (
        <Suspense key={kind} fallback={null}>
          <BatchLOD points={items} near={<AssetInstances kind={kind} items={items} />}
            far={<DistantTrees items={items} geometry={unitBox} />} />
        </Suspense>
      ))}
    </group>
  );
}
