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

import { useEffect, useLayoutEffect, useMemo, useRef, Suspense } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { useGLTF } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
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
  tree_outdoor: "/clinic3d/models/kenney-nature/tree_default.glb",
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
  // PERF v94: GLB tinh (vd tree_default: 2 primitive) truoc day clone scene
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
        euler.set(0, THREE.MathUtils.degToRad(o.rotDeg), 0);
        quat.setFromEuler(euler);
        pos.set(o.cx, o.y0, o.cz);
        offset.set(-base.center.x * uniform, -base.minY * uniform, -base.center.z * uniform);
        itemGroup.compose(pos, quat, one);
        itemChild.compose(offset, new THREE.Quaternion(), uniformScale.set(uniform, uniform, uniform));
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
const parts: Partial<Record<FurnitureKind, Part[]>> = {
  bed: [
    [-.35, 0, 0, .06, .47, .77, steel], [.35, 0, 0, .06, .47, .77, steel],
    [0, .47, 0, 1, .15, 1, steel], [0, .62, 0, .96, .32, .91],
    [-.28, .94, 0, .4, .06, .91], [.2, .94, 0, .56, .06, .91, "#73c6ce"],
    [-.04, .94, 0, .08, .06, .93, "#c1ecec"],
    [0, .62, -.48, .65, .37, .04, enamel], [0, .62, .48, .65, .37, .04, enamel],
  ],
  exam_table: [...pedestal, [0, .74, 0, 1, .08, 1, steel],
    [-.35, .82, 0, .28, .18, .96, teal], [.15, .82, 0, .69, .18, .96, "#49afb5"]],
  waiting_chair: [
    [-.39, 0, 0, .08, .5, .77, steel], [.39, 0, 0, .08, .5, .77, steel],
    [0, .5, .06, 1, .12, .88], [0, .5, -.44, .96, .5, .12],
  ],
  doctor_chair: [
    [0, 0, 0, .92, .06, .16, rubber], [0, 0, 0, .16, .06, .92, rubber],
    [0, .06, 0, .16, .38, .16, steel], [0, .44, .07, 1, .11, .86],
    [0, .44, -.43, .86, .56, .14],
  ],
  desk: [[0, .9, 0, 1, .1, 1], [-.43, 0, 0, .05, .9, .87, steel],
    [.43, 0, 0, .05, .9, .87, steel], [0, .4, -.38, .81, .5, .06, enamel]],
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
const solid: Part[] = [[0, 0, 0, 1, 1, 1]];
type BoxInstance = { item: FurnitureObject; part: Part };

// All parts share one instanced draw and one shadow draw.
function FurnitureInstances({
  items,
  geometry,
}: {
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
      euler.set(0, -THREE.MathUtils.degToRad(o.rotDeg), 0);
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
      // Room picking/highlighting is owned by ClinicScenery; furniture
      // must never intercept pointer events meant for the floor/rooms.
      raycast={() => null}
    />
  );
}

export function ClinicFurniture({ visible = true, objects }: ClinicFurnitureProps) {
  // PERF v93: one flat list (item + catalogue colour) for the single
  // instanced mesh; tree asset kinds stay on the GLB path below.
  const boxItems = useMemo(() => {
    const list: BoxInstance[] = [];
    const base = objects ?? buildAllFurniture(CLINIC_ROOMS);
    for (const item of [...base, ...deriveVisualExtras(base)]) {
      if (ASSET_MODELS[item.kind]) continue;
      for (const part of parts[item.kind] ?? solid) list.push({ item, part });
    }
    return list;
  }, [objects]);

  const groupedByAssetKind = useMemo(() => {
    const groups = new Map<FurnitureKind, FurnitureObject[]>();
    const base = objects ?? buildAllFurniture(CLINIC_ROOMS);
    for (const item of [...base, ...deriveVisualExtras(base)]) {
      if (!ASSET_MODELS[item.kind]) continue;
      const bucket = groups.get(item.kind);
      if (bucket) bucket.push(item);
      else groups.set(item.kind, [item]);
    }
    return groups;
  }, [objects]);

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

  if (!visible) return null;

  return (
    <group name="clinic-furniture">
      {boxItems.length > 0 ? <FurnitureInstances items={boxItems} geometry={unitBox} /> : null}
      {[...groupedByAssetKind.entries()].map(([kind, items]) => (
        <Suspense key={kind} fallback={null}>
          <AssetInstances kind={kind} items={items} />
        </Suspense>
      ))}
    </group>
  );
}
