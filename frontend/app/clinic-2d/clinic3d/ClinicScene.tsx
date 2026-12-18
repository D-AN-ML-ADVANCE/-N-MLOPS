"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, type RefObject } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import {
  CLINIC_ROOMS, ENTRANCE_POINT, ER_ENTRANCE_POINT, roomById,
  type ClinicRoom, type RouteResult,
} from "@/lib/clinic2d-data";
import {
  buildSceneSpec, buildColliders, resolveMove, toWorld, doorwayForRoom, rectToWorld,
  type BoxSpec, type LabelSpec,
} from "./sceneSpec";
import { createClinicControls, type ClinicControls, type ClinicMode } from "./controls";

export type ClinicSceneMode = ClinicMode;
export type ModeRequestReason = "key1" | "key2" | "escape" | "home" | "button" | "stepper";

export interface ClinicSceneHandle {
  flyToRoom(roomId: string, opts?: { instant?: boolean }): void;
  enterWalk(): void;
  respawnAtOrigin(): void;
  goHomeOverview(): void;
  orbitStep(deltaDeg: number): void;
  dollyBy(factor: number): void;
  setTouchMove(v: { forward: number; strafe: number }): void;
  setTouchTurn(v: -1 | 0 | 1): void;
  focusWrapper(): void;
}

export interface ClinicSceneProps {
  selectedId: string;
  matchIds: ReadonlySet<string>;
  filtering: boolean;
  route: RouteResult | null;
  showRoute: boolean;
  mode: ClinicMode;
  reducedMotion: boolean;
  initialRoomId: string | null;
  journeyWalkActive: boolean;
  routeFromRoomId: string | null;
  wrapperRef: RefObject<HTMLDivElement | null>;
  onSelectRoom(id: string, source: "mesh" | "keyboard"): void;
  onModeChange(mode: ClinicMode, reason?: ModeRequestReason): void;
  onZoomLimitChange(limits: { atMin: boolean; atMax: boolean }): void;
  announce(msg: string): void;
  onReady(): void;
  onError(error: unknown): void;
  /** The GPU context was lost; the scene is attempting to recover. */
  onContextLost?(): void;
  /** The GPU context came back and rendering can resume. */
  onContextRestored?(): void;
}

const CAT_HEX: Record<string, string> = {
  kham: "#dcfce7", canlam: "#dbeafe", capcuu: "#fee2e2",
  dichvu: "#fef3c7", hanhchinh: "#e2e8f0", daotao: "#ede9fe",
};
const WALL_GROUP_OVERVIEW_SCALE_Y = 0.42;

// Audit vòng54: dispose đúng MỘT lần cho mỗi resource. Trước đây disposeObject
// (traverse) và các nhánh explicit (matCache/proxyMat/unitBox, routeMat dùng chung)
// cùng dispose một object. WeakSet giữ tính idempotent mà không cần sửa từng call site.
const disposedObjects = new WeakSet<object>();
function disposeOnce(resource: { dispose: () => void }) {
  if (disposedObjects.has(resource)) return;
  disposedObjects.add(resource);
  resource.dispose();
}

function disposeObject(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh & { material?: THREE.Material | THREE.Material[]; geometry?: THREE.BufferGeometry };
    if (mesh.geometry) disposeOnce(mesh.geometry);
    const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const m of mats) {
      const withMap = m as THREE.Material & { map?: THREE.Texture | null };
      if (withMap.map) disposeOnce(withMap.map);
      disposeOnce(m);
    }
  });
}

function letterTexture(letter: string, bg: string): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128; c.height = 128;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.arc(64, 64, 58, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 8; ctx.strokeStyle = "#ffffff"; ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 64px system-ui, sans-serif";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(letter, 64, 68);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function roomLabelTexture(spec: LabelSpec): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = spec.canvasW; c.height = spec.canvasH;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = spec.bg;
  ctx.fillRect(0, 0, spec.canvasW, spec.canvasH);
  ctx.lineWidth = 8; ctx.strokeStyle = "#334155";
  ctx.strokeRect(4, 4, spec.canvasW - 8, spec.canvasH - 8);
  ctx.fillStyle = spec.fg;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.font = `900 ${Math.round(spec.canvasH * 0.30)}px system-ui, sans-serif`;
  ctx.fillText(spec.code, spec.canvasW / 2, spec.canvasH * 0.30);
  spec.lines.forEach((line, i) => {
    ctx.font = `700 ${Math.round(spec.canvasH * 0.16)}px system-ui, sans-serif`;
    ctx.fillText(line, spec.canvasW / 2, spec.canvasH * (0.62 + i * 0.20));
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

const ClinicScene = forwardRef<ClinicSceneHandle, ClinicSceneProps>(function ClinicScene(props, ref) {
  const propsRef = useRef(props);
  useEffect(() => { propsRef.current = props; });
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const apiRef = useRef<{
    controls: ClinicControls;
    render: () => void;
    spawnForSelected: () => { pos: { x: number; z: number }; yawDeg: number };
    roomCenter: (room: ClinicRoom) => { x: number; z: number };
    focusWrapper: () => void;
  } | null>(null);
  const readyRef = useRef(false);
  const didInitialFlyRef = useRef(false);
  const prevSelectedRef = useRef<string | null>(null);

  useImperativeHandle(ref, () => ({
    flyToRoom(roomId, opts) {
      const api = apiRef.current; const room = roomById(roomId);
      if (!api || !room) return;
      api.controls.flyToRoom(api.roomCenter(room), { instant: opts?.instant });
    },
    enterWalk() { propsRef.current.onModeChange("walk", "button"); },
    respawnAtOrigin() {
      const api = apiRef.current; if (!api) return;
      if (propsRef.current.mode !== "walk") propsRef.current.onModeChange("walk", "button");
      api.controls.respawn(api.spawnForSelected());
    },
    goHomeOverview() {
      const api = apiRef.current; if (!api) return;
      api.controls.setMode("overview");
      api.controls.flyHome({ instant: propsRef.current.reducedMotion });
      propsRef.current.onModeChange("overview", "home");
    },
    orbitStep(deltaDeg) { apiRef.current?.controls.orbitStep(deltaDeg); },
    dollyBy(factor) { apiRef.current?.controls.dollyBy(factor); },
    setTouchMove(v) { apiRef.current?.controls.setTouchMove(v); },
    setTouchTurn(v) { apiRef.current?.controls.setTouchTurn(v); },
    focusWrapper() { propsRef.current.wrapperRef.current?.focus({ preventScroll: true }); },
  }), []);

  // ---------------------------------------------------------- main setup
  useEffect(() => {
    const container = propsRef.current.wrapperRef.current ?? canvasHostRef.current;
    if (!container) return;
    let disposed = false;
    let renderer: THREE.WebGLRenderer | null = null;
    let controls: ClinicControls | null = null;
    let resizeObs: ResizeObserver | null = null;
    let frameCount = 0;

    const colliders = buildColliders(CLINIC_ROOMS);

    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    } catch (err) {
      propsRef.current.onError(err);
      return;
    }
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    const canvas = renderer.domElement;
    canvas.setAttribute("aria-hidden", "true");
    canvas.tabIndex = -1;
    canvas.style.display = "block";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    container.appendChild(canvas);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#dbeafe");
    scene.fog = new THREE.Fog(new THREE.Color("#dbeafe"), 85, 220);

    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 500);
    camera.position.set(0, 34, 44);

    scene.add(new THREE.HemisphereLight(0xffffff, 0xb6c4d6, 1.15));
    const sun = new THREE.DirectionalLight(0xffffff, 1.55);
    sun.position.set(28, 52, 18);
    scene.add(sun);

    const matCache = new Map<string, THREE.MeshLambertMaterial>();
    const mat = (color: string) => {
      let m = matCache.get(color);
      if (!m) { m = new THREE.MeshLambertMaterial({ color }); matCache.set(color, m); }
      return m;
    };
    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    const tmpM = new THREE.Matrix4();
    const tmpQ = new THREE.Quaternion();
    const tmpP = new THREE.Vector3();
    const tmpS = new THREE.Vector3();

    function mergedBoxes(boxes: BoxSpec[], name: string): THREE.Mesh | null {
      if (!boxes.length) return null;
      const byColor = new Map<string, BoxSpec[]>();
      for (const b of boxes) {
        const arr = byColor.get(b.color) ?? [];
        arr.push(b); byColor.set(b.color, arr);
      }
      const group = new THREE.Group();
      group.name = name;
      for (const [color, list] of byColor) {
        const geos: THREE.BufferGeometry[] = [];
        for (const b of list) {
          const g = new THREE.BoxGeometry(1, 1, 1);
          tmpP.set(b.cx, b.y0 + b.h / 2, b.cz);
          tmpS.set(Math.max(b.w, 0.001), Math.max(b.h, 0.001), Math.max(b.d, 0.001));
          tmpM.compose(tmpP, tmpQ, tmpS);
          g.applyMatrix4(tmpM);
          geos.push(g);
        }
        const merged = mergeGeometries(geos, false);
        geos.forEach((g) => g.dispose());
        if (!merged) continue;
        const mesh = new THREE.Mesh(merged, mat(color));
        mesh.name = `${name}:${color}`;
        group.add(mesh);
      }
      return group.children.length ? (group as unknown as THREE.Mesh) : null;
    }

    const spec = buildSceneSpec({ rooms: CLINIC_ROOMS });
    const rootGroup = new THREE.Group();
    rootGroup.name = "clinic3d-static";
    scene.add(rootGroup);

    // Floors: corridor + outdoor merged; room floors instanced for dimming.
    const corridorMesh = mergedBoxes(spec.floors.corridor, "corridor");
    if (corridorMesh) rootGroup.add(corridorMesh);
    const outdoorMesh = mergedBoxes(spec.floors.outdoor, "outdoor");
    if (outdoorMesh) rootGroup.add(outdoorMesh);

    const floorMesh = new THREE.InstancedMesh(unitBox, new THREE.MeshLambertMaterial({ color: 0xffffff }), CLINIC_ROOMS.length);
    floorMesh.name = "room-floors";
    CLINIC_ROOMS.forEach((room, i) => {
      const w = rectToWorld(room.rect);
      tmpP.set(w.cx, 0.045, w.cz);
      tmpS.set(w.w, 0.05, w.d);
      tmpM.compose(tmpP, tmpQ, tmpS);
      floorMesh.setMatrixAt(i, tmpM);
      floorMesh.setColorAt(i, new THREE.Color(CAT_HEX[room.category] ?? "#e2e8f0"));
    });
    floorMesh.instanceMatrix.needsUpdate = true;
    if (floorMesh.instanceColor) floorMesh.instanceColor.needsUpdate = true;
    rootGroup.add(floorMesh);

    // Walls in their own group so overview can lower them (scale Y).
    const wallGroup = new THREE.Group();
    wallGroup.name = "clinic3d-walls";
    const allWalls = Object.values(spec.wallsByCategory).flat();
    const wallMesh = mergedBoxes(allWalls, "walls");
    if (wallMesh) wallGroup.add(wallMesh);
    rootGroup.add(wallGroup);

    // Furniture merged by colour.
    const furnitureBoxes = Object.values(spec.furnitureByKind).flatMap((list) => list.flatMap((x) => x.boxes));
    const furnitureMesh = mergedBoxes(furnitureBoxes, "furniture");
    if (furnitureMesh) rootGroup.add(furnitureMesh);

    // Door leaves (instanced, hinged, swung into the room).
    const doorGroup = new THREE.Group();
    doorGroup.name = "clinic3d-doors";
    {
      const doorW = 0.9;
      const leafGeo = new THREE.BoxGeometry(doorW, 2.1, 0.05);
      leafGeo.translate(doorW / 2, 0, 0);
      const doorMesh = new THREE.InstancedMesh(leafGeo, mat("#ffffff"), CLINIC_ROOMS.length);
      CLINIC_ROOMS.forEach((room, i) => {
        const dw = doorwayForRoom(room);
        const yaw = Math.atan2(-dw.inward.y, dw.inward.x);
        const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
        const m = new THREE.Matrix4().compose(
          new THREE.Vector3(dw.center.x, 1.05, dw.center.z), q, new THREE.Vector3(1, 1, 1));
        doorMesh.setMatrixAt(i, m);
      });
      doorMesh.instanceMatrix.needsUpdate = true;
      doorGroup.add(doorMesh);
    }
    rootGroup.add(doorGroup);

    // Labels (canvas sprites).
    const labelSprites = new Map<string, THREE.Sprite>();
    for (const label of spec.labels) {
      const tex = roomLabelTexture(label);
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
      spr.position.set(label.position.x, label.position.y, label.position.z);
      spr.scale.set(label.worldW, label.worldH, 1);
      spr.userData.roomId = label.roomId;
      labelSprites.set(label.roomId, spr);
      rootGroup.add(spr);
    }

    // Low-poly outdoor props: trees, lamps, parking cars, ambulance, cones.
    {
      const props = new THREE.Group();
      props.name = "clinic3d-props";
      const addBox = (px: number, py: number, wM: number, dM: number, hM: number, color: string, y = 0, rotY = 0) => {
        const c = toWorld(px, py);
        const m = new THREE.Mesh(new THREE.BoxGeometry(wM, hM, dM), mat(color));
        m.position.set(c.x, y + hM / 2, c.z);
        m.rotation.y = rotY;
        props.add(m);
        return m;
      };
      const addSphere = (px: number, py: number, r: number, hM: number, color: string) => {
        const c = toWorld(px, py);
        const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), mat(color));
        m.position.set(c.x, hM, c.z);
        props.add(m);
      };
      for (const [px, py] of [[250, 822], [838, 798], [180, 812], [980, 812]] as const) {
        addBox(px, py, 0.18, 0.18, 1.1, "#92400e", 0);
        addSphere(px, py, 0.85, 1.7, "#22c55e");
      }
      for (const [px, py] of [[245, 792], [460, 792], [880, 792], [1180, 840]] as const) {
        addBox(px, py, 0.09, 0.09, 2.4, "#475569", 0);
        addSphere(px, py, 0.22, 2.5, "#fde047");
      }
      // Cars in the south parking strip.
      for (let i = 0; i < 5; i++) addBox(330 + i * 46, 822, 2.0, 0.95, 0.55, i % 2 ? "#64748b" : "#94a3b8", 0.3);
      for (let i = 0; i < 3; i++) addBox(900 + i * 44, 828, 2.2, 1.0, 0.6, "#e2e8f0", 0.3);
      // Ambulance outside the east rooms, in the ER yard.
      addBox(1270, 600, 4.8, 1.9, 1.9, "#f8fafc", 0.55);
      addBox(1270, 600, 4.85, 1.95, 0.35, "#dc2626", 1.15);
      addBox(1232, 600, 1.3, 1.8, 1.4, "#ffffff", 0.45);
      for (const [px, py] of [[1212, 560], [1262, 556], [1312, 560]] as const) {
        const c = toWorld(px, py);
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.75, 10), mat("#ea580c"));
        cone.position.set(c.x, 0.38, c.z);
        props.add(cone);
      }
      rootGroup.add(props);
    }

    // Pick proxies (invisible, raycast only).
    const proxyMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false });
    const pickProxies: THREE.Mesh[] = CLINIC_ROOMS.map((room) => {
      const w = rectToWorld(room.rect);
      const m = new THREE.Mesh(new THREE.BoxGeometry(w.w, 3.2, w.d), proxyMat);
      m.position.set(w.cx, 1.6, w.cz);
      m.userData.roomId = room.id;
      m.name = `pick:${room.id}`;
      rootGroup.add(m);
      return m;
    });

    // Selection outline + route group (rebuilt dynamically).
    const selectionGroup = new THREE.Group();
    selectionGroup.name = "clinic3d-selection";
    scene.add(selectionGroup);
    const routeGroup = new THREE.Group();
    routeGroup.name = "clinic3d-route";
    scene.add(routeGroup);

    const roomCenter = (room: ClinicRoom) => {
      const c = toWorld(room.rect.x + room.rect.w / 2, room.rect.y + room.rect.h / 2);
      return { x: c.x, z: c.z };
    };
    const yawToward = (from: { x: number; z: number }, to: { x: number; z: number }) => {
      const dx = to.x - from.x, dz = to.z - from.z;
      if (Math.hypot(dx, dz) < 1e-6) return 0;
      return ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
    };
    const spawnForSelected = () => {
      const p = propsRef.current;
      const room = roomById(p.selectedId) ?? CLINIC_ROOMS[0];
      const pts = p.route?.points;
      const originPx = pts?.[0] ?? (room.category === "capcuu" ? ER_ENTRANCE_POINT : ENTRANCE_POINT);
      const origin = toWorld(originPx.x, originPx.y);
      const aimPx = pts?.[1] ?? room.door;
      const aim = toWorld(aimPx.x, aimPx.y);
      return { pos: { x: origin.x, z: origin.z }, yawDeg: yawToward(origin, aim) };
    };

    const render = () => {
      if (disposed || !renderer) return;
      // Wall height by mode (low partitions in overview, full in walk).
      const overview = propsRef.current.mode === "overview";
      wallGroup.scale.y = overview ? WALL_GROUP_OVERVIEW_SCALE_Y : 1;
      doorGroup.scale.y = overview ? WALL_GROUP_OVERVIEW_SCALE_Y : 1;
      // Label visibility: dimmed hidden; in walk only near or selected.
      const p = propsRef.current;
      const camPos = camera.position;
      for (const [id, spr] of labelSprites) {
        const room = roomById(id);
        if (!room) { spr.visible = false; continue; }
        const dim = p.filtering && !p.matchIds.has(id) && id !== p.selectedId;
        if (dim) { spr.visible = false; continue; }
        if (p.mode === "walk" && id !== p.selectedId) {
          const dx = spr.position.x - camPos.x, dz = spr.position.z - camPos.z;
          spr.visible = dx * dx + dz * dz < 144; // 12 m
        } else {
          spr.visible = true;
        }
      }
      renderer.render(scene, camera);
      frameCount++;
      if (frameCount % 20 === 1) {
        container.dataset.drawCalls = String(renderer.info.render.calls);
        container.dataset.triangles = String(renderer.info.render.triangles);
      }
    };

    const updateDimming = () => {
      const p = propsRef.current;
      CLINIC_ROOMS.forEach((room, i) => {
        const dim = p.filtering && !p.matchIds.has(room.id) && room.id !== p.selectedId;
        const proxy = pickProxies[i];
        if (proxy) proxy.userData.pickable = !dim;
        floorMesh.setColorAt(i, new THREE.Color(dim ? "#cbd5e1" : (CAT_HEX[room.category] ?? "#e2e8f0")));
      });
      if (floorMesh.instanceColor) floorMesh.instanceColor.needsUpdate = true;
      render();
    };

    const updateSelection = () => {
      while (selectionGroup.children.length) {
        const child = selectionGroup.children[0];
        selectionGroup.remove(child);
        disposeObject(child);
      }
      const room = roomById(propsRef.current.selectedId);
      if (room) {
        const w = rectToWorld(room.rect);
        const geo = new THREE.EdgesGeometry(new THREE.BoxGeometry(w.w + 0.3, 3.3, w.d + 0.3));
        const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x059669 }));
        lines.position.set(w.cx, 1.65, w.cz);
        selectionGroup.add(lines);
        const disc = new THREE.Mesh(
          new THREE.CylinderGeometry(Math.min(w.w, w.d) * 0.18, Math.min(w.w, w.d) * 0.18, 0.05, 24),
          new THREE.MeshBasicMaterial({ color: 0x059669, transparent: true, opacity: 0.85 }));
        disc.position.set(w.cx, 0.09, w.cz);
        selectionGroup.add(disc);
      }
      updateDimming();
    };

    const rebuildRoute = () => {
      while (routeGroup.children.length) {
        const child = routeGroup.children[0];
        routeGroup.remove(child);
        disposeObject(child);
      }
      const p = propsRef.current;
      const route = p.route;
      routeGroup.visible = Boolean(p.showRoute && route && route.points.length > 1);
      if (!route || route.points.length < 2) { render(); return; }
      const routeMat = new THREE.MeshLambertMaterial({ color: "#059669", emissive: "#065f46", emissiveIntensity: 0.55 });
      for (let i = 0; i < route.points.length - 1; i++) {
        const a = toWorld(route.points[i].x, route.points[i].y);
        const b = toWorld(route.points[i + 1].x, route.points[i + 1].y);
        const len = Math.max(0.05, Math.hypot(b.x - a.x, b.z - a.z));
        const seg = new THREE.Mesh(new THREE.BoxGeometry(len, 0.05, 0.65), routeMat);
        seg.position.set((a.x + b.x) / 2, 0.09, (a.z + b.z) / 2);
        seg.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
        routeGroup.add(seg);
        const joint = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.05, 16), routeMat);
        joint.position.set(b.x, 0.09, b.z);
        routeGroup.add(joint);
      }
      const mkMarker = (pt: { x: number; y: number }, letter: string, color: string) => {
        const w = toWorld(pt.x, pt.y);
        const disc = new THREE.Mesh(
          new THREE.CylinderGeometry(0.55, 0.55, 0.07, 24),
          new THREE.MeshLambertMaterial({ color }));
        disc.position.set(w.x, 0.12, w.z);
        routeGroup.add(disc);
        const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: letterTexture(letter, color), transparent: true, depthWrite: false }));
        spr.position.set(w.x, 1.15, w.z);
        spr.scale.set(1.1, 1.1, 1);
        routeGroup.add(spr);
      };
      mkMarker(route.points[0], "A", "#059669");
      mkMarker(route.points[route.points.length - 1], "B", "#dc2626");
      render();
    };

    controls = createClinicControls({
      container,
      canvas,
      camera,
      callbacks: {
        onModeRequest: (m, reason) => propsRef.current.onModeChange(m, reason),
        onRequestRender: render,
        onAnnounce: (msg) => propsRef.current.announce(msg),
        onZoomLimitChange: (limits) => propsRef.current.onZoomLimitChange(limits),
      },
      collideWalk: (pos, dx, dz) => {
        const moved = resolveMove(pos, dx, dz, 0.3, colliders);
        return {
          x: Math.min(40, Math.max(-34, moved.x)),
          z: Math.min(26, Math.max(-25, moved.z)),
        };
      },
    });
    controls.attach();

    apiRef.current = {
      controls,
      render,
      spawnForSelected,
      roomCenter,
      focusWrapper: () => propsRef.current.wrapperRef.current?.focus({ preventScroll: true }),
    };

    const resize = () => {
      const w = container.clientWidth || 1;
      const h = container.clientHeight || 1;
      renderer!.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      render();
    };
    resizeObs = new ResizeObserver(resize);
    resizeObs.observe(container);
    resize();

    // Picking (click without drag).
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let down: { x: number; y: number; t: number; id: number } | null = null;
    const pickAt = (clientX: number, clientY: number): string | null => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      pointer.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(pickProxies.filter((m) => m.userData.pickable !== false), false);
      return hits.length ? String(hits[0].object.userData.roomId) : null;
    };
    const onPointerDown = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId }; };
    const onPointerUp = (e: PointerEvent) => {
      if (!down || e.pointerId !== down.id) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      const dt = performance.now() - down.t;
      down = null;
      if (moved > 5 || dt > 700) return;
      const id = pickAt(e.clientX, e.clientY);
      if (id) propsRef.current.onSelectRoom(id, "mesh");
    };
    const onDblClick = (e: MouseEvent) => {
      if (propsRef.current.mode !== "overview") return;
      const id = pickAt(e.clientX, e.clientY);
      const room = id ? roomById(id) : undefined;
      if (room) controls?.flyToRoom(roomCenter(room), { distanceM: 5 });
    };
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("dblclick", onDblClick);

    // Expose rebuilders for effects below via a mutable registry on the api object.
    (apiRef.current as unknown as Record<string, unknown>).rebuildRoute = rebuildRoute;
    (apiRef.current as unknown as Record<string, unknown>).updateSelection = updateSelection;
    (apiRef.current as unknown as Record<string, unknown>).updateDimming = updateDimming;

    controls.flyHome({ instant: true });
    const initialId = propsRef.current.initialRoomId;
    if (initialId && roomById(initialId)) {
      controls.flyToRoom(roomCenter(roomById(initialId)!), { instant: true });
    }
    didInitialFlyRef.current = true;
    readyRef.current = true;
    render();
    propsRef.current.onReady();

    return () => {
      disposed = true;
      readyRef.current = false;
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("dblclick", onDblClick);
      resizeObs?.disconnect();
      controls?.detach();
      apiRef.current = null;
      disposeObject(rootGroup);
      disposeObject(routeGroup);
      disposeObject(selectionGroup);
      disposeOnce(proxyMat);
      matCache.forEach((m) => disposeOnce(m));
      disposeOnce(unitBox);
      renderer?.dispose();
      if (canvas.parentElement === container) container.removeChild(canvas);
    };
    // Setup once; prop-driven updates run through the effects below.
  }, []);

  // Mode sync (shell-controlled).
  useEffect(() => {
    const api = apiRef.current;
    if (!api || !readyRef.current) return;
    if (props.mode === "walk") {
      api.controls.setMode("walk", { spawn: api.spawnForSelected() });
    } else {
      api.controls.setMode("overview");
    }
    api.render();
  }, [props.mode]);

  // Selection: fly in overview, aim in journey-walk, otherwise keep camera.
  useEffect(() => {
    const api = apiRef.current as unknown as Record<string, unknown> | null;
    if (!api || !readyRef.current) { prevSelectedRef.current = props.selectedId; return; }
    const prev = prevSelectedRef.current;
    prevSelectedRef.current = props.selectedId;
    (api.updateSelection as (() => void) | undefined)?.();
    if (prev === null || prev === props.selectedId || !didInitialFlyRef.current) return;
    const room = roomById(props.selectedId);
    if (!room) return;
    const controls = apiRef.current!.controls;
    const center = apiRef.current!.roomCenter(room);
    if (props.mode === "overview") {
      controls.flyToRoom(center);
    } else if (props.journeyWalkActive) {
      const pts = props.route?.points;
      if (pts && pts.length > 1) {
        const from = controls.getWalkPose().pos;
        const toW = toWorld(pts[1].x, pts[1].y);
        const yaw = ((Math.atan2(toW.x - from.x, -(toW.z - from.z)) * 180) / Math.PI + 360) % 360;
        controls.aimWalk(yaw);
      }
    }
  }, [props.selectedId, props.mode, props.journeyWalkActive, props.route]);

  // Filter dimming.
  useEffect(() => {
    const api = apiRef.current as unknown as Record<string, unknown> | null;
    (api?.updateDimming as (() => void) | undefined)?.();
  }, [props.matchIds, props.filtering, props.selectedId]);

  // Route rebuild.
  const routeSig = props.route
    ? `${props.showRoute ? 1 : 0}|${props.route.points.map((p) => `${p.x},${p.y}`).join(";")}`
    : `none|${props.showRoute ? 1 : 0}`;
  useEffect(() => {
    const api = apiRef.current as unknown as Record<string, unknown> | null;
    (api?.rebuildRoute as (() => void) | undefined)?.();
  }, [routeSig]);

  return (
    <div
      ref={canvasHostRef}
      data-testid="clinic3d-canvas-host"
      className="absolute inset-0 h-full w-full"
      aria-hidden="true"
    />
  );
});

export default ClinicScene;
