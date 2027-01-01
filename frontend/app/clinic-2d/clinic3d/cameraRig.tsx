"use client";

/**
 * cameraRig.tsx — Cầu nối R3F <-> controls.ts (Clinic 3D /clinic-2d)
 * =====================================================================
 * Lane camera + Spark. File MỚI, không sửa controls.ts / sceneSpec.ts.
 *
 * SparkLayer da chuyen sang ./sparkLayer (lazy chunk, dynamic import
 * trong effect) — file nay KHONG import tinh @sparkjsdev/spark nua.
 *
 * CameraRig (chạy TRONG <Canvas> của R3F):
 *   - Tạo ClinicControls MỘT lần bằng createClinicControls(), rồi attach().
 *     container ưu tiên `containerEl.current` (wrapper focusable do shell
 *     cấp — controls.ts dùng container để xét wrapperFocused() cho phím
 *     1/2/Home/overview-keys và đo clientWidth/Height khi resize), fallback
 *     `canvas.parentElement`.
 *   - KHÔNG tự gắn phím 1/2 ở đây: controls.ts đã tự lắng nghe keydown trên
 *     window và phát onModeRequest(mode, "key1"|"key2"|"escape"|"home").
 *     Shell giữ mode bằng React state, truyền lại qua prop `mode`, rig gọi
 *     controls.setMode(mode, { spawn }) trong effect.
 *   - useFrame gọi controls.step(delta * 1000) mỗi frame.
 *   - collideWalk: buildColliders(CLINIC_ROOMS) đã lọc bỏ furniture cũ
 *     (tag "furniture:" — tránh trùng/vị trí lệch với furnitureSpec mới)
 *     cộng thêm furnitureColliders(buildAllFurniture(CLINIC_ROOMS)), trừ
 *     outdoor collider chồng hình vuông spawn ±0.35 m (vd ambulance ở
 *     bãi ER chồng spawn ER — xem COLLIDER-FIX.md), rồi
 *     resolveMove(pos, dx, dz, 0.3, colliders) (chữ ký thật của sceneSpec:
 *     radius đứng TRƯỚC colliders), clamp biên sàn như hiện tại.
 *   - Cleanup: dispose() (bằng detach()) + xoá controlsRef.
 *
 * Spark: SparkLayer da chuyen sang ./sparkLayer (lane spark-split) de
 * chunk @sparkjsdev/spark chi tai khi enabled=true that. File nay chi
 * con CameraRig.
 */

import {
  useEffect,
  useRef,
  type RefObject,
} from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { FLOOR_H, METRES_PER_UNIT, CLINIC_ROOMS, ENTRANCE_POINT, ER_ENTRANCE_POINT } from "@/lib/clinic2d-data";
import {
  createClinicControls,
  type ClinicControls,
  type ClinicMode,
  type WalkSpawn,
} from "./controls";
import { walkRadius } from './walkSpace';
import { buildColliders, resolveMove, toWorld } from "./sceneSpec";
import { buildAllFurniture, furnitureColliders } from "./furnitureSpec";

export type CameraModeRequestReason = "key1" | "key2" | "escape" | "home";
export type ZoomLimits = { atMin: boolean; atMax: boolean };

export interface CameraRigProps {
  suspended?: boolean;
  doorStates: import("./doorPhysics").SlidingDoor[];
  mode: ClinicMode;
  reducedMotion: boolean;
  /** Tâm phòng đã chọn (mét, world). Bay tới phòng ở overview, xoay về phòng khi đi tự do. */
  selectedCenter: { x: number; z: number; span?: number } | null;
  /** true khi đang đi bộ theo hành trình (stepper) — walk thường thì false. */
  journeyWalkActive: boolean;
  /** Điểm spawn vào walk + yaw khởi tạo do shell tính (entrance/ER...). */
  walkSpawn: WalkSpawn;
  previewSpawn?: WalkSpawn;
  speed: 1 | 3 | 5;
  /** Shell giữ ref này để gọi dollyBy/orbitStep/setTouchMove/respawn... từ DOM ngoài Canvas. */
  controlsRef: { current: ClinicControls | null };
  onModeRequest: (mode: ClinicMode, reason: CameraModeRequestReason) => void;
  onZoomLimitChange: (limits: ZoomLimits) => void;
  /** Tăng mỗi khi shell muốn camera phản ứng với lựa chọn hiện tại — kể cả chọn lại CÙNG phòng. */
  flyNonce: number;
  /**
   * Phần tử focusable của shell (wrapperRef) làm `container` cho controls.
   * Bỏ trống -> dùng canvas.parentElement (div do R3F tạo bao quanh canvas).
   * Nên cấp: controls xét wrapperFocused() theo đúng phần tử này cho phím tắt.
   */
  containerEl?: RefObject<HTMLElement | null>;
  /** Tuỳ chọn: thông điệp cho live region của shell. */
  onAnnounce?: (msg: string) => void;
  /**
   * Tuỳ chọn: chèn render khi controls xin vẽ lại (onRequestRender).
   * Mặc định dùng invalidate() của R3F. Chỉ truyền khi shell dùng
   * frameloop="demand" và muốn tự kiểm soát nhịp vẽ.
   */
  onRequestRender?: () => void;
}

/** yawDeg theo quy ước controls.ts: 0 = hướng -z (bắc), tăng về +x (đông). */
function yawDegToward(from: { x: number; z: number }, to: { x: number; z: number }): number {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  return ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
}

export function CameraRig(props: CameraRigProps) {
  const { controlsRef, containerEl, flyNonce } = props;
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const invalidate = useThree((s) => s.invalidate);

  // Callbacks/props mới nhất cho controls tạo một lần (tránh stale closure).
  const propsRef = useRef(props);
  useEffect(() => { propsRef.current = props; });

  // --- Tạo controls một lần -------------------------------------------------
  useEffect(() => {
    const canvas = gl.domElement;
    const container = containerEl?.current ?? canvas.parentElement;
    if (!(camera instanceof THREE.PerspectiveCamera)) {
      console.warn("[cameraRig] CameraRig cần PerspectiveCamera; bỏ qua controls.");
      return;
    }
    if (!container) {
      console.warn("[cameraRig] Không tìm được container cho controls; bỏ qua.");
      return;
    }

    // Colliders tính 1 lần: tường của buildColliders (bỏ furniture cũ
    // tag "furniture:" — trùng/vị trí lệch với furnitureSpec mới) + 170
    // AABB của furnitureSpec, trừ outdoor collider chồng hình vuông
    // spawn ±0.35 m (spawn main/ER — vd ambulance bãi ER). Chi tiết:
    // lane25/integration/COLLIDER-FIX.md.
    const spawnBoxes = [ENTRANCE_POINT, ER_ENTRANCE_POINT].map((p) => {
      const w = toWorld(p.x, p.y);
      return { minX: w.x - 0.35, maxX: w.x + 0.35, minZ: w.z - 0.35, maxZ: w.z + 0.35 };
    });
    const hitsSpawn = (c: { minX: number; maxX: number; minZ: number; maxZ: number }) =>
      spawnBoxes.some(
        (s) => c.minX < s.maxX && c.maxX > s.minX && c.minZ < s.maxZ && c.maxZ > s.minZ,
      );
    const colliders = [
      ...props.doorStates.flatMap(door => door.leaves),
      ...buildColliders(CLINIC_ROOMS).filter((c) => !c.tag.startsWith("furniture:")),
      ...furnitureColliders(buildAllFurniture(CLINIC_ROOMS)).filter((c) => !hitsSpawn(c)),
    ];
    const controls = createClinicControls({
      container,
      canvas,
      camera,
      colliders,
      callbacks: {
        onModeRequest: (m, reason) => propsRef.current.onModeRequest(m, reason),
        onRequestRender: () => {
          const override = propsRef.current.onRequestRender;
          if (override) override();
          else invalidate();
        },
        onZoomLimitChange: (limits) => propsRef.current.onZoomLimitChange(limits),
        onAnnounce: (msg) => propsRef.current.onAnnounce?.(msg),
      },
      collideWalk: (pos, dx, dz) => {
        const moved = resolveMove(pos, dx, dz, walkRadius(container.dataset.wheelchair === 'true'), colliders);
        // Clamp biên sàn giống ClinicScene.tsx bản imperative hiện tại.
        return {
          x: Math.min(40, Math.max(-34, moved.x)),
          z: THREE.MathUtils.clamp(moved.z, -FLOOR_H * METRES_PER_UNIT / 2, FLOOR_H * METRES_PER_UNIT / 2),
        };
      },
      get reducedMotion() { return propsRef.current.reducedMotion; },
      internalLoop: false, // R3F useFrame dưới đây là nhịp lái duy nhất (tránh double-step)
      // pointerLockOnDrag: giữ mặc định false của controls (đúng UX spec).
    });
    controls.attach();
    controlsRef.current = controls;
    // D4 (PERF-OPT §4.2): một frame đầu bảo hiểm dưới demand — ReadyGate và
    // lần vẽ đầu không phụ thuộc tương tác đầu tiên của người dùng.
    invalidate();

    return () => {
      controls.dispose(); // = detach(): gỡ listener + OrbitControls + RAF nội bộ
      if (controlsRef.current === controls) controlsRef.current = null;
    };
    // Tạo một lần. containerEl/controlsRef là ref ổn định từ shell.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, camera, invalidate]);

  // Keep speed changes separate from setMode: toggling Run must not respawn.
  useEffect(() => {
    controlsRef.current?.setSpeed(props.mode === "walk" ? props.speed : 1);
  }, [controlsRef, props.speed, props.mode, camera, gl]);

  // --- Đồng bộ mode do shell giữ -------------------------------------------
  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    if (props.mode === "walk") {
      controls.setMode("walk", { spawn: props.previewSpawn ?? propsRef.current.walkSpawn });
    } else {
      controls.setMode("overview");
    }
    // walkSpawn đọc qua propsRef tại thời điểm đổi mode: shell muốn respawn
    // giữa chừng thì gọi trực tiếp controlsRef.current.respawn(spawn).
  }, [props.mode, props.previewSpawn, controlsRef]);

  // --- Fly-to / aim khi shell tăng flyNonce ---------------------------------
  const prevFlyNonceRef = useRef(flyNonce);
  useEffect(() => {
    if (flyNonce === prevFlyNonceRef.current) return;
    prevFlyNonceRef.current = flyNonce;
    const controls = controlsRef.current;
    if (!controls) return;

    const { mode, selectedCenter, journeyWalkActive, walkSpawn, previewSpawn } = propsRef.current;
    if (mode === "walk" && previewSpawn) return;
    if (mode === "overview") {
      if (selectedCenter) controls.flyToRoom({ ...selectedCenter });
    } else if (journeyWalkActive) {
      // Each tour leg begins at the previous door, even when a stop was skipped.
      controls.respawn(walkSpawn);
    } else if (selectedCenter) {
      // Walk thường + chọn phòng từ list/picker/panel: chỉ re-aim về phía phòng
      // (không teleport/respawn) để người đi bộ thấy được phòng vừa chọn ở đâu.
      controls.aimWalk(yawDegToward(controls.getWalkPose().pos, selectedCenter));
    }
  }, [flyNonce, controlsRef]);

  // --- Nhịp bước của controls theo nhịp render R3F --------------------------
  useFrame((_, delta) => {
    if (!props.suspended) controlsRef.current?.step(delta * 1000);
  });

  return null;
}

