/**
 * controls.ts — Camera/controls cho Clinic 3D (live)
 * =====================================================================
 * File này đang chạy thật qua createClinicControls() trong ClinicScene.tsx.
 *   - STACK.md (lane24/stack): three thuần, OrbitControls từ
 *     "three/addons/controls/OrbitControls.js", import * as THREE,
 *     pixelRatio cap 2 (1.5 mobile), render-on-demand, dispose sạch.
 *   - UX.md (lane24/ux): overview orbit + walk first-person,
 *     WASD/arrows + Q/E, drag-look (KHÔNG pointer-lock — UX §1.5.2/§2.2.2;
 *     pointerlock ở đây chỉ là option TẮT mặc định theo reassignment,
 *     root chỉ bật khi đã cân nhắc lại lệch spec), touch joystick/pad
 *     qua callbacks, flyTo 900ms easeInOutCubic, reduced-motion = tức thì,
 *     huỷ animation khi có input người dùng (§4.4), spawn/aim (§4.2/§4.3).
 *
 * File này KHÔNG import React và KHÔNG tự tạo renderer/scene — root nối
 * vào như sau (đây là toàn bộ API surface root cần chạm):
 *
 *   const controls = createClinicControls({
 *     container,            // HTMLElement chứa <canvas> (wrapper đã focusable)
 *     canvas,               // renderer.domElement
 *     camera,               // THREE.PerspectiveCamera của root
 *     callbacks: {
 *       onModeRequest(mode) { ...Root setMode state... },   // phím 1/2, Esc, Home/0
 *       onRequestRender()   { renderer.render(scene, camera) }, // gọi mỗi khi cần vẽ lại
 *       onAnnounce?(msg)    { ...live region (UX §3.3)... },
 *     },
 *     collideWalk?(pos, dx, dz) { ...trả {x,z} sau va chạm AABB (UX §2.2.3);
 *                                 không truyền thì chỉ clamp biên sàn+margin... },
 *     pointerLockOnDrag?: false,    // mặc định false — xem ghi chú ở dưới
 *   });
 *   controls.attach();             // trong useEffect, cleanup = detach()
 *
 * Nối với React state của root (Clinic3DClient/Clinic2DClient shell):
 *   - mode: React state LIFT ở shell (UX §6.1). Root effect:
 *       useEffect(() => { controls.setMode(mode, { spawn, aimYawDeg }) }, [mode])
 *     setMode("walk", ...) PHẢI kèm spawn {x,z} tính từ selectedId/origin
 *     (capcuu -> ER_ENTRANCE_POINT, còn lại ENTRANCE_POINT, UX §4.2) và
 *     aimYawDeg hướng tới điểm route thứ hai (buildRoute) nếu có.
 *     setMode("overview") tự khôi phục orbit pose đã lưu trước khi walk;
 *     muốn HOME thật thì gọi flyHome() riêng (Home/0), đừng dùng setMode.
 *   - selectedId: React state ở shell. Root effect:
 *       useEffect(() => {
 *         if (!selectedId) return;
 *         const c = roomCenter(selectedId);           // metres, world (gốc sàn)
 *         if (mode === "overview") controls.flyToRoom(c);       // UX §4.1
 *         else if (journeyWalkActive) controls.aimWalk(yawToNextLeg); // §4.3, tức thì
 *         // walk thường: KHÔNG gọi gì — camera giữ nguyên (§4.3)
 *       }, [selectedId, mode])
 *     Deep-link cold start (?room= lúc mount): root gọi
 *     controls.flyToRoom(center, { instant: true }) một lần — không animate.
 *   - Touch joystick/pad (DOM ở shell, UX §1.5.2): root gắn pointer handlers
 *     trên nút thật/joystick rồi gọi:
 *       controls.setTouchMove({ forward: -1..1, strafe: -1..1 })  // joystick analog,
 *                                                                 // nút Tiến/Lùi = ±1
 *       controls.setTouchTurn(-1 | 0 | 1)                          // pad Xoay trái/phải giữ
 *     Nhả tay/phải chuột: gọi lại với 0. Xoay trái/phải ở overview là
 *     CLICK-STEP ±15° (UX §2.3): root gọi controls.orbitStep(±15) khi click,
 *     không dùng setTouchTurn ở overview.
 *   - Nút DOM header/canvas stack: zoom ± -> controls.dollyBy(0.75|1.33),
 *     toàn cảnh -> flyHome(), Xoay trái/phải overview -> orbitStep(∓15),
 *     walk Về cổng -> controls.respawn(spawnLại).
 *   - Fullscreen key `f`: KHÔNG xử lý ở đây (shell đã có handler như 2D);
 *     Esc lúc fullscreen: browser tự thoát, controls KHÔNG đòi modeRequest
 *     (xem handler Escape bên dưới — khớp UX §2.2.1).
 *
 * Toạ độ: metres, gốc tại TÂM sàn. Theo S=0.05 của sceneSpec:
 * World units use the same scale as map distances.
 * Góc dùng DEG ở API ngoài, đổi sang rad tại biên vào three.
 *
 * StrictMode: attach() idempotent (attach 2 lần = no-op lần 2), detach()
 * gỡ MỌI listener + huỷ RAF + controls.dispose() + thu pointer-lock nếu
 * chính nó xin. Toàn bộ khởi tạo nằm trong attach, không ở module scope.
 */
import {arrival, arrivalYaw, atCheckpoint, boom, walkRadius} from './walkSpace';
import type { FurnitureObject } from './furnitureSpec';
import { hiddenByWall } from './lineOfSight';
import {aisles,seats,bedOffsets,wards,byCode,inside,stopX,wingPath,wingStep,type Ward} from './wards';
import {core,elevation,stops} from './levels';
import {planWalk} from './walkPlanner';
import * as THREE from "three";
import { FLOOR_W, FLOOR_H, METRES_PER_UNIT } from "@/lib/clinic2d-data";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

// ---------------------------------------------------------------------------
// Types — API root nối vào
// ---------------------------------------------------------------------------

export type ClinicMode = "overview" | "walk";

export interface Vec2M { x: number; z: number } // metres, gốc tại tâm sàn

type LyingPose = { top: number; rotated: boolean; pillow: boolean };

export interface WalkSpawn { pos: Vec2M; yawDeg: number; pitchDeg?: number; fov?: number }

export interface ControlsCallbacks {
  /** Phím/bàn phím xin đổi mode (1/2/Esc/Home/0). Root quyết định + setState. */
  onModeRequest: (mode: ClinicMode, reason: "key1" | "key2" | "escape" | "home") => void;
  /** Cần vẽ lại 1 frame (render-on-demand, STACK.md §3). Root gọi renderer.render. */
  onRequestRender: () => void;
  /** Tuỳ chọn: mode/selection announcement cho live region (UX §3.3). */
  onAnnounce?: (msg: string) => void;
  /** Bố cục giới hạn zoom overview để shell đặt aria-disabled (không dùng disabled thật). */
  onZoomLimitChange?: (limits: { atMin: boolean; atMax: boolean }) => void;
}

export interface ClinicControlsOptions {
  colliders?: import('./sceneSpec').AABB[];
  container: HTMLElement;
  canvas: HTMLCanvasElement;
  camera: THREE.PerspectiveCamera;
  callbacks: ControlsCallbacks;
  /**
   * Va chạm walk (UX §2.2.3): root/geometry lane cung cấp AABB đã nở theo
   * bán kính người chơi 0,35 m; hàm này áp dụng axis-separated movement và
   * trả vị trí sau trượt tường. Không truyền -> chỉ clamp biên sàn + 6 m.
   */
  collideWalk?: (pos: Vec2M, dx: number, dz: number) => Vec2M;
  /**
   * Pointer-lock TRÊN MỌI drag-look: mặc định null/false (drag-look thuần,
   * đúng UX §2.2.2). Chỉ bật khi root chủ động lệch spec (vd bản desktop
   * thử nghiệm). Khi bật: mousemove dùng movementX/Y, Esc do browser xử lý
   * (thoát lock) — lúc đó KHÔNG phát onModeRequest("overview").
   */
  pointerLockOnDrag?: boolean;
  /** Dialect mặc định: tôn trọng prefers-reduced-motion. Đọc lúc attach +
   *  lắng nghe change trong suốt vòng đời controller (UX §3.7). */
  reducedMotion?: boolean;
  /**
   * false = không tự chạy RAF nội bộ; root tự lái qua step() mỗi frame
   * (R3F useFrame). Mặc định true (imperative ClinicScene tự lái).
   */
  internalLoop?: boolean;
}

export interface ClinicControls {
  attach(): void;
  detach(): void;
  setMode(mode: ClinicMode, opts?: { spawn?: WalkSpawn }): void;
  flyToRoom(center: Vec2M & { span?: number }, opts?: { distanceM?: number; instant?: boolean }): void;
  flyHome(opts?: { instant?: boolean; exterior?:boolean }): void;
  aimWalk(yawDeg: number): void;
  respawn(spawn: WalkSpawn): void;
  orbitStep(deltaDeg: number): void;
  dollyBy(factor: number): void;
  setTouchMove(v: { forward: number; strafe: number }): void;
  setSpeed(multiplier: 1 | 3 | 5): void;
  setTouchTurn(v: -1 | 0 | 1): void;
  /** Để root tự lái RAF: gọi mỗi frame, tự trả true nếu cần render tiếp. */
  step(dtMs: number): boolean;
  getMode(): ClinicMode;
  getWalkPose(): { pos: Vec2M; yawDeg: number; pitchDeg: number; lying?: LyingPose };
  dispose(): void;
}

// ---------------------------------------------------------------------------
// Hằng số (UX.md §2/§4 + STACK.md §3) — root không cần sửa, chỉ đọc
// ---------------------------------------------------------------------------

export const EYE_HEIGHT_M = 1.6;
export const WALK_SPEED_MPS = 1.4;
export const WALK_SPRINT_MULT = 5;
const MAX_COLLISION_STEP_M = 0.08;
export const TURN_RATE_DEG_S = 90; // Q/E + pad xoay giữ
export const WALK_PITCH_CLAMP_DEG = 35;
export const DRAG_YAW_DEG_PER_PX = 0.15; // UX §2.2.1
export const DRAG_PITCH_DEG_PER_PX = 0.12;
export const OVERVIEW_POLAR_MIN_DEG = 15; // đo từ phương ngang mặt sàn (UX §2.1)
export const OVERVIEW_POLAR_MAX_DEG = 80;
export const OVERVIEW_DIST_MIN_M = 2.2;
export const OVERVIEW_DIST_MAX_M = 240;
// Initial orbit angle used by both the home pose and the floor fit.
export const OVERVIEW_HOME_POLAR_DEG = 33;
export const FLY_DISTANCE_M = 7.5;
export const FLY_DURATION_MS = 900;
export const ORBIT_STEP_DEG = 15; // nút Xoay trái/phải overview (§2.3)
const PAN_STEP_FRACTION = 0.15; // 15% distance (bàn phím overview §2.1.2)
const ZOOM_IN = 0.75;
const ZOOM_OUT = 1.33;
const FLOOR_HALF_X_M = FLOOR_W * METRES_PER_UNIT / 2;
const FLOOR_HALF_Z_M = FLOOR_H * METRES_PER_UNIT / 2;
const WORLD_MARGIN_M = 3;
// Orbit target clamp: the look-at point never leaves the building footprint
// (floor half extents minus a small inset), so keyboard pan / fly cannot drift
// the camera to a spot staring at empty ground outside the diorama.
const TARGET_HALF_X_M = FLOOR_HALF_X_M - 2;
const TARGET_HALF_Z_M = FLOOR_HALF_Z_M - 2;
const DOUBLE_TAP_MAX_MS = 300; // tapped pair <300ms (khớp 2D lastTapRef)
const DOUBLE_TAP_MAX_DIST_PX = 40; // tapped pair <40px (khớp 2D)
const TAP_MAX_MOVE_PX = 6; // 1 tap sạch: di chuyển <6px (ngưỡng pick delta<6); >=6 = drag-look/rotate
const DOUBLE_TAP_ZOOM_FACTOR = 0.6; // khớp 2D zoomAt(...,0.6) cho double-click/double-tap
const SYNTH_DBLCLICK_GUARD_MS = 600; // khớp 2D lastTouchZoomRef: chặn dblclick giả lập sau touch double-tap
const DT_CLAMP_MS = 50;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const deg = (d: number) => (d * Math.PI) / 180;
const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

interface OrbitPose { target: Vec2M; azimuthDeg: number; polarDeg: number; distance: number }
interface FlyAnim {
  token: number;
  startedAt: number;
  durationMs: number;
  from: OrbitPose;
  to: OrbitPose;
}

// ---------------------------------------------------------------------------
// createClinicControls
// ---------------------------------------------------------------------------

export function createClinicControls(opts: ClinicControlsOptions): ClinicControls {
  const { container, canvas, camera, callbacks } = opts;
  const initialFov = camera.fov;
  const collideWalk = opts.collideWalk;
  const internalLoop = opts.internalLoop ?? true;

  let orbit: OrbitControls | null = null;
  let attached = false;
  let mode: ClinicMode = "overview";
  let rafId = 0;
  let rafRunning = false;
  let lastFrameAt = 0;
  let fly: FlyAnim | null = null;
  let flyToken = 0;
  let savedOrbit: OrbitPose | null = null;
  let reducedMotion = opts.reducedMotion ?? false;
  let weRequestedPointerLock = false;
  let lastAtMin: boolean | null = null;
  let lastAtMax: boolean | null = null;
  // True while the damped pointer-orbit tail still has motion to settle.
  // Under render-on-demand this keeps the frame loop alive until OrbitControls
  // update() reports the pose converged, then the loop parks again.
  let dampingActive = false;

  function notifyZoomLimit(distance: number) {
    if (!opts.callbacks.onZoomLimitChange) return;
    const atMin = distance <= OVERVIEW_DIST_MIN_M + 0.01;
    const atMax = distance >= OVERVIEW_DIST_MAX_M - 0.01;
    if (atMin !== lastAtMin || atMax !== lastAtMax) {
      lastAtMin = atMin;
      lastAtMax = atMax;
      opts.callbacks.onZoomLimitChange({ atMin, atMax });
    }
  }

  // Walk pose (mutable ref nội bộ — UX §2.2: React state chỉ giữ mode).
  const walk = { pos: { x: 0, z: 0 } as Vec2M, yawDeg: 0, pitchDeg: 0 };
  // Input hợp nhất: phím + touch joystick/pad cùng ghi vào đây, đọc mỗi frame.
  let gear: 1 | 3 | 5 = 1;
  let pace = 0, stride = 0, bob = 0;
  let spawnFov = initialFov, walkFov = initialFov;
  const boxes = opts.colliders ?? [];
  const wheeled = () => container.dataset.wheelchair === 'true';
  let standing: typeof walk | null = null;
  let lying: LyingPose | undefined;
  let path: Vec2M[] = [], stalled = 0, attempts = 0, destination = '';
  let floor=1, near=-1, waypoint=-1;
  let ward:Ward|undefined, framedRoom:Ward|undefined, zone='',at='',entering=false;
  const unlocked=()=>container.dataset.unlocked||'';
  function locate(force=false){
    const now=floor>1?inside(floor,walk.pos.x,walk.pos.z):'';
    const crossing=byCode(unlocked());
    const beam=crossing&&crossing.floor===floor&&Math.abs(walk.pos.x-core.x-crossing.aisle-2*crossing.side)<.55&&Math.abs(walk.pos.z-core.z-crossing.z)<1.14;
    const facing=container.dataset.bench&&at?byCode(at)?.side:beam?crossing.side:Math.sign(Math.sin(deg(walk.yawDeg)));
    const door=floor>1&&!now?wards.find(w=>w.floor===floor && w.side===facing && Math.abs(walk.pos.z-core.z-w.z)<1.15 && Math.abs(walk.pos.x-core.x-w.aisle)<=2)?.code??'':'';
    const place=door||now?-1:stops.findIndex((p,i)=> (floor===1||i===0) && Math.abs(p.x-walk.pos.x)<1.6 && walk.pos.z>p.z-1.35 && walk.pos.z<p.z+(i===0?.85:.15));
    if(force || place!==near || now!==zone||at!==door){
      at=door;
      zone=now;
      near=place;
      container.dispatchEvent(new CustomEvent('clinic-location',{detail:{floor,near,zone,at}}));
    }
  }
  function changeFloor(e:Event){
    const {level,stairs}=(e as CustomEvent).detail;
    if(mode!=='walk'||standing||near!==0||![1,2,3].includes(level)||
       (stairs&&(wheeled()||Math.abs(floor-level)!==1))) return;
    clearTransientInput();
    floor=level;
    forgetCheckpoint();
    // Face the centre of the new floor’s main aisle, clear of the first bench.
    walk.pos={x:core.x+(floor>1?aisles[0]:0),z:stops[0].z};
    walk.yawDeg=floor===1?0:180; walk.pitchDeg=-5;
    locate(true);refreshView();
  }
  function approach(e:Event){
    const i=(e as CustomEvent<number>).detail;
    if(mode!=='walk'||standing||container.dataset.paused==='true'||!stops[i]||(floor>1&&i!==0))return;
    container.dispatchEvent(new Event('clinic-stop-tour'));
    clearTransientInput();
    waypoint=i;attempts=0;route();
  }
  function visitWing(e:Event){
    const target=byCode((e as CustomEvent<string>).detail);
    if(mode!=='walk'||standing||!target||target.floor!==floor||container.dataset.paused==='true')return;
    clearTransientInput();
    entering=target.code===unlocked()&&zone!==target.code;ward=target;waypoint=0;attempts=0;route();
  }
  function status(detail: string) {
    container.dispatchEvent(new CustomEvent('clinic-status', {detail}));
  }
  function halt(result='idle') {
    ward=undefined;waypoint=-1;
    path = [];
    delete camera.userData.guide;
    pace = 0;
    status(result);
    requestRender();
  }
  // A checkpoint is local to this walk, not a clinical check-in. Selection,
  // camera previews and third-person camera movement never grant one.
  let savedRoom = '', onPad = false;
  function checkpoint(room:string, here:boolean) {
    if(savedRoom===room && here===onPad) return;
    savedRoom=room;
    onPad=here;
    container.dispatchEvent(new CustomEvent('clinic-checkpoint',{detail:{room,here}}));
    if (!here && room && !path.length) status('idle');
  }
  function forgetCheckpoint(){ checkpoint('',false); }
  function returnToCheckpoint(){
    if(!savedRoom || savedRoom!==container.dataset.room || standing || path.length ||
      mode!=='walk' || container.dataset.paused==='true') return;
    const goal=arrival(savedRoom);
    if(!goal || !planWalk(goal,goal,boxes,walkRadius(wheeled())).length) return halt('blocked');
    clearTransientInput();
    walk.pos={x:goal.x,z:goal.z};
    walk.pitchDeg=-6;
    destination=savedRoom;
    finishRoute();
  }
  function route() {
    destination = container.dataset.room ?? '';
    const goal = stops[waypoint] ?? arrival(destination);
    stalled = 0;
    const steps = goal && (floor>1 ? wingPath(walk.pos,ward,unlocked(),!!ward&&entering) : planWalk(walk.pos, goal, boxes, walkRadius(wheeled())));
    if (!steps?.length) return halt('blocked');
    walk.pitchDeg = -6;
    path = steps.slice(1);
    if(onPad) checkpoint(savedRoom,false);
    if (!path.length) return finishRoute();
    camera.userData.guide = path;
    status('walking');
    ensureLoop();
    requestRender();
  }
  function finishRoute() {
    if(waypoint>=0){
      framedRoom=ward;
      walk.yawDeg=ward?ward.side*90:0;
      walk.pitchDeg=ward?(entering?-7:3):waypoint===0?0:-29;
      const landed=waypoint===0&&!ward;
      applyWalkPose();halt();
      if(landed&&near===0)container.dispatchEvent(new Event('clinic-landed'));
      return;
    }
    if (destination!==container.dataset.room || !atCheckpoint(destination,walk.pos)) return halt('blocked');
    checkpoint(destination,true);
    const yaw = arrivalYaw(destination);
    if (yaw !== null) walk.yawDeg = yaw;
    applyWalkPose();
    halt('arrived');
  }
  function autostart() {
    if(!path.length) guide();
  }
  function guide() {
    if (path.length) return halt();
    if (mode !== 'walk' || standing || container.dataset.paused === 'true') return;
    if(floor>1) return;
    attempts = 0;
    route();
  }
  function refreshView() {
    if (mode !== 'walk') return;
    walkFov = Number(container.dataset.fov) || spawnFov;
    camera.fov = walkFov;
    camera.updateProjectionMatrix();
    applyWalkPose();
    requestRender();
  }
  function rise() {
    if (!standing) return;
    Object.assign(walk, standing);
    lying = undefined;
    standing = null;
    status('standing');
    if(savedRoom && savedRoom===container.dataset.room && atCheckpoint(savedRoom,walk.pos)) checkpoint(savedRoom,true);
  }
  function seat(event: Event) {
    if (mode !== 'walk') return;
    if (standing) {
      clearTransientInput();
      rise();
    } else {
      const item = (event as CustomEvent<FurnitureObject | null>).detail;
      if (!item || floor!==1 || wheeled() || container.dataset.paused === 'true') return;
      if (!item.doorSeat && !['outdoor','p004','p005','p203','p204','p303','p404','p405','p604'].includes(item.roomId) &&
          container.dataset.granted !== item.roomId.toUpperCase() &&
          !container.dataset.cardRooms?.split(',').includes(item.roomId.toUpperCase())) return;
      const recline = item.kind === 'bed' || item.kind === 'exam_table';
      if (!recline && !['seat_bank', 'waiting_chair', 'bench_stone'].includes(item.kind)) return;
      const pos = { x: item.cx + (item.kind === 'seat_bank' ? .295 : 0), z: item.cz };
      const delta = new THREE.Vector3(pos.x - walk.pos.x, 0, pos.z - walk.pos.z);
      const distance = delta.length();
      if (!(distance <= (item.doorSeat ? 2.4 : item.garden && near===item.garden ? 3.3 : 2.2))) return;
      const origin = new THREE.Vector3(walk.pos.x, 1, walk.pos.z);
      if (distance && hiddenByWall(new THREE.Ray(origin, delta.normalize()), distance)) return;
      clearTransientInput();
      if(onPad) checkpoint(savedRoom,false);
      standing = { ...walk, pos: { ...walk.pos } };
      walk.pos = pos;
      walk.pitchDeg = 0;
      if (recline) {
        lying = { top: item.h, rotated: item.rotDeg === 90, pillow: item.kind === 'bed' };
        walk.yawDeg = lying.rotated ? 180 : 90;
        walk.pitchDeg = 25;
      } else walk.yawDeg = item.kind==='waiting_chair'
        ? (item.rotDeg===0 ? 180 : item.doorSeat && item.cx<0 ? 90 : 270)
        : item.rotDeg;
      status('seated');
    }
    refreshView();
  }

  // Animate from actual displacement, not key presses: no footsteps against a wall.
  function gait(distance: number, dt: number) {
    const velocity = distance / dt;
    const effort = Math.min(1, velocity / (WALK_SPEED_MPS * WALK_SPRINT_MULT));
    stride += Math.min(distance * 8, dt * 19);
    const steady = wheeled() || reducedMotion || container.dataset.steady === "true";
    bob = !steady && distance > 0 ? Math.sin(stride) * (0.008 + effort * 0.012) * Math.min(1, velocity) : 0;
    const target = walkFov + (steady ? 0 : Math.max(0, effort - 0.2) * 5);
    if (camera.fov !== target) {
      camera.fov = steady || Math.abs(target - camera.fov) < 0.04 ? target
        : target + (camera.fov - target) * Math.exp(-14 * dt);
      camera.updateProjectionMatrix();
    }
  }
  const keys = new Set<string>();
  const touch = { forward: 0, strafe: 0, turn: 0 as -1 | 0 | 1 };
  // PERF (vòng improve): scratch dùng lại mỗi frame — loại allocation trong
  // stepWalk/stepFly/applyWalkPose. Sống cùng factory nên không đụng instance khác.
  const _collidePos: Vec2M = { x: 0, z: 0 };
  const _walkDir = new THREE.Vector3();
  const _walkLook = new THREE.Vector3();
  // Scratch for currentOrbitPose: avoids cloning the camera position each call
  // (called every frame during fly/damping under frameloop=demand).
  const _poseOff = new THREE.Vector3();
  const _flyPose: OrbitPose = { target: { x: 0, z: 0 }, azimuthDeg: 0, polarDeg: 0, distance: 0 };
  const hurt = (k: string) => keys.has(k);
  // Drag-look / overview-drag theo dõi trên canvas.
  let lastMouse: {x: number; y: number} | null = null;
  function resetMouse() { lastMouse = null; }
  const drag = { active: false, pointerId: -1, lastX: 0, lastY: 0, movedPx: 0 };
  // Double-tap zoom overview (touch): pinch 2 ngón do OrbitControls (TOUCH.DOLLY_PAN,
  // attach) đảm nhận — ở đây CHỈ nhận diện cặp tap đơn sạch để gọi dollyBy sẵn có.
  // touchPointers đếm ngón touch đang xuống: >=2 thì huỷ ứng viên + lastTap (pinch không tính double-tap).
  const touchPointers = new Set<number>();
  let tapCandidate: { pointerId: number; x: number; y: number } | null = null;
  let lastTap: { t: number; x: number; y: number } | null = null;
  let lastTouchZoomAt = 0;

  const isTypingTarget = (t: EventTarget | null) => {
    if (!(t instanceof HTMLElement)) return false;
    return (
      t.tagName === "INPUT" || t.tagName === "TEXTAREA" ||
      t.tagName === "SELECT" || !!t.closest('dialog') || t.isContentEditable
    );
  };
  const wrapperFocused = () =>
    document.activeElement === container || container.contains(document.activeElement);

  const requestRender = () => callbacks.onRequestRender();

  const cancelFly = () => { fly = null; flyToken++; };

  /** Áp orbit pose -> camera (azimuth 0 = camera ở +z phía nam nhìn -z). */
  function applyOrbitPose(p: OrbitPose) {
    // Flush any leftover damped pointer tail FIRST: update() with damping off
    // zeroes OrbitControls' _sphericalDelta/_panOffset, and whatever it does to
    // the camera is overwritten by the explicit pose written just below.
    if (orbit) {
      const wasDamping = orbit.enableDamping;
      orbit.enableDamping = false;
      orbit.update();
      orbit.enableDamping = wasDamping;
    }
    // Store polar angles from +Y, as OrbitControls and homeFitDistance do.
    const pol = deg(p.polarDeg);
    const az = deg(p.azimuthDeg);
    const horiz = Math.sin(pol) * p.distance;
    // Clamp the look-at point to the building footprint so neither pan nor a
    // fly target can park the camera staring outside the diorama.
    const tx = clamp(p.target.x, -TARGET_HALF_X_M, TARGET_HALF_X_M);
    const tz = clamp(p.target.z, -TARGET_HALF_Z_M, TARGET_HALF_Z_M);
    p.target.x = tx;
    p.target.z = tz;
    camera.position.set(
      tx + horiz * Math.sin(az),
      Math.cos(pol) * p.distance,
      tz + horiz * Math.cos(az),
    );
    camera.lookAt(tx, 0, tz);
    notifyZoomLimit(p.distance);
    if (orbit) {
      // Sync OrbitControls to the pose just written (camera + target). The
      // damping tail starts clean and no eased motion is pending.
      orbit.target.set(tx, 0, tz);
      orbit.update();
      dampingActive = false;
    }
  }

  function currentOrbitPose(): OrbitPose {
    if (!orbit) {
      return { target: { x: 0, z: 0 }, azimuthDeg: 0, polarDeg: OVERVIEW_HOME_POLAR_DEG, distance: 70 };
    }
    // OrbitControls không lộ polar/azimuth trực tiếp -> suy từ offset.
    const off = _poseOff.copy(camera.position).sub(orbit.target);
    const distance = off.length();
    const polarDeg = distance > 0
      ? (Math.acos(clamp(off.y / distance, -1, 1)) * 180) / Math.PI
      : OVERVIEW_HOME_POLAR_DEG;
    return {
      target: { x: orbit.target.x, z: orbit.target.z },
      azimuthDeg: (Math.atan2(off.x, off.z) * 180) / Math.PI,
      polarDeg,
      distance: clamp(distance, OVERVIEW_DIST_MIN_M, OVERVIEW_DIST_MAX_M),
    };
  }

  // Perspective-accurate home framing: project the floor footprint corners
  // (ground + wall top) through the same camera model as applyOrbitPose and
  // find the smallest orbit distance that keeps every corner inside the safe
  // frame. The old width/depth formula ignored near-edge foreshortening, so on
  // narrow (mobile) canvases the east/west wings fell outside the viewport.
  function homeFitDistance(aspect: number): number {
    const a = Math.max(0.32, aspect);
    const vHalf = Math.tan((camera.fov * Math.PI) / 360);
    const e = ((90 - OVERVIEW_HOME_POLAR_DEG) * Math.PI) / 180; // elevation above floor
    const sinE = Math.sin(e);
    const cosE = Math.cos(e);
    // Leave a margin between the floor and the overview controls.
    const mx = 0.9; // max |x_ndc|
    const my = 0.86; // max |y_ndc|
    const halfX = FLOOR_HALF_X_M + 1.5;
    const halfZ = FLOOR_HALF_Z_M + 1.5;
    const cornerXZ: Array<[number, number]> = [
      [-halfX, -halfZ], [halfX, -halfZ], [-halfX, halfZ], [halfX, halfZ],
    ];
    const cornerY = [0, 3.2]; // floor + wall height
    const fits = (d: number): boolean => {
      for (const [x, z] of cornerXZ) {
        for (const y of cornerY) {
          // Camera model (applyOrbitPose, az=0): cam = (0, sinE*d, cosE*d);
          // forward = -(sinE, cosE), up = (cosE, -sinE) in the y/z plane.
          const depth = d - y * sinE - z * cosE;
          if (depth <= 0.5) return false;
          const xNdc = x / (depth * vHalf * a);
          const yNdc = (y * cosE - z * sinE) / (depth * vHalf);
          if (Math.abs(xNdc) > mx || Math.abs(yNdc) > my) return false;
        }
      }
      return true;
    };
    let lo = OVERVIEW_DIST_MIN_M;
    let hi = OVERVIEW_DIST_MAX_M;
    if (!fits(hi)) return hi;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (fits(mid)) hi = mid;
      else lo = mid;
    }
    return hi;
  }

  function homePose(): OrbitPose {
    const aspect = container.clientWidth > 0 && container.clientHeight > 0
      ? container.clientWidth / container.clientHeight
      : 16 / 9;
    return {
      target: { x: 0, z: 0 },
      azimuthDeg: 0,
      polarDeg: OVERVIEW_HOME_POLAR_DEG,
      distance: clamp(homeFitDistance(aspect), OVERVIEW_DIST_MIN_M, OVERVIEW_DIST_MAX_M),
    };
  }

  /** Áp walk pose -> camera first-person. yaw 0 = hướng -z (bắc). */
  function applyWalkPose() {
    locate();
    // Fit the full width of the entrance or bench pair on portrait screens.
    const framed=near>=0 && !standing && !path.length && Math.hypot(walk.pos.x-stops[near].x,walk.pos.z-stops[near].z)<.12;
    if(framedRoom && (floor!==framedRoom.floor || path.length || Math.hypot(walk.pos.x-core.x-stopX(framedRoom,!!zone),walk.pos.z-core.z-framedRoom.z)>.1))framedRoom=undefined;
    const zoom=framed||framedRoom?Math.min(1,Math.tan(deg(walkFov/2))*Math.min(1.35,camera.aspect)*(framedRoom && !zone ? 1.01 : framedRoom ? 1.28 : .91)):1;
    if(camera.zoom!==zoom){camera.zoom=zoom;camera.updateProjectionMatrix();}
    camera.userData.walker = walk.pos;
    camera.position.set(walk.pos.x, standing || wheeled() ? 1.15 : EYE_HEIGHT_M + bob, walk.pos.z);
    camera.position.y+=elevation(floor);
    const sitting=byCode(container.dataset.benchRoom||'');
    if(sitting && sitting.floor===floor && !zone){
      const x=core.x+sitting.aisle+sitting.side*1.65,z=core.z+sitting.z+seats[Number(container.dataset.bench)-1];
      camera.userData.walker={x,z};camera.position.set(x,elevation(floor)+1.15,z);
      camera.lookAt(x-sitting.side*2,elevation(floor)+1.38,z-1.1);return;
    }
    const bed=container.dataset.bed?byCode(zone):null;
    if(bed){
      const offset=bedOffsets(bed.kind)[Number(container.dataset.bed)-1];
      if(offset!==undefined){
        const x=core.x+bed.aisle+bed.side*7.14,z=core.z+bed.z+offset*bed.depth/5;
        camera.userData.walker={x,z};
        camera.position.set(x,elevation(floor)+1.1,z-.7*bed.depth/5);
        camera.lookAt(x,elevation(floor)+1.58,z+.9);return;
      }
    }
    const yaw = deg(-walk.yawDeg);
    const rearX = Math.sin(yaw), rearZ = Math.cos(yaw);
    if (lying) {
      const { x, z } = walk.pos;
      const dx = lying.rotated ? 0 : 1, dz = lying.rotated ? 1 : 0;
      // Stay over the support footprint even beside walls, looking up the bed.
      if (container.dataset.third === 'true') {
        camera.position.set(x + dx * .72, lying.top + 2.18, z + dz * .72);
        camera.lookAt(x, lying.top + .15, z);
        return;
      }
      camera.position.set(x - dx * .68, lying.top + .38, z - dz * .68);
    }
    const length = floor===1 && container.dataset.third === 'true' ? boom(walk.pos,rearX,rearZ,boxes,!!standing) : 0;
    camera.position.x += rearX * length;
    camera.position.z += rearZ * length;
    camera.position.y += length * .24;
    const pitch = deg(clamp(walk.pitchDeg - (length ? 12 : 0), -82, 82));
    const dir = _walkDir.set(
      -Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      -Math.cos(yaw) * Math.cos(pitch),
    );
    camera.lookAt(_walkLook.copy(camera.position).add(dir));
  }

  function startFly(to: OrbitPose, instant: boolean) {
    // Chỉ fly ở overview; walk thì việc đổi selectedId do root xử lý (§4.3).
    if (mode !== "overview") return;
    syncMotion();
    if (instant || reducedMotion) {
      cancelFly();
      applyOrbitPose(to);
      requestRender();
      return;
    }
    fly = { token: ++flyToken, startedAt: performance.now(), durationMs: FLY_DURATION_MS, from: currentOrbitPose(), to };
    ensureLoop(); // resume khi đang park idle (fly là nguồn active duy nhất ở overview)
    requestRender();
  }

  // --- Movement một frame (walk) -------------------------------------------
  function stepWalk(dtMs: number) {
    const dt = Math.min(dtMs, DT_CLAMP_MS) / 1000;
    if (dt <= 0) return;

    let forward = (hurt("KeyW") || hurt("ArrowUp") ? 1 : 0) - (hurt("KeyS") || hurt("ArrowDown") ? 1 : 0);
    let strafe = (hurt("KeyD") || hurt("ArrowRight") ? 1 : 0) - (hurt("KeyA") || hurt("ArrowLeft") ? 1 : 0);
    let turn = (hurt("KeyE") ? 1 : 0) - (hurt("KeyQ") ? 1 : 0);
    // Touch jog/pad cộng dồn (đã clamp ở setTouchMove).
    forward = clamp(forward + touch.forward, -1, 1);
    strafe = clamp(strafe + touch.strafe, -1, 1);
    turn = clamp(turn + touch.turn, -1, 1);

    if (standing || container.dataset.resting==='true') forward = strafe = 0;
    let remaining = Infinity;
    if (path.length && (turn || forward || strafe || destination !== container.dataset.room)) halt();
    while (path.length) {
      const dx = path[0].x - walk.pos.x, dz = path[0].z - walk.pos.z;
      remaining = Math.hypot(dx,dz);
      if (remaining > .035) {
        walk.yawDeg = Math.atan2(dx,-dz)*180/Math.PI;
        forward = 1;
        break;
      }
      path.shift();
      if (!path.length) finishRoute();
    }
    if (turn !== 0) walk.yawDeg = ((walk.yawDeg + TURN_RATE_DEG_S * turn * dt) % 360 + 360) % 360;

    const len = Math.hypot(forward, strafe);
    if (len < 1e-6) {
      pace = 0;
      if (turn || bob || camera.fov !== walkFov) {
        gait(0, dt);
        applyWalkPose();
        requestRender();
      }
      return;
    }
    const nf = forward / Math.max(1, len); // diagonal normalised (UX §2.2.1)
    const ns = strafe / Math.max(1, len);
    const sprint = hurt("ShiftLeft") || hurt("ShiftRight") ? WALK_SPRINT_MULT : gear;
    const target = WALK_SPEED_MPS * (wheeled() ? Math.min(1.5, sprint) : sprint);
    // Immediate first step and braking. Smooth acceleration independent of refresh rate.
    pace = pace ? target + (pace - target) * Math.exp(-(pace > target ? 24 : 12) * dt) : WALK_SPEED_MPS;
    const speed = Math.min(pace, remaining/dt);
    const oldX = walk.pos.x, oldZ = walk.pos.z;

    const yaw = deg(walk.yawDeg);
    // Forward trên mặt đất (yaw 0 -> -z/bắc; yaw tăng = quay phải, 90 -> +x/đông).
    // Phải khớp applyWalkPose: fwd=(sin yaw, -cos yaw), right=(cos yaw, sin yaw).
    const fwdX = Math.sin(yaw), fwdZ = -Math.cos(yaw);
    const rightX = Math.cos(yaw), rightZ = Math.sin(yaw);
    const dx = (fwdX * nf + rightX * ns) * speed * dt;
    const dz = (fwdZ * nf + rightZ * ns) * speed * dt;

    if(floor>1){
      walk.pos=wingStep(floor,walk.pos,dx,dz,unlocked());
    } else if (collideWalk) {
      const steps = Math.ceil(Math.hypot(dx, dz) / MAX_COLLISION_STEP_M);
      for (let i = 0; i < steps; i++) {
        _collidePos.x = walk.pos.x;
        _collidePos.z = walk.pos.z;
        walk.pos = collideWalk(_collidePos, dx / steps, dz / steps);
      }
    } else {
      walk.pos.x = clamp(walk.pos.x + dx, -FLOOR_HALF_X_M - WORLD_MARGIN_M, FLOOR_HALF_X_M + WORLD_MARGIN_M);
      walk.pos.z = clamp(walk.pos.z + dz, -FLOOR_HALF_Z_M - WORLD_MARGIN_M, FLOOR_HALF_Z_M + WORLD_MARGIN_M);
    }
    const displacement = Math.hypot(walk.pos.x - oldX, walk.pos.z - oldZ);
    if (path.length) {
      stalled = displacement < speed*dt*.1 ? stalled+dt : 0;
      if (stalled > .75) {
        if (attempts++ < 1) route();
        else halt('blocked');
      }
    }
    if (floor===1 && displacement>0 && !path.length && !standing) {
      const id=container.dataset.room ?? '';
      if(atCheckpoint(id,walk.pos)) checkpoint(id,true);
      else if(onPad) checkpoint(savedRoom,false);
    }
    gait(displacement, dt);
    applyWalkPose();
    requestRender();
  }

  // --- Fly animation một frame (overview) -----------------------------------
  function stepFly(now: number) {
    if (!fly) return;
    const t = clamp((now - fly.startedAt) / fly.durationMs, 0, 1);
    const e = easeInOutCubic(t);
    const { from, to } = fly;
    _flyPose.target.x = from.target.x + (to.target.x - from.target.x) * e;
    _flyPose.target.z = from.target.z + (to.target.z - from.target.z) * e;
    _flyPose.azimuthDeg = from.azimuthDeg + (to.azimuthDeg - from.azimuthDeg) * e;
    _flyPose.polarDeg = from.polarDeg + (to.polarDeg - from.polarDeg) * e;
    _flyPose.distance = from.distance + (to.distance - from.distance) * e;
    applyOrbitPose(_flyPose);
    requestRender();
    if (t >= 1) fly = null;
  }

  function roomMoved() {
    forgetCheckpoint();
    if (path.length) halt();
  }
  function clearTransientInput() {
    if (path.length) halt();
    resetMouse();
    keys.clear();
    pace = stride = bob = 0;
    if (mode === "walk") {
      camera.fov = walkFov;
      camera.updateProjectionMatrix();
      applyWalkPose();
      requestRender();
    }
    touch.forward = 0; touch.strafe = 0; touch.turn = 0;
    drag.active = false;
    touchPointers.clear();
    tapCandidate = null;
    lastTap = null;
  }

  // --- Event handlers --------------------------------------------------------
  function onKeyDown(e: KeyboardEvent) {
    if (container.dataset.paused === "true" || isTypingTarget(e.target)) return; // typing guard dùng chung (UX §2 mở đầu)
    const code = e.code;
    const movementKeys = ["KeyW", "KeyA", "KeyS", "KeyD", "KeyQ", "KeyE", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    if (!e.repeat) {
      switch (code) {
        case "Digit1": if (wrapperFocused() || e.target === document.body) callbacks.onModeRequest("overview", "key1"); return;
        case "Digit2": if (wrapperFocused() || e.target === document.body) callbacks.onModeRequest("walk", "key2"); return;
        case "Home": case "Digit0":
          if (wrapperFocused()) { e.preventDefault(); callbacks.onModeRequest("overview", "home"); }
          return;
        case "Escape":
          if (path.length) { halt(); e.preventDefault(); return; }
          // Fullscreen đang mở: để browser tự thoát (UX §2.2.1 — Esc kế tiếp mới thoát walk).
          if (mode === "walk" && !document.fullscreenElement) callbacks.onModeRequest("overview", "escape");
          return;
      }
    }

    if (mode === "walk") {
      if (code === "ShiftLeft" || code === "ShiftRight") {
        keys.add(code);
        return;
      }
      if (movementKeys.includes(code)) {
        if (!wrapperFocused() && e.target !== document.body) return; // chỉ khi wrapper/body giữ ngữ cảnh (UX §2.1.2 tinh thần)
        if (code.startsWith("Arrow")) e.preventDefault();
        if (path.length) halt();
        keys.add(code);
        // Xoay/gõ theo phím là input rời rạc: dưới R3F frameloop="demand"
        // (internalLoop=false) ensureLoop() là no-op, nên PHẢI xin 1 frame
        // ở đây; thiếu nó thì keydown chỉ thêm vào Set mà không có frame nào
        // chạy -> WASD/QE không di chuyển (stepWalk tự requestRender() mỗi
        // frame khi còn giữ phím nên nhịp vẽ tiếp tục tới khi thả tay).
        ensureLoop(); // resume ngay ở phím đầu tiên sau khi park idle ở walk
        requestRender();
      }
      return;
    }

    // Overview keyboard — chỉ khi wrapper focused (UX §2.1.2)
    if (!wrapperFocused()) return;
    if (code.startsWith("Arrow") || code === "PageUp" || code === "PageDown") {
      e.preventDefault();
      cancelFly();
    }
    const p = currentOrbitPose();
    const stepM = PAN_STEP_FRACTION * p.distance;
    const az = deg(p.azimuthDeg);
    const right = { x: Math.cos(az), z: -Math.sin(az) };
    const fwd = { x: -Math.sin(az), z: -Math.cos(az) };
    switch (code) {
      case "ArrowLeft":  e.preventDefault(); applyOrbitPose({ ...p, target: { x: p.target.x - right.x * stepM, z: p.target.z - right.z * stepM } }); break;
      case "ArrowRight": e.preventDefault(); applyOrbitPose({ ...p, target: { x: p.target.x + right.x * stepM, z: p.target.z + right.z * stepM } }); break;
      case "ArrowUp":    e.preventDefault(); applyOrbitPose({ ...p, target: { x: p.target.x + fwd.x * stepM, z: p.target.z + fwd.z * stepM } }); break;
      case "ArrowDown":  e.preventDefault(); applyOrbitPose({ ...p, target: { x: p.target.x - fwd.x * stepM, z: p.target.z - fwd.z * stepM } }); break;
      case "Equal": case "NumpadAdd": dollyBy(ZOOM_IN); break;
      case "Minus": case "NumpadSubtract": dollyBy(ZOOM_OUT); break;
      case "KeyQ": orbitStep(-ORBIT_STEP_DEG); break;
      case "KeyE": orbitStep(ORBIT_STEP_DEG); break;
      case "PageUp":   applyOrbitPose({ ...p, polarDeg: Math.max(90 - OVERVIEW_POLAR_MAX_DEG, p.polarDeg - 10) }); break;
      case "PageDown": applyOrbitPose({ ...p, polarDeg: Math.min(90 - OVERVIEW_POLAR_MIN_DEG, p.polarDeg + 10) }); break;
      default: return;
    }
    requestRender();
  }

  function onKeyUp(e: KeyboardEvent) { keys.delete(e.code); }
  function onBlur() { clearTransientInput(); }
  function onVisibility() { if (document.hidden) clearTransientInput(); }

  function onPointerDown(e: PointerEvent) {
    if (path.length) halt();
    resetMouse();
    cancelFly(); // §4.4: pointerdown trên canvas huỷ chuyến bay
    // Double-tap ứng viên (overview+touch): ngón 2 chạm xuống = pinch (OrbitControls)
    // -> huỷ ứng viên và lastTap, KHÔNG tự pinch ở đây. Ngón 1 ghi mốc tap.
    if (mode === "overview" && e.pointerType === "touch") {
      touchPointers.add(e.pointerId);
      if (touchPointers.size >= 2) { tapCandidate = null; lastTap = null; }
      else tapCandidate = { pointerId: e.pointerId, x: e.clientX, y: e.clientY };
    }
    if (mode !== "walk") return; // overview: OrbitControls tự xử lý drag/pinch
    if (drag.active) return;
    drag.active = true;
    drag.pointerId = e.pointerId;
    drag.lastX = e.clientX; drag.lastY = e.clientY; drag.movedPx = 0;
    canvas.setPointerCapture?.(e.pointerId);
    if (opts.pointerLockOnDrag) {
      try {
        const r = canvas.requestPointerLock() as unknown as Promise<void> | undefined;
        if (r && typeof r.catch === "function") r.catch(() => { /* bị từ chối -> drag-look thường */ });
        weRequestedPointerLock = true;
      } catch { /* drag-look thường */ }
    }
  }

  function onPointerMove(e: PointerEvent) {
    // Tap ứng viên trôi >=6px là drag-rotate của OrbitControls, không còn là tap.
    if (tapCandidate && e.pointerId === tapCandidate.pointerId &&
        Math.hypot(e.clientX - tapCandidate.x, e.clientY - tapCandidate.y) >= TAP_MAX_MOVE_PX) {
      tapCandidate = null;
    }
    if (mode !== "walk" || container.dataset.paused === "true") return;
    if (container.dataset.look === "locked" && e.pointerType === "mouse") {
      resetMouse();
      // Keep the drag anchor current if L is pressed again before mouseup.
      if (drag.active && drag.pointerId === e.pointerId) {
        drag.lastX = e.clientX; drag.lastY = e.clientY;
      }
      return;
    }
    if (path.length) return;
    if (!drag.active) {
      // Ignore transitions across a HUD, tab or mode. Never capture a hovering mouse.
      if ((near===0 && Math.cos(deg(walk.yawDeg))>.72) || e.pointerType !== "mouse" || e.buttons || container.dataset.look !== "follow" || document.hidden) {
        resetMouse();
        return;
      }
      const prev = lastMouse;
      lastMouse = {x: e.clientX, y: e.clientY};
      if (prev) turnView(e.clientX - prev.x, e.clientY - prev.y, 1);
      return;
    }
    if (e.pointerId !== drag.pointerId) return;
    let dx = 0, dy = 0;
    if (opts.pointerLockOnDrag && document.pointerLockElement === canvas) {
      dx = e.movementX; dy = e.movementY;
    } else {
      dx = e.clientX - drag.lastX; dy = e.clientY - drag.lastY;
      drag.lastX = e.clientX; drag.lastY = e.clientY;
    }
    drag.movedPx += Math.hypot(dx, dy);
    turnView(dx, dy, e.pointerType === "touch" ? 2 : 1);
  }

  function turnView(dx: number, dy: number, sensitivity: number) {
    if (!dx && !dy) return;
    sensitivity *= Number(container.dataset.sensitivity) || 1;
    if (container.dataset.invert === "true") dy = -dy;
    walk.yawDeg = ((walk.yawDeg + dx * DRAG_YAW_DEG_PER_PX * sensitivity) % 360 + 360) % 360;
    // Kéo lên (dy<0) -> nhìn lên: pitch cộng theo -dy.
    walk.pitchDeg = clamp(walk.pitchDeg - dy * DRAG_PITCH_DEG_PER_PX * sensitivity, -WALK_PITCH_CLAMP_DEG, WALK_PITCH_CLAMP_DEG);
    applyWalkPose();
    requestRender();
  }

  function onPointerEnd(e: PointerEvent) {
    if (e.pointerType === "touch") {
      touchPointers.delete(e.pointerId);
      if (e.type === "pointercancel") {
        tapCandidate = null; lastTap = null;
      } else if (mode === "overview" && tapCandidate?.pointerId === e.pointerId && touchPointers.size === 0) {
        const movedPx = Math.hypot(e.clientX - tapCandidate.x, e.clientY - tapCandidate.y);
        tapCandidate = null;
        if (movedPx >= TAP_MAX_MOVE_PX) {
          lastTap = null; // drag-look/rotate, không phải tap (giữ pick delta<6 phía ngoài)
        } else {
          const now = performance.now();
          const prev = lastTap;
          if (prev && now - prev.t < DOUBLE_TAP_MAX_MS && Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < DOUBLE_TAP_MAX_DIST_PX) {
            lastTap = null;
            lastTouchZoomAt = now;
            cancelFly();
            dollyBy(DOUBLE_TAP_ZOOM_FACTOR); // tự requestRender (D2) + clamp min/max trong dollyBy
          } else {
            lastTap = { t: now, x: e.clientX, y: e.clientY };
          }
        }
      } else if (tapCandidate?.pointerId === e.pointerId) {
        tapCandidate = null;
      }
    }
    if (e.pointerId !== drag.pointerId) return;
    drag.active = false;
    if (weRequestedPointerLock && document.pointerLockElement === canvas) {
      document.exitPointerLock();
      weRequestedPointerLock = false;
    }
  }

  function onWheel(e: WheelEvent) {
    // Handle wheel once, before OrbitControls applies its own zoom.
    if (mode !== "overview") return;
    e.stopImmediatePropagation();
    if (!e.deltaY || e.ctrlKey || e.metaKey) return; // browser zoom — pass through (UX §2.1.1)
    if (mode === "overview") {
      cancelFly();
      e.preventDefault(); // listener non-passive (attach với { passive:false })
      dollyBy(e.deltaY < 0 ? ZOOM_IN : ZOOM_OUT);
    }
    // walk: wheel bị bỏ qua (không zoom) — UX §2.2.2
  }

  // Chặn compat dblclick giả lập sau touch double-tap (khớp 2D lastTouchZoomRef<600ms):
  // nếu không, handler dblclick zoom-phòng ở ClinicScene (đăng ký sau attach) sẽ
  // zoom lần 2. Đăng ký ở attach TRƯỚC handler đó nên stopImmediatePropagation có hiệu lực.
  // Mouse dblclick thật (lastTouchZoomAt cũ) không bị đụng — giữ nguyên zoom-phòng.
  function onDblClickGuard(e: MouseEvent) {
    if (mode === "overview" && lastTouchZoomAt && performance.now() - lastTouchZoomAt < SYNTH_DBLCLICK_GUARD_MS) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }

  function onOrbitChange() { notifyZoomLimit(currentOrbitPose().distance); requestRender(); }

  // Refit only an untouched home view. Preserve intentional pan, zoom and rotation.
  let lastHomeDistance = 0;
  let resizeObserver: ResizeObserver | undefined;
  function onResize() {
    const w = container.clientWidth, h = container.clientHeight;
    if (w > 0 && h > 0) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      const pose = mode === "walk" ? savedOrbit : currentOrbitPose();
      const home = homePose();
      if (!fly && pose && Math.abs(pose.distance - lastHomeDistance) < 0.01 &&
          Math.hypot(pose.target.x, pose.target.z) < 0.01 && Math.abs(pose.azimuthDeg) < 0.01 &&
          Math.abs(pose.polarDeg - OVERVIEW_HOME_POLAR_DEG) < 0.01) {
        if (mode === "walk") savedOrbit = home;
        else applyOrbitPose(home);
      }
      lastHomeDistance = home.distance;
      requestRender();
    }
  }

  const rmQuery: MediaQueryList | null =
    typeof window !== "undefined" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  function syncMotion() {
    const next = !!(opts.reducedMotion || rmQuery?.matches);
    if (next === reducedMotion) return;
    reducedMotion = next;
    // Reduced motion also means no eased pointer tail: orbit snaps exactly
    // like a non-damped drag, so the loop can park immediately.
    if (orbit) {
      orbit.enableDamping = !reducedMotion;
      dampingActive = false;
    }
    if (reducedMotion && fly) {
      // QA 10.2: bật reduced-motion giữa chuyến bay thì nhảy thẳng tới đích
      // (áp pose cuối + thông báo zoom limit như frame cuối) rồi mới huỷ fly,
      // thay vì dừng camera giữa chừng.
      const dest = fly.to;
      cancelFly();
      applyOrbitPose(dest);
      requestRender();
    }
  }

  // Park được khi MỘT tick loop sẽ không làm gì: overview mà không fly
  // (mọi phím/drag/pinch overview đều áp pose tức thì trong event handler
  // + requestRender, OrbitControls cũng event-driven), hoặc walk mà không
  // phím movement nào đang giữ và touch jog/turn đều 0 (drag-look walk cũng
  // áp pose ngay trong onPointerMove). Mọi nguồn active đều có điểm resume:
  // startFly / keys.add (keydown) / setTouchMove/setTouchTurn khác 0 /
  // attach. keyup, pointer-up, đổi mode không cần resume: chúng chỉ gỡ input.
  function isParkable() {
    if (fly) return false;
    if (mode !== "walk") return !dampingActive;
    return !path.length && camera.fov === walkFov && !bob && keys.size === Number(hurt("ShiftLeft")) + Number(hurt("ShiftRight")) && touch.forward === 0 && touch.strafe === 0 && touch.turn === 0;
  }

  function ensureLoop() {
    if (!internalLoop || !attached || rafRunning) return;
    rafRunning = true;
    lastFrameAt = performance.now();
    rafId = requestAnimationFrame(loop);
  }

  function loop(now: number) {
    if (!attached) { rafRunning = false; return; }
    const dt = now - lastFrameAt;
    lastFrameAt = now;
    if (mode === "walk") stepWalk(dt);
    else {
      stepFly(now);
      if (orbit) {
        dampingActive = orbit.update();
        if (dampingActive) callbacks.onRequestRender();
      }
    }
    if (isParkable()) {
      rafRunning = false;
      rafId = 0;
      return;
    }
    rafId = requestAnimationFrame(loop);
  }

  // --- API ---------------------------------------------------------------
  function orbitStep(deltaDeg: number) {
    if (mode !== "overview") return;
    cancelFly();
    const p = currentOrbitPose();
    applyOrbitPose({ ...p, azimuthDeg: p.azimuthDeg + deltaDeg });
    requestRender();
  }

  function dollyBy(factor: number) {
    if (mode !== "overview") return;
    cancelFly(); // §4.4: nút zoom là input người dùng -> dừng chuyến bay đang chạy (đối xứng orbitStep)
    const p = currentOrbitPose();
    applyOrbitPose({ ...p, distance: clamp(p.distance * factor, OVERVIEW_DIST_MIN_M, OVERVIEW_DIST_MAX_M) });
    requestRender();
  }

  const api: ClinicControls = {
    attach() {
      if (attached) return; // StrictMode double-effect: lần 2 là no-op
      attached = true;
      // opts.reducedMotion có thể là false mặc định của shell trước khi effect
      // matchMedia của shell chạy; vẫn phải tôn trọng OS khi rmQuery.matches=true.
      reducedMotion = (opts.reducedMotion ?? false) || (rmQuery?.matches ?? false);
      rmQuery?.addEventListener?.("change", syncMotion);

      orbit = new OrbitControls(camera, canvas);
      // Smooth pointer orbit: OrbitControls damping eases the last drag/zoom
      // deltas. Render-on-demand is preserved because step()/loop() call
      // orbit.update() each frame and request a new frame only while it reports
      // motion (dampingActive), then the loop parks again at rest.
      orbit.enableDamping = !reducedMotion;
      orbit.dampingFactor = 0.12;
      orbit.enablePan = false; // pan bằng phím/bàn phím overview + target do fly quản lý (UX §2.1.2)
      orbit.minDistance = OVERVIEW_DIST_MIN_M;
      orbit.maxDistance = OVERVIEW_DIST_MAX_M;
      // polar của OrbitControls đo từ +y: elevation 15..80° -> 10..75° từ +y
      orbit.minPolarAngle = deg(90 - OVERVIEW_POLAR_MAX_DEG);
      orbit.maxPolarAngle = deg(90 - OVERVIEW_POLAR_MIN_DEG);
      orbit.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE } as never;
      orbit.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN } as never;
      orbit.addEventListener("change", onOrbitChange);
      orbit.addEventListener("start", cancelFly);

      container.style.touchAction = "none"; // canvas con thừa hưởng qua controls; đặt rõ cho walk drag-look
      window.addEventListener("keydown", onKeyDown);
      window.addEventListener("keyup", onKeyUp, true);
      window.addEventListener("blur", onBlur);
      document.addEventListener("visibilitychange", onVisibility);
      canvas.addEventListener("pointerdown", onPointerDown);
      canvas.addEventListener("pointermove", onPointerMove);
      canvas.addEventListener("pointerleave", resetMouse);
      container.addEventListener("clinic-pause", clearTransientInput);
      container.addEventListener("clinic-look", resetMouse);
      container.addEventListener("clinic-view", refreshView);
      container.addEventListener('clinic-approach',approach);
      container.addEventListener('clinic-level',changeFloor);
      container.addEventListener('clinic-ward',visitWing);
      container.addEventListener("clinic-guide", guide);
      container.addEventListener("clinic-autostart", autostart);
      window.addEventListener('ql:room-moved', roomMoved);
      container.addEventListener("clinic-seat", seat);
      container.addEventListener('clinic-reset-checkpoint',forgetCheckpoint);
      container.addEventListener('clinic-return-checkpoint',returnToCheckpoint);
      canvas.addEventListener("pointerup", onPointerEnd);
      canvas.addEventListener("pointercancel", onPointerEnd);
      canvas.addEventListener("wheel", onWheel, { capture: true, passive: false });
      canvas.addEventListener("dblclick", onDblClickGuard);
      if (typeof ResizeObserver !== "undefined") {
        resizeObserver = new ResizeObserver(onResize);
        resizeObserver.observe(container);
      } else window.addEventListener("resize", onResize);
      onResize();

      // Start the overview on the perspective-accurate home pose so the first
      // frame fits the real canvas aspect (what Home / flyHome resets to).
      if (mode === "overview") applyOrbitPose(homePose());

      ensureLoop(); // tick đầu tự park nếu idle thật (overview, không fly)
    },

    detach() {
      if (!attached) return;
      attached = false;
      rafRunning = false;
      cancelAnimationFrame(rafId);
      cancelFly();
      clearTransientInput();
      rmQuery?.removeEventListener?.("change", syncMotion);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp, true);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVisibility);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerleave", resetMouse);
      container.removeEventListener("clinic-pause", clearTransientInput);
      container.removeEventListener("clinic-look", resetMouse);
      container.removeEventListener("clinic-view", refreshView);
      container.removeEventListener('clinic-approach',approach);
      container.removeEventListener('clinic-level',changeFloor);
      container.removeEventListener('clinic-ward',visitWing);
      container.removeEventListener("clinic-guide", guide);
      container.removeEventListener("clinic-autostart", autostart);
      window.removeEventListener('ql:room-moved', roomMoved);
      container.removeEventListener("clinic-seat", seat);
      container.removeEventListener('clinic-reset-checkpoint',forgetCheckpoint);
      container.removeEventListener('clinic-return-checkpoint',returnToCheckpoint);
      canvas.removeEventListener("pointerup", onPointerEnd);
      canvas.removeEventListener("pointercancel", onPointerEnd);
      canvas.removeEventListener("wheel", onWheel, true);
      canvas.removeEventListener("dblclick", onDblClickGuard);
      resizeObserver?.disconnect();
      window.removeEventListener("resize", onResize);
      if (weRequestedPointerLock && document.pointerLockElement === canvas) document.exitPointerLock();
      weRequestedPointerLock = false;
      if (orbit) { orbit.removeEventListener("change", onOrbitChange); orbit.removeEventListener("start", cancelFly); orbit.dispose(); orbit = null; }
      container.style.touchAction = "";
    },

    setMode(next, setOpts) {
      if (next === mode && next === "overview") return;
      cancelFly();
      clearTransientInput(); // UX §2: xoá key set khi đổi mode
      rise();
      floor=1;locate(true);
      forgetCheckpoint();
      delete camera.userData.walker;
      spawnFov = setOpts?.spawn?.fov ?? initialFov;
      walkFov = next === 'walk' ? Number(container.dataset.fov) || spawnFov : initialFov;
      camera.zoom=1;
      camera.fov = walkFov;
      camera.updateProjectionMatrix();
      if (next === "walk") {
        if (mode === "overview" && orbit) savedOrbit = currentOrbitPose();
        mode = "walk";
        if (orbit) orbit.enabled = false;
        if (setOpts?.spawn) {
          walk.pos = { ...setOpts.spawn.pos };
          walk.yawDeg = ((setOpts.spawn.yawDeg % 360) + 360) % 360;
          walk.pitchDeg = setOpts.spawn.pitchDeg ?? -12;
        }
        applyWalkPose();
      } else {
        mode = "overview";
        if (orbit) orbit.enabled = true;
        applyOrbitPose(savedOrbit ?? homePose());
      }
      requestRender();
    },

    flyToRoom(center, flyOpts) {
      if (mode !== "overview") return;
      const from = currentOrbitPose();
      startFly(
        {
          target: { ...center },
          // Giữ góc hiện tại (UX §4.1); cold-start từ home thì from đã là home.
          azimuthDeg: from.azimuthDeg,
          polarDeg: from.polarDeg,
          // Keep side entrances and their signs inside portrait viewports.
          distance: flyOpts?.distanceM ?? (center.span
            ? Math.max(16, center.span * 1.42 / Math.max(0.48, camera.aspect))
            : Math.max(FLY_DISTANCE_M, 10 / Math.max(0.5, camera.aspect))),
        },
        flyOpts?.instant ?? false,
      );
    },

    flyHome(flyOpts) {
      if (mode !== "overview") return;
      const pose=homePose();
      if (flyOpts?.exterior) {
        // Fit the near edge of the facade rather than centring the roof.
        const aspect=container.clientWidth/Math.max(1,container.clientHeight);
        pose.polarDeg=68;
        pose.target.z=5;
        pose.distance=clamp(21+30/(Math.max(.32,aspect)*Math.tan(deg(camera.fov/2))*.89),55,OVERVIEW_DIST_MAX_M);
      }
      startFly(pose, flyOpts?.instant ?? false);
    },

    aimWalk(yawDeg) {
      if (mode !== "walk") return;
      walk.yawDeg = ((yawDeg % 360) + 360) % 360; // tức thì — UX §4.3 chọn instant-set
      applyWalkPose();
      requestRender();
    },

    respawn(spawn) {
      if (mode !== "walk") return;
      clearTransientInput();
      rise();
      floor=1;locate(true);
      forgetCheckpoint();
      walk.pos = { ...spawn.pos };
      walk.yawDeg = ((spawn.yawDeg % 360) + 360) % 360;
      walk.pitchDeg = spawn.pitchDeg ?? -12;
      applyWalkPose();
      requestRender();
    },

    orbitStep,
    dollyBy,

    setTouchMove(v) {
      touch.forward = clamp(v.forward, -1, 1);
      touch.strafe = clamp(v.strafe, -1, 1);
      if (touch.forward !== 0 || touch.strafe !== 0) {
        if (path.length) halt();
        ensureLoop();
      }
      requestRender();
    },
    setSpeed(multiplier) { gear = multiplier; },
    setTouchTurn(v) {
      touch.turn = v;
      if (v !== 0) {
        if (path.length) halt();
        ensureLoop();
      }
      requestRender();
    },

    step(dtMs) {
      if (!attached) return false;
      syncMotion();
      if (mode === "walk") stepWalk(dtMs);
      else {
        stepFly(performance.now());
        if (orbit) {
          dampingActive = orbit.update();
          if (dampingActive) requestRender();
        }
      }
      return true;
    },

    getMode: () => mode,
    getWalkPose: () => ({ pos: { ...walk.pos }, yawDeg: walk.yawDeg, pitchDeg: walk.pitchDeg, lying }),

    dispose() { api.detach(); },
  };

  return api;
}

/**
 * Ghi chú nối picking (ngoài phạm vi file này, để root biết điểm chạm):
 * - Drag suppress click: floor chọn ở tầng picking dùng movedPx tương đương
 *   DRAG_CLICK_SUPPRESS_PX=5 (hằng tham chiếu spec, không còn khai báo riêng) + mốc 300ms/40px của double-tap (UX §2.1.1).
 *   Controller không tự raycast/phát onSelect — root giữ onSelectRoom(id)
 *   theo contract UX §6.1/§6.2 (userData.roomId, đi lên parent tìm roomId).
 * - Double-tap touch overview (lane25): controller tự nhận diện, gọi dollyBy(0.6)
 *   tại chỗ; pick của root vẫn chạy độc lập theo listener của nó (tap sạch <6px).
 * - Mouse dblclick zoom-phòng nằm ở ClinicScene, KHÔNG ở file này (trừ guard
 *   chặn dblclick giả lập ngay sau touch double-tap, xem onDblClickGuard).
 * - Pinch overview do OrbitControls TWO-finger xử lý; pinch walk bị bỏ qua
 *   vì orbit disabled + pointer handlers trên chỉ nhận pointerId đầu tiên
 *   làm drag-look — đúng UX §1.5.2 ("accept and ignore").
 */
