'use client';

import { useEffect } from 'react';
import { Instances, Instance } from '@react-three/drei';
import { useDisplayGroups } from './useDisplayGroups';
import { boardLabels } from '../LiveBoard';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { CLINIC_ROOMS, FORECOURT } from '@/lib/clinic2d-data';
import { S, toWorld } from './sceneSpec';

import type { BoardLine } from '../LiveBoard';

type Props = {
  lines: readonly BoardLine[];
  locale: string;
  paused: boolean;
  mode: string;
  state: 'loading' | 'failed' | 'ready';
};

const rooms = CLINIC_ROOMS.filter(room => room.category === 'kham');

const captions: Record<string, string[]> = {
  vi: ['ĐANG MỜI', 'ĐANG TẢI', 'MẤT KẾT NỐI', 'CHƯA CÓ SỐ'],
  en: ['NOW CALLING', 'LOADING', 'OFFLINE', 'NO CALLS'],
  es: ['TURNO ACTUAL', 'CARGANDO', 'SIN CONEXIÓN', 'SIN TURNOS'],
  fr: ['APPEL EN COURS', 'CHARGEMENT', 'HORS LIGNE', 'AUCUN APPEL'],
  zh: ['正在叫号', '加载中', '连接失败', '暂无叫号'],
  hi: ['वर्तमान नंबर', 'लोड हो रहा है', 'ऑफ़लाइन', 'कोई कॉल नहीं'],
};

const W = 384, H = 160, COLS = 5;

// Three columns per side. Keep the approach to each entrance unobstructed.
function layout(walk: boolean) {
  const tilt = walk ? 0 : Math.PI / 3;
  return Object.values(FORECOURT).flatMap(rect => {
    const pitch = (rect.w / 2 - 21) / 3;
    const width = pitch * S - .12;
    return Array.from({length: 6}, (_, dept) => [false, true].map(pending => {
      const x = rect.x + 3 + pitch * (dept + .5) + (dept >= 3 ? 36 : 0);
      const dy = pending ? 0 : width * H / W + .12;
      return { dept, pending, width, center: toWorld(x, rect.y + 120 - dy * Math.sin(tilt) / S, 2.85 + dy * Math.cos(tilt)) };
    })).flat();
  });
}

const forecourt = { walk: layout(true), overview: layout(false) };

function panelsFor(walk: boolean, lines: readonly BoardLine[], groups: ReturnType<typeof useDisplayGroups>) {
  const panel = (x: number, z: number, height: number, width: number, list: readonly BoardLine[], offset = 0, code = '', name = '', fallback = '') => ({
    name, fallback,
    center: toWorld(x, z, height), width, list, index: list.length ? offset % list.length : 0, code,
  });
  const panels: ReturnType<typeof panel>[] = forecourt[walk ? "walk" : "overview"].map(({ dept, pending, center, width }) => {
    const { rows, name } = groups[dept];
    const list = rows.filter(row => (row.phase === 'waiting' && !row.code) === pending);
    return { center, width, list, name, index: 0, code: '', fallback: pending ? 'pending' : 'active' };
  });

  // Stagger pages at opposite ends of each outpatient row. Group by actual
  // room placement, not the optional, untrusted department display string.
  for (const y of new Set(rooms.map(room => room.rect.y))) {
    const row = rooms.filter(room => room.rect.y === y);
    const rowCalls = lines.filter(call => row.some(room => room.code === call.code));
    panels.push(panel(240, y + 90, 3.35, 3.5, rowCalls),
      panel(1010, y + 90, 3.35, 2.1, rowCalls, Math.ceil(rowCalls.length / 2)));
  }
  for (const { code, rect } of rooms) {
    // Fit the 1.55 m jamb in walk mode. Tilted overview signs sit above the aisle.
    panels.push(panel(rect.x + rect.w - (walk ? 16 : 30), rect.y + rect.h + (walk ? 3 : 13),
      walk ? 1.68 : 3.35, walk ? 1.32 : 2.5,
      lines.filter(line => line.code === code), 0, code));
  }
  return panels;
}



export default function CallDisplays({ lines, locale, paused, mode, state }: Props) {
  const groups = useDisplayGroups(state === 'ready' ? lines : undefined);
  const scene = useThree(s => s.scene);
  const camera = useThree(s => s.camera);
  const invalidate = useThree(s => s.invalidate);

  useEffect(() => {
    const walk = mode === 'walk';
    const safe = state === 'ready' ? lines : [];
    const panels = panelsFor(walk, safe, groups);
    const labels = boardLabels[locale as keyof typeof boardLabels] ?? boardLabels.en;
    const words = captions[locale.split('-')[0]] ?? captions.en;
    const canvas = document.createElement('canvas');
    canvas.width = W * COLS;
    canvas.height = H * Math.ceil(panels.length / COLS);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const positions: number[] = [], uv: number[] = [], indices: number[] = [];
    const tilt = walk ? 0 : Math.PI / 3;
    const bounds = panels.map(({ center, width }, i) => {
      const height = width * H / W;
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        const dy = (v - .5) * height;
        positions.push(center.x + (u - .5) * width, center.y + dy * Math.cos(tilt), center.z - dy * Math.sin(tilt));
        uv.push(((i % COLS) * W + 2 + u * (W - 4)) / canvas.width,
          1 - (Math.floor(i / COLS) * H + 2 + (1 - v) * (H - 4)) / canvas.height);
      }
      const n = i * 4;
      indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
      return new THREE.Sphere(new THREE.Vector3(center.x, center.y, center.z), Math.hypot(width, height) / 2);
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geometry.setIndex(indices);
    const material = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.raycast = () => {};
    scene.add(mesh);

    const paint = (i: number) => {
      const { list, index, code, name, fallback } = panels[i];
      const current = list[index];
      const caption = current?.label || (state === 'ready' && fallback ? labels[fallback === 'pending' ? 3 : 2] : words[state === 'loading' ? 1 : state === 'failed' ? 2 : current ? 0 : 3]);
      const accent = state === 'failed' ? '#ffaea2' : !current ? '#c5d5df'
        : current.phase === 'called' ? '#65ffcd' : current.phase === 'consulting' ? '#84d5ff' : '#ffdb82';
      ctx.save();
      ctx.translate(i % COLS * W, Math.floor(i / COLS) * H);
      ctx.fillStyle = '#081d30';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#143550';
      ctx.fillRect(8, 8, W - 16, 42);
      ctx.fillStyle = accent;
      ctx.fillRect(7, 8, 6, H - 16);
      ctx.font = 'bold 26px sans-serif';
      ctx.fillText(caption, 24, 38, list.length > 1 ? 257 : 340);
      ctx.textAlign = 'right';
      if (list.length > 1) ctx.fillText(`${index + 1}/${list.length}`, 364, 38, 74);
      ctx.font = 'bold 50px sans-serif';
      ctx.fillText(current?.code ?? code, 364, 102, 146);
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'left';
      ctx.font = 'bold 56px sans-serif';
      ctx.fillText(current?.token != null && current.phase !== 'waiting' ? `#${current.token}` : current ? String(current.waiting) : '––',
        23, 103, current && !current.code ? 340 : 184);
      if (!current && name) {
        ctx.font = 'bold 24px sans-serif';
        ctx.fillText(name, 24, 139, 338);
      }
      if (current) {
        ctx.font = 'bold 23px sans-serif';
        ctx.fillText(current.department, 24, 139, current.token === null ? 340 : 190);
        if (current.token === null) { ctx.restore(); return; }
        ctx.textAlign = 'right';
        ctx.fillStyle = accent;
        ctx.fillText(`${current.waitLabel} ${current.waiting}`, 364, 139, 140);
      }
      ctx.restore();
    };
    panels.forEach((_, i) => paint(i));
    invalidate();

    // Demand rendering: one atlas upload per visible page turn, no frame hook.
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const frustum = new THREE.Frustum();
    const matrix = new THREE.Matrix4();
    const advance = () => {
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      let changed = false;
      panels.forEach((panel, i) => {
        if (panel.list.length < 2 || !frustum.intersectsSphere(bounds[i])) return;
        if (walk && camera.position.z <= panel.center.z) return;
        panel.index = (panel.index + 1) % panel.list.length;
        paint(i);
        changed = true;
      });
      if (changed) {
        texture.needsUpdate = true;
        invalidate();
      }
    };
    let timer: number | undefined;
    const sync = () => {
      window.clearInterval(timer);
      if (!paused && !document.hidden && !motion.matches && safe.length > 1) {
        timer = window.setInterval(advance, 3500);
      }
    };
    sync();
    document.addEventListener('visibilitychange', sync);
    motion.addEventListener('change', sync);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', sync);
      motion.removeEventListener('change', sync);
      scene.remove(mesh);
      geometry.dispose();
      material.dispose();
      texture.dispose();
      invalidate();
    };
  }, [camera, lines, invalidate, locale, mode, paused, scene, state, groups]);
  const tilt = mode === 'walk' ? 0 : Math.PI / 3;
  return <Instances key={mode} frames={1} limit={36} raycast={() => {}}>
    <boxGeometry />
    <meshStandardMaterial color="#253d50" roughness={.46} />
    {forecourt[mode === 'walk' ? 'walk' : 'overview'].map(({center, width}, i) => <Instance key={i}
      position={[center.x, center.y - .055 * Math.sin(tilt), center.z - .055 * Math.cos(tilt)]}
      rotation={[-tilt, 0, 0]} scale={[width + .07, width * H / W + .07, .095]} />)}
  </Instances>;
}
