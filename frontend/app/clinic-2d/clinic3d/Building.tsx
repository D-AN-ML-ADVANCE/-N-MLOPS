'use client';

import { useLayoutEffect, useMemo, useRef } from 'react';
import { Color, InstancedMesh, Matrix4 } from 'three';
import { FORECOURT } from '@/lib/clinic2d-data';
import { rectToWorld, WALL_H } from './sceneSpec';

type Props = { mode: string; exterior: boolean; night: boolean };
type Block = [x: number, y: number, z: number, w: number, h: number, d: number, color: string];

// One draw for architecture and one for illuminated surfaces, independent of bay count.
function Batch({ blocks, luminous = false }: { blocks: Block[]; luminous?: boolean }) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current!;
    const matrix = new Matrix4();
    const tint = new Color();
    blocks.forEach(([x, y, z, w, h, d, color], i) => {
      mesh.setMatrixAt(i, matrix.makeScale(w, h, d).setPosition(x, y, z));
      mesh.setColorAt(i, tint.set(color));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [blocks]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, blocks.length]} raycast={() => null}>
      <boxGeometry />
      {luminous ? <meshBasicMaterial toneMapped={false} /> : <meshStandardMaterial roughness={0.64} />}
    </instancedMesh>
  );
}

function architecture(fullRoof: boolean, night: boolean) {
  const solid: Block[] = [], lit: Block[] = [];
  const porcelain = '#f4f3ec', teal = '#087c82', steel = '#38566a';
  const { cx, cz, w, d } = rectToWorld({ x: 20, y: 60, w: 1160, h: 756 });
  const gate = rectToWorld(FORECOURT.p404);
  // Keep the ceiling above wing signs and land short supports on existing walls.
  const soffit = 5.1, pitch = 3.35, top = soffit + 2 * pitch;
  for (const x of [20, 200, 282, 532, 737, 987, 1032, 1180]) {
    for (const y of [60, 312, 564, 770]) {
      const anchor = rectToWorld({ x, y, w: 0, h: 0 });
      solid.push([anchor.cx, (soffit + WALL_H) / 2, anchor.cz, .36, soffit - WALL_H, .36, porcelain]);
    }
  }
  solid.push([cx, soffit + .12, cz, w, .24, d, porcelain]);
  for (const side of [-1, 1]) {
    for (const horizontal of [true, false]) {
      const span = horizontal ? w : d;
      const edge = side * (horizontal ? d : w) / 2;
      function strip(u: number, y: number, offset: number, width: number, height: number,
                     depth: number, color: string, glow = false) {
        const v = edge + side * offset;
        (glow ? lit : solid).push(horizontal
          ? [cx + u, y, cz + v, width, height, depth, color]
          : [cx + v, y, cz + u, depth, height, width, color]);
      }
      const count = Math.round(span / 3.2), bay = span / count;
      // Wrap the slab from the outside. Its underside used to share a plane
      // with the inner half of this band; only the long sides own the corners.
      strip(0, soffit + .16, .2, horizontal ? span + .8 : span, .32, .4, teal);
      strip(0, top, 0, span + 1.2, .36, 1.2, porcelain);
      strip(0, top + .26, 0, span + .4, .16, .4, steel);
      for (let floor = 0; floor < 2; floor++) {
        const base = soffit + floor * pitch;
        strip(0, base + 1.7, -.14, span, pitch, .28, porcelain);
        strip(0, base + .74, .12, span, .12, .38, steel);
        strip(0, base + 2.84, .2, span, .14, .55, porcelain);
        for (let i = 0; i < count; i++) {
          const u = (i + .5) * bay - span / 2;
          const seed = i * 7 + floor * 3 + side;
          const on = night && seed % 5 !== 0;
          strip(u, base + 1.77, .04, bay - .14, 1.94, .1,
            on ? (seed % 3 ? '#ffdfac' : '#c4eaf3') : night ? '#163549' : seed % 3 ? '#5796ac' : '#77b5c3', on);
          strip(u, base + 1.77, .11, .065, 1.94, .08, steel);
          strip(u, base + 2.36, .11, bay - .14, .055, .08, steel);
          if (i % 3 === 0) strip(u - bay / 2, base + 1.7, .21, .24, pitch, .48, teal);
        }
      }
    }
  }
  // Projecting entrance blade aligned with the existing gate, not the map centre.
  const front = cz + d / 2;
  solid.push([gate.cx, soffit + pitch, front + .55, 6, pitch * 2, .65, teal]);
  for (const sign of [-1, 1]) {
    solid.push([gate.cx + sign * 3, soffit + pitch, front + .62, .28, pitch * 2, 1, porcelain]);
  }
  lit.push([gate.cx, soffit + pitch, front + .94, 3, .94, .12, '#ffffff']);
  for (const sign of [-1, 1]) lit.push([gate.cx, soffit + pitch + sign, front + .94, .94, 1.06, .12, '#ffffff']);

  if (fullRoof) {
    solid.push([cx, top - .12, cz, w, .24, d, '#b4c6ce']);
    for (const side of [-1, 1]) {
      const x = cx + side * 15;
      solid.push([x, top + .55, cz - 8, 9, 1.1, 5, '#859da9'],
        [x, top + 1.18, cz - 8, 9.4, .16, 5.4, porcelain]);
      for (let i = -3; i <= 3; i++) {
        for (let j = 0; j < 5; j++) solid.push([x + i * 2.45, top + .14, cz + 3 + j * 1.6, 2.38, .26, 1.5, steel]);
      }
    }
  } else {
    for (let x = -26; x <= 26; x += 4) {
      for (let z = -15; z <= 15; z += 6) lit.push([cx + x, soffit - .03, cz + z, 1.8, .06, .36, '#fff7e8']);
    }
  }
  return { solid, lit };
}

export default function Building({ mode, exterior, night }: Props) {
  const fullRoof = mode === 'overview' && exterior;
  const walk = mode === 'walk';
  const parts = useMemo(() => walk || fullRoof ? architecture(fullRoof, night) : null, [walk, fullRoof, night]);
  if (!parts) return null;
  return <group name="Hospital envelope">
    <Batch blocks={parts.solid} />
    <Batch blocks={parts.lit} luminous />
  </group>;
}
