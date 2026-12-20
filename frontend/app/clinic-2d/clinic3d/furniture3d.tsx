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
import { useGLTF } from "@react-three/drei";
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
  // Mỗi instance cần một clone riêng: dùng chung một Object3D cho nhiều
  // <primitive> sẽ khiến three chỉ giữ bản xuất hiện cuối. Tính bbox một
  // lần trên mẫu gốc, clone scene con cho từng vị trí đặt.
  const base = useMemo(() => {
    const box = new THREE.Box3().setFromObject(gltf.scene);
    return {
      size: box.getSize(new THREE.Vector3()),
      center: box.getCenter(new THREE.Vector3()),
      minY: box.min.y,
    };
  }, [gltf.scene]);
  const instances = useMemo(
    () =>
      items.map(() => {
        const cloned = gltf.scene.clone(true);
        cloned.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) {
            o.castShadow = true;
            o.receiveShadow = true;
            o.raycast = () => {};
          }
        });
        return cloned;
      }),
    [gltf.scene, items],
  );
  if (!url || base.size.length() === 0) return null;
  return (
    <group>
      {items.map((o, i) => {
        const boxH = o.y0 > 0 ? Math.max(o.h - o.y0, 0.1) : o.h;
        const specSize = [o.w, boxH, o.d];
        const native = [base.size.x, base.size.y, base.size.z];
        const nativeLong = Math.max(native[0], native[1], native[2]);
        const specLong = Math.max(specSize[0], specSize[1], specSize[2]);
        const uniform = specLong / nativeLong;
        const rot = THREE.MathUtils.degToRad(o.rotDeg);
        return (
          <group
            key={`${kind}-${i}`}
            position={[o.cx, o.y0, o.cz]}
            rotation={[0, rot, 0]}
          >
            <primitive
              object={instances[i]}
              scale={uniform}
              position={[
                -base.center.x * uniform,
                -base.minY * uniform,
                -base.center.z * uniform,
              ]}
            />
          </group>
        );
      })}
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

/**
 * One InstancedMesh per colour (PERF-OPT P2-C): kinds sharing a colour in
 * FURNITURE_KINDS share one mesh instead of one mesh per kind
 * (26 kinds -> 13 colours). A single unit BoxGeometry(1,1,1) scaled
 * per-instance via matrix (w / boxH / d), rotated by rotDeg (0 | 90),
 * centred at (cx, y0 + boxH/2, cz). No per-item meshes.
 *
 * Height note (furnitureSpec): for the ceiling-mounted `projector`,
 * `h` is its TOP height and `y0` (2.3) its base, so the visible box
 * thickness is `h - y0`. Every other kind has y0 = 0 and boxH = h.
 * That stays per-item inside the shared colour mesh.
 */
function ColorInstances({
  color,
  items,
  geometry,
}: {
  color: string;
  items: FurnitureObject[];
  geometry: THREE.BufferGeometry;
}) {
  const meshRef = useRef<THREE.InstancedMesh | null>(null);

  // IMPROVE vòng57: unit box do ClinicFurniture sở hữu và truyền xuống, để mọi
  // nhóm màu dùng CHUNG một BoxGeometry (trước đây mỗi nhóm tạo riêng).
  // Colour straight from the spec catalogue (mirrors the 2D palette):
  // medical equipment teal/blue, plants green, vehicles slate/grey,
  // furniture wood/slate, street light yellow, etc.
  // vertexColors: the shared unit box carries baked vertical AO shading
  // (top bright, base darker) so each piece reads as a lit volume.
  const material = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color,
        roughness: 0.8,
        metalness: 0.05,
        vertexColors: true,
      }),
    [color],
  );

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;

    const matrix = new THREE.Matrix4();
    const quaternion = new THREE.Quaternion();
    const euler = new THREE.Euler();
    const position = new THREE.Vector3();
    const scale = new THREE.Vector3();

    items.forEach((o, i) => {
      const boxH = o.y0 > 0 ? Math.max(o.h - o.y0, 0.1) : o.h;
      euler.set(0, THREE.MathUtils.degToRad(o.rotDeg), 0);
      quaternion.setFromEuler(euler);
      position.set(o.cx, o.y0 + boxH / 2, o.cz);
      scale.set(o.w, boxH, o.d);
      matrix.compose(position, quaternion, scale);
      mesh.setMatrixAt(i, matrix);
    });

    mesh.count = items.length;
    mesh.instanceMatrix.needsUpdate = true;
    // Instanced bounds do not cover instances: never cull per-mesh.
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  }, [items]);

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
  // P2-C: group by FURNITURE_KINDS[kind].color, not by kind.
  const groupedByColor = useMemo(() => {
    const groups = new Map<string, FurnitureObject[]>();
    const base = objects ?? buildAllFurniture(CLINIC_ROOMS);
    for (const item of [...base, ...deriveVisualExtras(base)]) {
      if (ASSET_MODELS[item.kind]) continue;
      const color = FURNITURE_KINDS[item.kind].color;
      const bucket = groups.get(color);
      if (bucket) bucket.push(item);
      else groups.set(color, [item]);
    }
    return groups;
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
      {[...groupedByColor.entries()]
        .filter(([, items]) => items.length > 0)
        .map(([color, items]) => (
          <ColorInstances key={color} color={color} items={items} geometry={unitBox} />
        ))}
      {[...groupedByAssetKind.entries()].map(([kind, items]) => (
        <Suspense key={kind} fallback={null}>
          <AssetInstances kind={kind} items={items} />
        </Suspense>
      ))}
    </group>
  );
}
