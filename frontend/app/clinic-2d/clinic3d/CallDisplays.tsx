'use client';

import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { CLINIC_ROOMS, FORECOURT } from '@/lib/clinic2d-data';
import { toWorld } from './sceneSpec';

type Call = { code: string; token: number; department?: string };
type Props = {
  calls: ReadonlyArray<Call>;
  locale: string;
  paused: boolean;
  mode: string;
  state: 'loading' | 'failed' | 'ready';
};

const rooms = CLINIC_ROOMS.filter(room => room.category === 'kham');
const codes = new Set(CLINIC_ROOMS.map(room => room.code));
const captions: Record<string, string[]> = {
  vi: ['ĐANG MỜI', 'ĐANG TẢI', 'MẤT KẾT NỐI', 'CHƯA CÓ SỐ'],
  en: ['NOW CALLING', 'LOADING', 'OFFLINE', 'NO CALLS'],
  es: ['TURNO ACTUAL', 'CARGANDO', 'SIN CONEXIÓN', 'SIN TURNOS'],
  fr: ['APPEL EN COURS', 'CHARGEMENT', 'HORS LIGNE', 'AUCUN APPEL'],
  zh: ['正在叫号', '加载中', '连接失败', '暂无叫号'],
  hi: ['वर्तमान नंबर', 'लोड हो रहा है', 'ऑफ़लाइन', 'कोई कॉल नहीं'],
};

function panelsFor(walk: boolean, calls: readonly Call[]) {
  const panel = (x: number, z: number, height: number, width: number, list: readonly Call[], offset = 0, code = '') => ({
    center: toWorld(x, z, height), width, list, index: list.length ? offset % list.length : 0, code,
  });
  // Suspend beside the pavilion labels, leaving the central entrance axis clear.
  const panels = Object.values(FORECOURT).map((rect, i) =>
    panel(rect.x + rect.w / 2 - 72, rect.y + 120, 2.95, 3.6, calls, i));

  // Each outpatient row has a directory at its western end. Group by actual
  // room placement, not the optional, untrusted department display string.
  for (const y of new Set(rooms.map(room => room.rect.y))) {
    const row = rooms.filter(room => room.rect.y === y);
    const rowCalls = calls.filter(call => row.some(room => room.code === call.code));
    panels.push(panel(235, y + 87, 3.65, 3, rowCalls));
  }
  if (walk) {
    for (const { code, rect } of rooms) {
      // Flush with the right-hand jamb wall, outside the door leaf and lintel.
      panels.push(panel(rect.x + rect.w - 20, rect.y + 2 + rect.h, 1.68, 1.52,
        calls.filter(call => call.code === code), 0, code));
    }
  }
  return panels;
}

const W = 320, H = 112, COLS = 5;

export default function CallDisplays({ calls, locale, paused, mode, state }: Props) {
  const scene = useThree(s => s.scene);
  const camera = useThree(s => s.camera);
  const invalidate = useThree(s => s.invalidate);

  useEffect(() => {
    const walk = mode === 'walk';
    const safe = state === 'ready' ? calls.filter(({ code, token }) =>
      codes.has(code) && Number.isSafeInteger(token) && token > 0) : [];
    const panels = panelsFor(walk, safe);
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
      const { list, index, code } = panels[i];
      const current = list[index];
      const caption = words[state === 'loading' ? 1 : state === 'failed' ? 2 : current ? 0 : 3];
      ctx.save();
      ctx.translate(i % COLS * W, Math.floor(i / COLS) * H);
      ctx.fillStyle = '#082434';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = current ? '#63f4cf' : '#c5d5df';
      ctx.fillRect(3, 3, 6, H - 6);
      ctx.font = 'bold 24px sans-serif';
      ctx.fillText(current?.department || caption, 19, 33, 214);
      ctx.textAlign = 'right';
      if (list.length > 1) ctx.fillText(`${index + 1}/${list.length}`, 304, 33, 66);
      ctx.font = 'bold 49px sans-serif';
      ctx.fillText(current?.code ?? code, 304, 92, 132);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'left';
      ctx.fillText(current ? `#${current.token}` : '––', 18, 92, 142);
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
  }, [camera, calls, invalidate, locale, mode, paused, scene, state]);
  return null;
}
