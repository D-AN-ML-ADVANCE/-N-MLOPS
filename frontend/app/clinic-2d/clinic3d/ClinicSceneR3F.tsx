"use client";

/**
 * ClinicSceneR3F.tsx — bản R3F của ClinicScene (lane scene-r3f-wrapper).
 *
 * Cùng hợp đồng props/handle với ./ClinicScene (imperative thuần Three),
 * chỉ đổi renderer bên trong: @react-three/fiber <Canvas> + CameraRig
 * (bọc controls.ts) + ClinicScenery + ClinicFurniture. SparkLayer tắt
 * mặc định và nạp lười từ ./sparkLayer (chunk spark ~983KB gzip, xem
 * _clinic2d_safe/lane25/spark/SPARK.md) — chưa bật vì chưa có file splat.
 *
 * File này KHÔNG tự tạo controls: CameraRig tạo ClinicControls một lần
 * và giữ instance trong `controlsRef` dưới đây; handle chuyển thẳng
 * xuống controlsRef. Mapping đầy đủ + logic spawn/flyNonce/onReady:
 * _clinic2d_safe/lane25/wrapper/WRAPPER.md (theo API-CONTRACT.md của
 * lane integration).
 */

import {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";
import * as THREE from "three";
import Atmosphere from './Atmosphere';
import CallDisplays from './CallDisplays';
import Glass from './Glass';
import Hvac from './Hvac';
import Building from './Building';
import Foliage from './Foliage';
import Target from './Target';
import People from './People';
import Avatar from './Avatar';
import Graphics from './Graphics';
import Resolution from './Resolution';
import SceneLighting from './SceneLighting';
import { ExteriorTour, RoomInfo, tourLabels } from './SceneGuide';

const motionPerformance = { min: .85, max: 1, debounce: 450 };
import { Canvas, useFrame } from "@react-three/fiber";
import {
  CLINIC_ROOMS, FLOOR_W, FLOOR_H, isForecourt,
  ENTRANCE_POINT,
  ER_ENTRANCE_POINT,
  roomById,
} from "@/lib/clinic2d-data";
import { createDoorStates } from "./Doors";
import { CameraRig } from "./cameraRig";
import {GARDENS,toWorld as gardenPoint} from './sceneSpec';
import CoreModel from './CoreModel';
import UpperDoors from './UpperDoors';
import {wards,slab} from './wards';
import Wings from './Wings';
import {core,elevation} from './levels';
import { SparkLayer } from "./sparkLayer";
import { ClinicScenery } from "./scenery";
import { ClinicFurniture } from "./furniture3d";
import {arrival,checkpointRadius} from './walkSpace';
import { doorwayForRoom, rectToWorld, toWorld, S } from "./sceneSpec";
import type { ClinicControls, ClinicMode, WalkSpawn } from "./controls";
import { SceneBoundary } from "./ClinicScene";
import type {
  ClinicSceneHandle,
  ClinicSceneProps,
} from "./ClinicScene";

// Re-export để shell đổi import từ ./ClinicScene sang file này dễ dàng:
//   import ClinicSceneR3F, { type ClinicSceneHandle } from "./clinic3d/ClinicSceneR3F"
export type {
  ClinicSceneHandle,
  ClinicSceneProps,
  ModeRequestReason,
} from "./ClinicScene";

/**
 * SparkLayer ở ./sparkLayer tự dynamic-import @sparkjsdev/spark trong
 * effect và render null khi enabled=false — import tĩnh component này
 * không kéo chunk spark (~983KB gzip, xem SPARK.md mục 5.2).
 * Hiện giữ enabled=false tuyệt đối: không fetch .spz, không tạo object.
 * Khi có file splat thật ở public/clinic3d/splats.spz: đặt SPARK_ENABLED = true.
 */
const SPARK_ENABLED = false;

/** Hạ tường khi overview — hằng số thật ClinicScene.tsx:55 (WALL_GROUP_OVERVIEW_SCALE_Y). */
const WALL_GROUP_OVERVIEW_SCALE_Y = 0.42;
/** Khoảng cách double-click zoom bản cũ (ClinicScene.tsx:554). */
const ZOOM_ROOM_DISTANCE_M = 5;

/**
 * Accessible name for the 3D viewport host. The inner canvas is aria-hidden
 * (it is a rendering target, not content), so the host div carries role="img"
 * plus this label to describe the map as a whole. The full text alternative
 * stays in the shell: the room list plus the sr-only `clinic3d-scene-desc`
 * paragraph referenced by the wrapper's aria-describedby.
 */
const CANVAS_ARIA_LABEL: Record<string, string> = {
  es: "Plano 3D del hospital: 48 salas en 6 categorías y 3 zonas, con pasillos, entrada principal y acceso de ambulancias.",
  fr: "Plan 3D de l’hôpital : 48 salles en 6 catégories et 3 zones, couloirs, entrée principale et accès des ambulances.",
  zh: "医院三维地图：六类共48个房间，分布在主楼、西翼和东翼，标有走廊、正门和救护车通道。",
  hi: "अस्पताल का 3D नक्शा: 3 क्षेत्रों में 6 श्रेणियों के 48 कमरे, गलियारे, मुख्य प्रवेश और एम्बुलेंस का रास्ता।",
  vi: "Bản đồ 3D bệnh viện: sơ đồ 48 phòng chia 6 nhóm chức năng trong 3 khu (trung tâm, tây, đông), có hành lang nối, cổng chính và bãi xe cấp cứu",
  en: "Hospital 3D map: floor plan of 48 rooms in 6 functional categories across 3 zones (main, west, east) with connecting corridors, the main entrance and the ambulance bay",
};

type Center = { x: number; z: number; span?: number };

/** Tâm hình học rect phòng theo mét world — selectedCenter cho CameraRig (không phải door). */
function roomCenter(roomId: string): Center | null {
  const room = roomById(roomId);
  if (!room) return null;
  const w = rectToWorld(room.rect);
  return { x: w.cx, z: w.cz, span: isForecourt(room.id) ? w.w : undefined };
}

/** yawDeg quy ước controls.ts: 0 = hướng -z (bắc), tăng về +x. Port ClinicScene.tsx `yawToward` (369-373). */
function yawToward(from: Center, to: Center): number {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  if (Math.hypot(dx, dz) < 1e-6) return 0;
  return ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
}

const compassLabels: Record<string, string[]> = {
  en: ["Direct", "Corridor"], vi: ["Thẳng", "Hành lang"], zh: ["直线", "走廊"],
  es: ["Directo", "Pasillo"], fr: ["Direct", "Couloir"], hi: ["सीधा", "गलियारा"],
};

type PathPoints = readonly { x: number; y: number }[];

function corridorGuide(points: PathPoints, x: number, y: number, previous: number) {
  let best = Infinity, remaining = 0, segment = -1, tail = 0;
  for (let i = points.length - 2; i >= 0; i--) {
    const a = points[i], b = points[i + 1];
    const dx = b.x - a.x, dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    if (!length) continue;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy)));
    const offset = Math.hypot(x - a.x - t * dx, y - a.y - t * dy);
    // Keep the current leg through small camera movements at crossings.
    const score = offset * S - (i === previous ? 0.15 : 0);
    if (score < best || (score === best && t < 1)) {
      best = score;
      segment = i;
      remaining = (tail + (1 - t) * length) * S;
    }
    tail += length;
  }
  if (segment < 0) return null;
  let target = points[segment + 1];
  for (let j = segment + 2; j < points.length && Math.hypot(target.x - x, target.y - y) * S < 0.4; j++) {
    target = points[j];
  }
  return { target, remaining, segment };
}

function WalkLocator({ upper,trail,reached,marker, bearing, distance, roomId, points, locale }: {
  points?: PathPoints;
  locale?: string;
  reached:boolean;
  upper:boolean;
  trail:RefObject<SVGPolylineElement|null>;
  marker: RefObject<SVGGElement | null>;
  bearing: RefObject<SVGSVGElement | null>;
  distance: RefObject<HTMLSpanElement | null>;
  roomId: string;
}) {
  const last = useRef<{ points?: PathPoints; segment: number }>({ segment: -1 });
  const labels = compassLabels[locale ?? "vi"] ?? compassLabels.en;
  const goal=useMemo(()=>arrival(roomId),[roomId]);
  const door=goal && {x:goal.x/S+FLOOR_W/2,y:goal.z/S+FLOOR_H/2};
  const facing = useMemo(() => new THREE.Vector3(), []);
  // Follow the demand-rendered camera without scheduling a second frame loop.
  useFrame(({ camera }) => {
    if (!marker.current) return;
    const player = camera.userData.walker ?? camera.position;
    const x = player.x / S + FLOOR_W / 2;
    const y = player.z / S + FLOOR_H / 2;
    camera.getWorldDirection(facing);
    const angle = Math.atan2(facing.x, -facing.z) * 180 / Math.PI;
    if(upper){
      const path=camera.userData.guide as {x:number;z:number}[]|undefined;
      const u=player.x-core.x, v=player.z-core.z;
      marker.current.setAttribute('transform', 'translate('+u+' '+v+') rotate('+angle+')');
      trail.current?.setAttribute('points',path?.length?[player,...path].map(p=>(p.x-core.x)+','+(p.z-core.z)).join(' '):'');
      return;
    }
    if (door && bearing.current && distance.current) {
      const previous = last.current.points === points ? last.current.segment : -1;
      const path = camera.userData.guide as {x:number;z:number}[]|undefined;
      const guide = path?.length ? { segment:-1,
        target: {x:path[0].x/S+FLOOR_W/2, y:path[0].z/S+FLOOR_H/2},
        remaining: path.reduce((sum,p,i)=>{const from=path[i-1]??player; return sum+Math.hypot(p.x-from.x,p.z-from.z);},0)
      } : points && corridorGuide(points, x, y, previous);
      last.current.points = points;
      last.current.segment = guide?.segment ?? -1;
      const direct = Math.hypot(door.x - x, door.y - y) * S;
      const near = !path?.length && direct<4;
      const target = near ? door : guide?.target ?? door;
      const dx = target.x - x, dy = target.y - y;
      const metres = near ? Math.ceil(direct*10)/10 : Math.ceil(guide?.remaining ?? direct);
      const label = reached ? '✓ '+roomId.toUpperCase() : (near?roomId.toUpperCase():labels[guide ? 1 : 0]) + " " + metres + " m";
      if (distance.current.textContent !== label) distance.current.replaceChildren(label);
      bearing.current.style.setProperty("transform", "rotate(" + (Math.atan2(dx, -dy) * 180 / Math.PI - angle) + "deg)");
      bearing.current.style.setProperty("display", reached ? "none" : "block");
    }
    marker.current.setAttribute("transform", `translate(${x} ${y}) rotate(${angle})`);
  });
  if(upper||!goal) return null;
  const radius=checkpointRadius(roomId);
  return <mesh raycast={()=>{}} position={[goal.x,.074,goal.z]} rotation={[-Math.PI/2,0,0]}>
    <ringGeometry args={[radius-.085,radius,48]}/>
    <meshBasicMaterial toneMapped={false} color={reached?'#26ff99':'#ffbc21'}/>
  </mesh>;
}

function computeWalkSpawn(props: ClinicSceneProps): WalkSpawn {
  const room = roomById(props.selectedId) ?? CLINIC_ROOMS[0];
  const pts = props.route?.points;
  const originPx = pts?.[0] ?? (room.category === "capcuu" ? ER_ENTRANCE_POINT : ENTRANCE_POINT);
  const origin = toWorld(originPx.x, originPx.y);
  const aimPx = pts?.[1] ?? room.door;
  const aim = toWorld(aimPx.x, aimPx.y);
  // HIDDEN28-ERVIEW (lane er-view27, thu hẹp aim): spawn ER (1188,484) aim
  // mặc định tới erCorner (1188,542) cho yaw 180° nhìn dọc tường đông
  // (x=1180px, tâm spawn cách tường 0.4m về phía đông) nên tường hồng ép
  // nửa phải khung đầu. Bản trước chếch 27.35° đông (aim (1218,542),
  // yaw 152.65°) chỉ cách bearing góc tây-nam xe cứu thương (1200,500)
  // yaw 143.13° có 9.52° (tia chỉ trượt mép tây xe 3.7px=0.19m tại y=500)
  // — quá sát thân xe. Thu hẹp về aim (1204,542): yaw 164.58°, lệch
  // 15.42° đông của nam, cách bearing góc tây-nam xe 21.45° và tia trượt
  // mép tây xe 7.6px=0.38m tại y=500; tường đông (1180,542) ở bearing
  // 187.85° nên lệch phải 23.27° khỏi trục nhìn (thay vì 7.85° ở aim mặc
  // định) và tia trung tâm không bao giờ cắt tường x=1180. Chỉ đổi aim —
  // pos spawn/route giữ nguyên.
  const isErEntrance = originPx === ER_ENTRANCE_POINT || (originPx.x === 1188 && originPx.y === 484);
  if (isErEntrance) {
    const yardAim = toWorld(1204, 542);
    return {
      pos: { x: origin.x, z: origin.z },
      yawDeg: yawToward({ x: origin.x, z: origin.z }, yardAim),
    };
  }
  return {
    pos: { x: origin.x, z: origin.z },
    pitchDeg: originPx.y === ENTRANCE_POINT.y ? -4 : undefined,
    yawDeg: yawToward({ x: origin.x, z: origin.z }, { x: aim.x, z: aim.z }),
  };
}

/**
 * Cổng sẵn sàng trong Canvas: ở frame đầu (controls của CameraRig đã có),
 * tự bay instant tới initialRoomId (deep-link) rồi phát onReady đúng một
 * lần. CameraRig bỏ qua flyNonce khởi tạo nên deep-link không đi qua nonce.
 */
function ReadyGate({
  controlsRef,
  initialRoomId,
  initialMode,
  onReadyOnce,
}: {
  controlsRef: RefObject<ClinicControls | null>;
  initialRoomId: string | null;
  initialMode: ClinicMode;
  onReadyOnce: () => void;
}) {
  const doneRef = useRef(false);
  useFrame(() => {
    if (doneRef.current) return;
    const controls = controlsRef.current;
    if (!controls) return;
    doneRef.current = true;
    const center = initialRoomId ? roomCenter(initialRoomId) : null;
    if (center && initialMode === "overview") {
      controls.flyToRoom(center, { instant: true });
    }
    onReadyOnce();
  });
  return null;
}

/**
 * Ghi draw calls/triangles lên dataset của wrapper shell — parity với
 * ClinicScene imperative cũ để QA đo hiệu năng bằng data-draw-calls trên host.
 * D5 (PERF-OPT §4.2): dưới frameloop="demand" nhịp frame về ~0 lúc idle nên
 * đếm theo frame mất tác dụng; reporter đọc gl.info.render theo interval
 * 500ms thay thế. Chỉ ghi khi số vừa render khác 0 (gl.info reset sau mỗi
 * render; đọc lúc idle cho 0 và sẽ ghi đè số thật cuối cùng) — giữ số của
 * frame render gần nhất.
 */
function DrawStatsReporter() {
  const glRef = useRef<{ info: { render: { calls: number; triangles: number } }; domElement: HTMLElement } | null>(null);
  // gl được gắn qua useFrame một lần (frame đầu luôn chạy khi demand mount).
  useFrame(({ gl }) => {
    glRef.current = gl as unknown as typeof glRef.current;
  });
  useEffect(() => {
    const id = setInterval(() => {
      const gl = glRef.current;
      if (!gl) return;
      const calls = gl.info.render.calls;
      if (!calls) return; // idle: giữ số của frame render gần nhất
      const host = gl.domElement.closest<HTMLElement>("[data-testid='clinic3d-canvas-host']");
      if (!host) return;
      host.dataset.drawCalls = String(calls);
      host.dataset.triangles = String(gl.info.render.triangles);
    }, 500);
    return () => clearInterval(id);
  }, []);
  return null;
}

export interface WebglContextState {
  lost: boolean;
  mounted: boolean;
}

/**
 * Pure reducer for `webglcontextlost`. `preventDefault()` tells the browser the
 * canvas intends to recover; the first loss per mounted canvas notifies the shell
 * once (idempotent), so a burst of lost events cannot stack banners. The actual
 * GPU restoration is done by three/R3F; this layer only tracks UI state.
 */
export function applyWebglContextLost(
  event: { preventDefault: () => void },
  state: WebglContextState,
  notify: () => void,
): void {
  event.preventDefault();
  if (!state.mounted || state.lost) return;
  state.lost = true;
  notify();
}

/** Pure reducer for `webglcontextrestored`: clears the latch and notifies once. */
export function applyWebglContextRestored(
  state: WebglContextState,
  notify: () => void,
): void {
  if (!state.mounted || !state.lost) return;
  state.lost = false;
  notify();
}

const ClinicSceneR3F = memo(forwardRef<ClinicSceneHandle, ClinicSceneProps>(
  function ClinicSceneR3F(props, ref) {
    const checkpointGoal=useMemo(()=>arrival(props.selectedId),[props.selectedId]);
    const trail=useRef<SVGPolylineElement>(null);
    const locator = useRef<SVGGElement>(null);
    const bearing = useRef<SVGSVGElement>(null);
    const distance = useRef<HTMLSpanElement>(null);
    const propsRef = useRef(props);
    useEffect(() => { propsRef.current = props; });

    const fpsRef = useRef<HTMLSpanElement>(null);
    const prefs = props.preferences;
    const controlsRef = useRef<ClinicControls | null>(null);
    const glRef = useRef<WebGLRendererLike | null>(null);
    const mountedRef = useRef(false);
    const readyReportedRef = useRef(false);
    const errorReportedRef = useRef(false);
    const [failed, setFailed] = useState(false);
    const [tour, setTour] = useState(false);
    const canTour = props.exterior && props.mode === 'overview' && !props.reducedMotion && !prefs.steady && !failed;
    const touring = canTour && tour;
    const stopTour = useCallback(() => setTour(false), []);
    const labels = tourLabels[props.locale ?? 'vi'] ?? tourLabels.en;
    const selectedRoom = roomById(props.selectedId);
    useEffect(() => {
      if (!tour) return;
      if (!canTour) { stopTour(); return; }
      const cancel = (event: Event) => {
        if (event.target instanceof Element && event.target.closest('[data-exterior-tour]') &&
            (!(event instanceof KeyboardEvent) || event.key !== 'Escape')) return;
        stopTour();
      };
      const events = ['keydown', 'pointerdown', 'wheel', 'resize'];
      events.forEach(type => window.addEventListener(type, cancel, true));
      return () => events.forEach(type => window.removeEventListener(type, cancel, true));
    }, [canTour, tour, stopTour]);
    const suppressNextNonceForRef = useRef<string | null>(null);
    const prevSelectedRef = useRef<string | null>(null);
    // Latch shared by both WebGL context handlers; `mounted` gates notifications
    // after unmount. A ref (not state) because the handlers run outside React.
    const contextStateRef = useRef<WebglContextState>({ lost: false, mounted: false });
    const [flyNonce, setFlyNonce] = useState(0);
    const [canvasEl, setCanvasEl] = useState<HTMLCanvasElement | null>(null);
    const [paused, setPaused] = useState(false);
    useEffect(() => {
      if (!canvasEl || failed) return;
      let inView = true;
      const sync = () => setPaused(document.hidden || !inView);
      const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(entries => {
        inView = entries[entries.length - 1].isIntersecting;
        sync();
      });
      observer?.observe(canvasEl);
      document.addEventListener('visibilitychange', sync);
      sync();
      return () => {
        observer?.disconnect();
        document.removeEventListener('visibilitychange', sync);
      };
    }, [canvasEl, failed]);
    // Điện thoại/tablet (pointer coarse hoặc viewport <=640px): cap DPR 1.5 như
    // bản imperative cũ (controls.ts:7 "pixelRatio cap 2 (1.5 mobile)"), giảm
    // ~44% pixel tô mỗi frame; desktop giữ cap 2. Tính 1 lần lúc mount.
    const [dpr] = useState<[number, number]>(() => {
      if (typeof window === "undefined" || typeof window.matchMedia !== "function") return [1, 2];
      const coarse = window.matchMedia("(pointer: coarse)").matches;
      const narrow = window.matchMedia("(max-width: 640px)").matches;
      return [1, coarse || narrow ? 1.5 : 2];
    });
    // Tâm phòng "override" cho handle flyToRoom / double-click zoom tới
    // phòng chưa (hoặc không) qua selectedId của shell; xoá khi selectedId đổi.
    const [overrideCenter, setOverrideCenter] = useState<Center | null>(null);
    const bumpFly = useCallback(() => setFlyNonce((n) => n + 1), []);

    // Snapshot lúc mount cho deep-link (ReadyGate đọc giá trị này, không
    // đọc props sau này — initialRoomId chỉ có ý nghĩa ở lần đầu).
    const [initialSnapshot] = useState(() => ({
      roomId: props.initialRoomId,
      mode: props.mode,
    }));

    useLayoutEffect(() => {
      const contextState = contextStateRef.current;
      mountedRef.current = true;
      contextState.mounted = true;
      return () => {
        mountedRef.current = false;
        contextState.mounted = false;
      };
    }, []);

    // Shadow map tĩnh (onCreated đặt autoUpdate=false): vật castShadow đổi hình
    // duy nhất khi mode đổi (overview wall=0.42 <-> walk wall=1 -> tường + cánh
    // cửa scale lại). Xin three vẽ lại shadow map đúng commit này; các frame
    // chỉ đổi camera (orbit/walk) bỏ toàn bộ shadow pass (5 draw call + 2048²).
    // Cập nhật qua glRef (ref cục bộ) để không mutate giá trị trả từ hook.
    useLayoutEffect(() => {
      const gl = glRef.current;
      if (gl) gl.shadowMap.needsUpdate = true;
    }, [props.mode]);


    // onError latch 1 lần toàn cục; onReady không bao giờ phát sau onError
    // và không phát lần hai. Cả hai đều im lặng sau unmount.
    const reportErrorOnce = useCallback((error: unknown) => {
      if (!mountedRef.current || errorReportedRef.current) return;
      errorReportedRef.current = true;
      setFailed(true);
      propsRef.current.onError(error);
    }, []);
    const reportReadyOnce = useCallback(() => {
      if (!mountedRef.current || readyReportedRef.current || errorReportedRef.current) return;
      readyReportedRef.current = true;
      propsRef.current.onReady();
    }, []);

    // Background tabs can suspend the first frame indefinitely.
    useEffect(() => {
      if (failed) return;
      let timer: number | undefined;
      const arm = () => {
        window.clearTimeout(timer);
        if (document.hidden || readyReportedRef.current) return;
        timer = window.setTimeout(() => {
          if (!readyReportedRef.current && !contextStateRef.current.lost) {
            reportErrorOnce(new Error("3D map did not render its first frame"));
          }
        }, 30000);
      };
      arm();
      document.addEventListener("visibilitychange", arm);
      return () => {
        window.clearTimeout(timer);
        document.removeEventListener("visibilitychange", arm);
      };
    }, [failed, reportErrorOnce]);

    // Context loss is recoverable, so it must NOT consume the one-shot error
    // latch used by real render failures. preventDefault() asks the browser to
    // keep the canvas alive; the shell shows a transient "recovering" banner.
    const onContextLost = useCallback((event: Event) => {
      applyWebglContextLost(event, contextStateRef.current, () => propsRef.current.onContextLost?.());
    }, []);
    const onContextRestored = useCallback(() => {
      // Shadow map is static (autoUpdate=false, xem onCreated): sau khi context
      // mất/khôi phục phải xin three vẽ lại bản đồ bóng 1 lần.
      applyWebglContextRestored(contextStateRef.current, () => {
        const gl = glRef.current;
        if (gl) {
          gl.shadowMap.needsUpdate = true;
          gl.invalidate();
        }
        propsRef.current.onContextRestored?.();
      });
    }, []);

    // Both listeners attach/gỡ theo canvasEl do onCreated set (effect chạy sau
    // onCreated khi state đổi). Idempotent ở mức DOM: đúng 1 listener mỗi loại.
    useEffect(() => {
      if (!canvasEl || failed) return;
      canvasEl.addEventListener("webglcontextlost", onContextLost);
      canvasEl.addEventListener("webglcontextrestored", onContextRestored);
      return () => {
        canvasEl.removeEventListener("webglcontextlost", onContextLost);
        canvasEl.removeEventListener("webglcontextrestored", onContextRestored);
      };
    }, [canvasEl, failed, onContextLost, onContextRestored]);

    // walkSpawn theo đúng spawnForSelected cũ; giữ bản "hiện tại" cho respawnAtOrigin().
    const walkSpawn = useMemo(
      () => computeWalkSpawn(props),
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [props.selectedId, props.route],
    );
    const doorStates = useMemo(() => createDoorStates(), []);
    const previewSpawn = useMemo<WalkSpawn | undefined>(() => {
      if (!props.preview) return;
      if ("roomId" in props.preview) {
        const room = roomById(props.preview.roomId);
        if (!room || isForecourt(room.id)) return;
        const { cxPx, cyPx, inward } = doorwayForRoom(room);
        const inside = props.preview.station === "inside";
        const east = room.zone === "east";
        const offset = inside ? 8 : east ? -18 : -25;
        const pos = toWorld(cxPx + offset * inward.x, cyPx + offset * inward.y);
        return { pos, yawDeg: Math.atan2(inward.x, -inward.y) * 180 / Math.PI, pitchDeg: inside ? -16 : east ? 26 : 21, fov: inside ? undefined : east ? 82 : 74 };
      }
      // Frame a single machine or call board on narrow screens, clear of touch controls.
      const { narrow, station } = props.preview;
      // Safe standing points by the ER rear doors, P203 locker and P603 recovery bed.
      if (station === 'chair') return {pos:toWorld(300,914),yawDeg:0,pitchDeg:-39};
      if (station === 'ambulance') return {pos:toWorld(1192,431),yawDeg:129,pitchDeg:-9};
      if (station === 'locker') return {pos:toWorld(815,869),yawDeg:0,pitchDeg:-19};

      const [x, y] = {
        kiosk: [narrow ? 798 : 814.5, 948],
        counter: [919, 902],
        waiting: narrow ? [300, 914] : [365, 1006],
      }[station];
      return { pos: toWorld(x, y), yawDeg: 0, pitchDeg: props.preview.station === "waiting" ? 0 : -8 };
    }, [props.preview]);
    const walkSpawnRef = useRef(walkSpawn);
    useEffect(() => { walkSpawnRef.current = walkSpawn; });

    // selectedCenter = tâm rect phòng đang chọn; override (fly/zoom thủ
    // công) thắng cho tới lần selectedId đổi kế tiếp.
    const selectedCenter: Center | null = overrideCenter ?? roomCenter(props.selectedId);

    // ReadyGate handles the initial deep link. Later selections notify CameraRig.
    useEffect(() => {
      const prev = prevSelectedRef.current;
      prevSelectedRef.current = props.selectedId;
      if (prev === null || prev === props.selectedId) return;
      setOverrideCenter(null);
      if (suppressNextNonceForRef.current === props.selectedId) {
        // Đã bay thẳng (instant/5m) cho đúng phòng này — không cộng dồn nonce mặc định.
        suppressNextNonceForRef.current = null;
        return;
      }
      suppressNextNonceForRef.current = null;
      bumpFly();
    }, [props.selectedId, bumpFly]);

    useImperativeHandle(
      ref,
      () => ({
        flyToRoom(roomId, opts) {
          const center = roomCenter(roomId);
          if (!center) return;
          setOverrideCenter(center);
          if (opts?.instant) {
            // Bay thẳng tức thì, không tăng nonce nối tiếp (tránh chuyến bay
            // animated của CameraRig ghi đè lên instant). Chỉ có tác dụng ở
            // overview — flyToRoom của controls tự no-op ở walk.
            controlsRef.current?.flyToRoom(center, { instant: true });
            if (propsRef.current.mode === "overview") suppressNextNonceForRef.current = roomId;
          } else {
            bumpFly();
          }
        },
        enterWalk() {
          // Vào walk luôn áp spawn hiện tại đồng bộ: setMode của CameraRig
          // chạy sau render có thể giữ yaw cũ của walk pose trước đó.
          propsRef.current.onModeChange("walk", "button");
          controlsRef.current?.respawn(walkSpawnRef.current);
        },
        respawnAtOrigin() {
          // Vào walk qua handle này cũng phải áp spawn hiện tại: nếu đang
          // overview, gọi onModeChange trước rồi respawn ngay (controls có
          // thể vẫn overview trong cùng tick — khi đó CameraRig setMode sau
          // render sẽ áp walkSpawn mới nhất; respawn trực tiếp ở đây đảm bảo
          // yaw cổng chính không bị pose cũ ghi đè khi đã ở walk).
          if (propsRef.current.mode !== "walk") {
            propsRef.current.onModeChange("walk", "button");
          }
          controlsRef.current?.respawn(walkSpawnRef.current);
        },
        goHomeOverview(exterior=false) {
          const controls = controlsRef.current;
          if (!controls) return;
          // Khớp bản cũ: setMode overview trước vì flyHome tự no-op khi walk;
          // trùng với CameraRig setMode theo prop sau đó là idempotent.
          controls.setMode("overview");
          controls.flyHome({ instant: exterior || propsRef.current.reducedMotion, exterior });
          propsRef.current.onModeChange("overview", "home");
        },
        orbitStep(deltaDeg) {
          controlsRef.current?.orbitStep(deltaDeg);
        },
        dollyBy(factor) {
          controlsRef.current?.dollyBy(factor);
        },
        setTouchMove(v) {
          controlsRef.current?.setTouchMove(v);
        },
        setTouchTurn(v) {
          controlsRef.current?.setTouchTurn(v);
        },
        focusWrapper() {
          propsRef.current.wrapperRef.current?.focus({ preventScroll: true });
        },
      }),
      [bumpFly],
    );

    // Double-click phòng (scenery onZoomRoom): chọn phòng qua shell + bay
    // thẳng đúng 5m như bản cũ (S:554), không dựa nonce mặc định 7.5m.
    const handleZoomRoom = useCallback((id: string) => {
      const center = roomCenter(id);
      propsRef.current.onSelectRoom(id, "mesh");
      if (!center) return;
      setOverrideCenter(center);
      if (propsRef.current.mode === "overview") {
        suppressNextNonceForRef.current = id;
        controlsRef.current?.flyToRoom(center, { distanceM: ZOOM_ROOM_DISTANCE_M });
      }
    }, []);

    if (failed) return null;
    return (
      <div
        data-testid="clinic3d-canvas-host"
        className="absolute inset-0 h-full w-full"
        role="group"
        aria-label={CANVAS_ARIA_LABEL[props.locale ?? "vi"] ?? CANVAS_ARIA_LABEL.en}
      >
        <SceneBoundary onError={reportErrorOnce}>
          <Canvas
            shadows
            performance={motionPerformance}
            dpr={!canvasEl || prefs.quality==='auto'?dpr:({low:.8,medium:1,high:1.5,ultra:2})[prefs.quality]}
            gl={{ antialias: true, powerPreference: "high-performance" }}
            frameloop={paused ? "never" : "demand"}
            camera={{ fov: 50, position: [0, 34, 44], near: 0.1, far: 500 }}
            onCreated={({ gl, camera, invalidate }) => {
              // three 0.186 removed PCFSoftShadowMap; R3F's `shadows` boolean
              // still requests it, which logs a deprecation warning and falls
              // back anyway — pin the supported PCF filter explicitly.
              gl.shadowMap.type = THREE.PCFShadowMap;
              // Shadow map tĩnh: hướng sáng + vật castShadow (tường/cửa/furniture/
              // cây) không đổi khi camera bay/đi bộ dưới frameloop=demand, nên chỉ
              // vẽ lại khi tường đổi tỉ lệ (overview <-> walk, xem scenery.tsx)
              // hoặc sau context restore — bỏ 5 draw call + raster 2048² mỗi frame.
              gl.shadowMap.autoUpdate = false;
              gl.shadowMap.needsUpdate = true;
              camera.lookAt(0, 0, 0);
              glRef.current = { invalidate, get shadowMap() { return gl.shadowMap; } };
              setCanvasEl(gl.domElement);
              // Canvas thô không lọt tab order (QA 3.7): wrapper của shell mới là focus target.
              gl.domElement.setAttribute("aria-hidden", "true");
              gl.domElement.tabIndex = -1;
            }}
          >
            <SceneLighting night={props.night} quality={prefs.quality} shadows={prefs.shadows && !props.exterior} floor={props.level.floor} />
            <Atmosphere exterior={props.exterior} kind={props.weather} night={props.night} reducedMotion={paused || props.reducedMotion || prefs.steady} low={prefs.quality==='low'} mode={props.mode}/>
            {(props.exterior||props.mode==='walk') && <Glass shield={props.climate.shield} night={props.night} walk={props.mode==='walk'} reduced={props.reducedMotion || prefs.steady}/>}
            <Hvac mode={props.mode} exterior={props.exterior} night={props.night} {...props.climate} low={prefs.quality==='low'} reducedMotion={paused || props.reducedMotion || prefs.steady}/>
            {props.mode==='walk'&&props.level.floor===1&&GARDENS.map(({x,y},index)=>{
              const center=gardenPoint(x+40,y+23);
              return <mesh key={index} position={[center.x,.32,center.z]} onClick={event=>{
                if(event.distance>5||event.delta>5)return;
                event.stopPropagation();
                props.wrapperRef.current?.dispatchEvent(new CustomEvent('clinic-transit',{detail:index+1}));
              }}><boxGeometry args={[3.8,.55,2]}/><meshBasicMaterial transparent opacity={0} depthWrite={false}/></mesh>;
            })}
            <group position={[core.x,elevation(props.level.floor),core.z]}>
              <CoreModel locale={props.locale} floor={props.level.floor} open={props.mode==='walk'&&props.level.near===0} onChoose={props.mode==='walk'?kind=>props.wrapperRef.current?.dispatchEvent(new CustomEvent('clinic-use-core',{detail:kind==='lift'?0:-1})):undefined}/>
              {props.level.floor>1 && <>
                <Wings onSeat={props.onWardSeat} floor={props.level.floor} night={props.night} onRoom={props.onWing} zone={props.allowed(props.level.zone)?props.level.zone:''} values={props.values} onItem={props.onItem}/>
                <UpperDoors rooms={wards.filter(w=>w.floor===props.level.floor)} calls={Object.fromEntries(props.calls.map(c=>[c.code,c.token]))} open={props.wingOpen} ready={props.wingReady} onDoor={props.onWing} reduced={props.reducedMotion||prefs.steady}/>
              </>}
            </group>
            {props.level.floor === 1 && <Foliage weather={props.weather} reduced={paused || props.reducedMotion || prefs.steady} />}
            <Building mode={props.mode} exterior={props.exterior} night={props.night}/>
            <SceneBoundary onError={reportErrorOnce}>
              <CameraRig
                suspended={touring}
                doorStates={doorStates}
                previewSpawn={previewSpawn}
                mode={props.mode}
                speed={props.speed}
                reducedMotion={props.reducedMotion}
                selectedCenter={selectedCenter}
                journeyWalkActive={props.journeyWalkActive}
                walkSpawn={walkSpawn}
                controlsRef={controlsRef}
                onModeRequest={(mode, reason) => propsRef.current.onModeChange(mode, reason)}
                onZoomLimitChange={(limits) => propsRef.current.onZoomLimitChange(limits)}
                onAnnounce={(msg) => propsRef.current.announce(msg)}
                flyNonce={flyNonce}
                containerEl={props.wrapperRef}
              />
              {touring && <ExteriorTour stop={stopTour} />}
              <Resolution quality={prefs.quality} fps={prefs.fps} />
              {!props.exterior && props.mode === 'overview' && prefs.hints && selectedRoom &&
                <RoomInfo line={props.lines.find(line => line.code === selectedRoom.code)} id={selectedRoom.id} locale={props.locale ?? 'vi'} token={props.calls.find(c => c.code === selectedRoom.code)?.token} />}
              <ClinicScenery exterior={props.exterior} night={props.night} overcast={props.weather!=='clear'}
                doorStates={doorStates}
                calls={props.calls}
                busyRooms={props.busyRooms}
                onClear={props.onClear} allowed={props.allowed} onDoor={props.onDoor}
                reducedMotion={props.reducedMotion || prefs.steady}
                openDoorId={(props.preview?.station === "outside" || props.preview?.station === "inside") && props.doorOpen ? props.preview.roomId : null}
                closedDoorId={props.preview?.station === "outside" && !props.doorOpen ? props.preview.roomId : null}
                selectedId={props.selectedId}
                matchIds={props.matchIds}
                filtering={props.filtering}
                route={props.route}
                showRoute={!props.exterior && props.showRoute && !props.preview}
                onSelectRoom={(id, source) => propsRef.current.onSelectRoom(id, source)}
                onZoomRoom={handleZoomRoom}
                wallHeightScale={props.mode === "walk" || props.exterior ? 1 : WALL_GROUP_OVERVIEW_SCALE_Y}
                labelCulling={props.mode === "walk"}
                longWaitLabel={props.longWaitLabel}
                locale={props.locale}
              />
              {!props.exterior && props.level.floor === 1 && <CallDisplays lines={props.lines} state={props.boardState} locale={props.locale??'vi'} mode={props.mode} paused={paused || props.reducedMotion || prefs.steady || !prefs.ticker}/>}
              <ClinicFurniture pauseBoard={paused || props.reducedMotion || prefs.steady || !prefs.ticker} locale={props.locale} lines={props.lines} boardState={props.boardState} onAsset={props.mode === "walk" && props.level.floor===1 ? props.onAsset : undefined} />
              {props.mode === "walk" && <WalkLocator upper={props.level.floor>1} trail={trail} reached={props.reached} marker={locator} bearing={bearing} distance={distance} roomId={props.selectedId}
                locale={props.locale} points={props.showRoute && !props.preview ? props.route?.points : undefined} />}
              {SPARK_ENABLED ? (
                <SparkLayer
                  enabled
                  onError={(error) =>
                    propsRef.current.announce(
                      `Lớp splat 3D không tải được: ${error instanceof Error ? error.message : String(error)}`,
                    )
                  }
                />
              ) : null}
              <Graphics fps={prefs.fps} counter={fpsRef} showFps={!paused && prefs.showFps} shadows={prefs.shadows && prefs.quality!=='low'} />
              <People density={prefs.quality==='low'?0:prefs.density} busyRooms={props.busyRooms} mode={props.mode} reducedMotion={props.reducedMotion} />
              {props.level.floor===1 && props.mode==='walk' && <Target controlsRef={controlsRef} target={props.target} onTarget={props.onTarget} hints={prefs.hints && !props.seated} />}
              {props.level.floor===1 && props.mode==='walk' && prefs.third && <Avatar controlsRef={controlsRef} seated={props.seated} wheelchair={props.wheelchair} reducedMotion={props.reducedMotion || prefs.steady} />}
              <ReadyGate
                controlsRef={controlsRef}
                initialRoomId={initialSnapshot.roomId}
                initialMode={initialSnapshot.mode}
                onReadyOnce={reportReadyOnce}
              />
              {!paused && <DrawStatsReporter />}
            </SceneBoundary>
          </Canvas>
        </SceneBoundary>
        {canTour && <button type="button" data-exterior-tour aria-pressed={touring}
          className="absolute bottom-2 left-2 z-10 min-h-11 rounded-xl border border-white/70 bg-slate-950/90 px-3 text-xs font-semibold text-white shadow"
          onClick={() => setTour(value => !value)}>{labels[touring ? 1 : 0]}</button>}
        {prefs.showFps && <span className="pointer-events-none absolute left-2 top-1/2 z-10 rounded bg-slate-950/90 px-2 text-xs tabular-nums text-white"><span ref={fpsRef}/> FPS</span>}
        {props.level.floor===1 && props.level.near===-1 && props.mode === "walk" && !props.preview && (
          <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-2 z-10 flex min-h-8 -translate-x-1/2 items-center gap-1.5 rounded-full border border-white/60 bg-slate-950/90 px-3 text-xs font-bold tabular-nums text-white">
            <svg ref={bearing} width="16" height="16" viewBox="0 0 20 20" fill="#5eead4">
              <path d="M10 1 18 18 10 14 2 18Z" />
            </svg>
            <span className="whitespace-nowrap" ref={distance} />
          </div>
        )}
        {props.level.floor>1 && props.mode==='walk' && <svg aria-hidden="true" data-upper-map={props.level.floor} viewBox={[(slab.x-slab.w/2-1),(slab.z-slab.d/2-1),slab.w+2,slab.d+2].join(' ')} className="clinic-minimap pointer-events-none absolute left-2 top-2 z-10 w-[min(24%,144px)] rounded-lg border border-white/80 bg-slate-950/90 shadow">
          {wards.filter(w=>w.floor===props.level.floor).map(w=><rect key={w.code} x={w.x-2.85} y={w.z-w.depth/2+.25} width={5.7} height={w.depth-.5} rx={.45} fill={w.code===(props.level.zone||props.level.at)?'#fbbf24':w.access==='public'?'#0d9488':'#64748b'}/>)}
          <rect x="-2" y="-2" width="4" height="4" fill="#fbbf24" rx=".5"/>
          <polyline ref={trail} fill="none" stroke="#5eead4" strokeWidth="1.05" strokeLinejoin="round"/>
          <g ref={locator}><path d="M0 -3 2 2 0 1 -2 2Z" fill="#2563eb" stroke="white" strokeWidth=".7"/></g>
        </svg>}
        {props.level.floor===1 && props.mode === "walk" && (
          <svg aria-hidden="true" viewBox={`-80 -50 1400 ${FLOOR_H + 150}`} className={`clinic-minimap pointer-events-none absolute left-3 z-10 rounded-lg border border-white/80 bg-slate-900/90 shadow ${props.preview ? "bottom-3 w-[17%] sm:w-24" : "top-3 w-[min(23%,136px)]"}`}>
            {CLINIC_ROOMS.map(({ id, rect }) => (
              <rect key={id} x={rect.x} y={rect.y} width={rect.w} height={rect.h} rx="10" fill={id === props.selectedId ? "#fbbf24" : "#64748b"} />
            ))}
            {!props.preview && props.showRoute && props.route && (
              <polyline points={props.route.points.map(({ x, y }) => `${x},${y}`).join(" ")} fill="none" stroke="#5eead4" strokeWidth="23" strokeLinejoin="round" />
            )}
            {checkpointGoal && <circle cx={checkpointGoal.x/S+FLOOR_W/2} cy={checkpointGoal.z/S+FLOOR_H/2} r={76} fill="none" stroke={props.reached?'#37fca7':'#ffbc21'} strokeWidth={22}/>}
            <g ref={locator}>
              <path d="M0 -90 L60 60 L0 35 L-60 60 Z" fill="#2563eb" stroke="white" strokeWidth="17" strokeLinejoin="round" />
            </g>
          </svg>
        )}
      </div>
    );
  },
));

type WebGLRendererLike = {
  invalidate(): void;
  shadowMap: { autoUpdate: boolean; needsUpdate: boolean };
};

export default ClinicSceneR3F;
