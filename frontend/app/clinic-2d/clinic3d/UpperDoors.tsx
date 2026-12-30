'use client';

import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { CanvasTexture, Color, InstancedMesh, Matrix4, SRGBColorSpace } from 'three';
import type { Ward } from './wards';

type Props = {
  rooms: Ward[];
  open: string;
  calls: Record<string, number>;
  onDoor: (code: string) => void;
  ready: (code: string) => void;
  reduced: boolean;
};

const height = 2.33, rows = 20, pitch = height / rows;
const accessLabels = {
  public: 'TỰ DO / PUBLIC',
  clinical: 'KHI ĐƯỢC MỜI / BY CALL',
  staff: 'NHÂN VIÊN / STAFF ONLY',
};

function plate(access: Ward['access'], token: number | undefined) {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 112;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = access === 'public' ? '#075aa3' : '#ffbc44';
  ctx.fillRect(0, 0, 640, 112);
  ctx.fillStyle = access === 'public' ? '#ffffff' : '#332101';
  ctx.font = 'bold 30px Arial, sans-serif';
  ctx.fillText(accessLabels[access], 18, 43, 390);
  ctx.font = 'bold 25px Arial, sans-serif';
  ctx.fillText('ĐANG MỜI / NOW CALLING', 18, 87, 390);
  ctx.fillStyle = '#102839';
  ctx.fillRect(424, 6, 210, 100);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = 'bold 66px Arial, sans-serif';
  ctx.fillText(token && Number.isSafeInteger(token) && token > 0 ? `#${token}` : '···', 529, 79, 190);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

// Clip the top slat at the lintel rather than compressing the entire curtain.
function position(mesh: InstancedMesh, progress: number) {
  const matrix = new Matrix4();
  let count = 0;
  for (let i = 0; i < rows; i++) {
    const bottom = progress * height + i * pitch;
    if (bottom >= height) break;
    const h = Math.min(pitch, height - bottom);
    mesh.setMatrixAt(count++, matrix.makeScale(2, h, .07).setPosition(0, bottom + h / 2, 0));
    const seam = Math.min(.009, h);
    mesh.setMatrixAt(count++, matrix.makeScale(2, seam, .078).setPosition(0, bottom + seam / 2, 0));
  }
  mesh.count = count;
  mesh.visible = count > 0;
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
}

function Shutter({ room, open, calls, onDoor, ready, reduced }: Omit<Props, 'rooms'> & { room: Ward }) {
  const mesh = useRef<InstancedMesh>(null!);
  const progress = useRef(0);
  const invalidate = useThree(state => state.invalidate);
  const { code, access, x, aisle, z } = room;
  const side = Math.sign(x - aisle);
  const target = open === code ? 1 : 0;
  const token = calls[code];
  const map = useMemo(() => plate(access, token), [access, token]);
  useLayoutEffect(() => () => map.dispose(), [map]);

  useLayoutEffect(() => {
    const color = new Color();
    for (let i = 0; i < rows; i++) {
      mesh.current.setColorAt(i * 2, color.set(i ? '#d2e0e6' : access === 'public' ? '#1374bc' : '#ffbc44'));
      mesh.current.setColorAt(i * 2 + 1, color.set('#647d8a'));
    }
    mesh.current.instanceColor!.needsUpdate = true;
    position(mesh.current, progress.current);
  }, [access]);

  const wasOpening = useRef(false);
  useLayoutEffect(() => {
    if (target && !wasOpening.current && progress.current === 1) ready(code);
    wasOpening.current = Boolean(target);
    invalidate();
  }, [invalidate, target, reduced, ready, code]);
  useFrame((state, dt) => {
    const p = progress.current;
    if (p === target) return;
    const step = reduced ? 1 : Math.min(dt, .05) / .85;
    const next = target ? Math.min(1, p + step) : Math.max(0, p - step);
    progress.current = next;
    position(mesh.current, next);
    if (next !== target) state.invalidate();
    else if (next === 1) ready(code);
  });

  return <group position={[aisle + side * 2, 0, z]} rotation={[0, -side * Math.PI / 2, 0]}
    onClick={event => { event.stopPropagation(); onDoor(code); }}>
    <instancedMesh ref={mesh} args={[undefined, undefined, rows * 2]}>
      <boxGeometry />
      <meshStandardMaterial roughness={.62} />
    </instancedMesh>
    <mesh position={[0, 2.13, .095]}>
      <planeGeometry args={[1.88, .33]} />
      <meshBasicMaterial map={map} toneMapped={false} />
    </mesh>
  </group>;
}

export default function UpperDoors({ rooms, open, calls, onDoor, ready, reduced }: Props) {
  const previous = useRef(open);
  useLayoutEffect(() => {
    if (previous.current && previous.current !== open) ready('');
    previous.current = open;
  }, [open, ready]);
  return <>{rooms.map(room => <Shutter key={room.code} room={room} open={open} calls={calls}
    onDoor={onDoor} ready={ready} reduced={reduced} />)}</>;
}
