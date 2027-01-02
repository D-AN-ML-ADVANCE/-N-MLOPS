'use client';

import { useLayoutEffect, useMemo, useRef } from 'react';
import { CanvasTexture, Color, InstancedMesh, MeshBasicMaterial, Object3D, SRGBColorSpace } from 'three';

type Props = { floor: number; night: boolean };
type Block = [x: number, y: number, z: number, w: number, h: number, d: number, color: string, tilt?: number];
const oak = '#c49362';
const frame = '#365763';
const paper = '#fff4d8';
const spines = ['#d86d54', '#385973', '#629e99', '#e5b95d', paper];

function lounge(garden: boolean, night: boolean, accent: string) {
  const wall = garden ? '#e3eee4' : '#f6ede0';
  const glass = night ? '#203857' : '#addcea';
  const blocks: Block[] = [
    [0, -0.05, 6.5, 12, 0.1, 9, garden ? '#d4dfd9' : '#eadac2'],
    [0, 3.1, 6.5, 12, 0.1, 9, '#fffdfa'],
    [0, 1.525, 10.95, 12, 3.05, 0.1, wall],
    [0, 1.92, 10.84, 4.36, 1.04, 0.12, oak],
    [0, 0.002, 8, 8.1, 0.004, 0.1, accent],
  ];
  for (const side of [-1, 1]) {
    blocks.push(
      [4 * side, 1.525, 2.05, 4, 3.05, 0.1, wall],
      [5.95 * side, 1.525, 6.5, 0.1, 3.05, 9, wall],
      [5.86 * side, 0.1, 6.5, 0.08, 0.2, 8.8, frame],
      [side, 0.002, 5, 0.1, 0.004, 6, accent],
      [4 * side, 0.002, 8.65, 0.1, 0.004, 1.3, accent],
    );
    for (const z of [3.8, 6.5, 9.2]) {
      blocks.push(
        [5.85 * side, 1.83, z, 0.1, 1.78, 2.44, frame],
        [5.79 * side, 1.83, z, 0.03, 1.67, 2.33, glass],
        [5.76 * side, 1.83, z, 0.04, 1.7, 0.05, frame],
        [5.76 * side, 2.24, z, 0.04, 0.05, 2.4, frame],
        [5.74 * side, 0.93, z, 0.3, 0.07, 2.5, oak],
        [5.53 * side, 0.22, z, 0.46, 0.44, 2, oak],
        [5.46 * side, 0.49, z, 0.64, 0.12, 2.16, accent],
        [5.73 * side, 0.72, z, 0.1, 0.36, 2.16, accent],
      );
    }
    const x = side * 3.85;
    if (!garden) {
      blocks.push([x, 1.17, 10.78, 2.45, 2.34, 0.14, frame]);
      for (const edge of [-1, 1]) blocks.push([x + edge * 1.2, 1.17, 10.6, 0.08, 2.34, 0.48, oak]);
      for (let row = 0; row < 6; row++) {
        const y = 0.1 + row * 0.44;
        blocks.push([x, y, 10.59, 2.4, 0.08, 0.5, oak]);
        if (row === 5) break;
        for (let i = 0; i < 19; i++) {
          const h = 0.24 + ((row + i * 3) % 5) * 0.026;
          blocks.push([x - 1.08 + i * 0.12, y + 0.04 + h / 2, 10.55, 0.106, h, 0.26, spines[(i + row) % 5]]);
        }
      }
    } else {
      blocks.push([x, 1.66, 10.82, 2.86, 2.24, 0.1, frame], [x, 1.66, 10.74, 2.72, 2.1, 0.08, glass]);
    }
    for (const z of [2.56, 10.4]) {
      const count = z > 10 && garden ? 5 : 1;
      const center = count === 1 ? side * 5.43 : x;
      blocks.push([center, 0.28, z, count * 0.56, 0.56, 0.56, '#b46746'], [center, 0.56, z, count * 0.56 + 0.07, 0.1, 0.63, paper]);
      for (let i = 0; i < count; i++) {
        const stem = center + (i - (count - 1) / 2) * 0.56;
        const h = (garden ? 1.55 : 0.94) - (i % 2) * 0.48;
        blocks.push([stem, 0.6 + h / 2, z, 0.06, h, 0.06, '#416748']);
        for (let j = 0; j < 6; j++) {
          const dir = j % 2 ? 1 : -1;
          blocks.push([stem + dir * 0.15, 0.78 + h * j / 6, z + 0.09 * Math.sin(j), 0.16, 0.46, 0.2, dir > 0 ? '#74a858' : '#307655', -dir * 0.76]);
        }
      }
    }
  }
  return blocks;
}

export default function Landing({ floor, night }: Props) {
  const garden = floor === 3;
  const accent = garden ? '#247358' : '#285887';
  const blocks = useMemo(() => lounge(garden, night, accent), [garden, night, accent]);
  const mesh = useRef<InstancedMesh>(null!);
  const sign = useRef<MeshBasicMaterial>(null!);
  useLayoutEffect(() => {
    const target = mesh.current;
    const part = new Object3D();
    blocks.forEach(([x, y, z, w, h, d, color, tilt = 0], i) => {
      part.position.set(x, y, z);
      part.scale.set(w, h, d);
      part.rotation.z = tilt;
      part.updateMatrix();
      target.setMatrixAt(i, part.matrix);
      target.setColorAt(i, new Color(color));
    });
    target.instanceMatrix.needsUpdate = true;
    if (target.instanceColor) target.instanceColor.needsUpdate = true;
    target.computeBoundingSphere();
  }, [blocks]);
  useLayoutEffect(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 224;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, 1024, 224);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 80px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`TẦNG ${floor}   |   ${garden ? 'VƯỜN MÙA ĐÔNG' : 'PHÒNG ĐỌC'}`, 512, 142, 944);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    sign.current.map = texture;
    sign.current.needsUpdate = true;
    return () => texture.dispose();
  }, [accent, floor, garden]);
  return (
    <group>
      <instancedMesh ref={mesh} args={[undefined, undefined, blocks.length]} receiveShadow>
        <boxGeometry />
        <meshStandardMaterial roughness={0.76} />
      </instancedMesh>
      <mesh position={[0, 1.92, 10.77]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[4.22, 0.92]} />
        <meshBasicMaterial ref={sign} toneMapped={false} />
      </mesh>
      {[-3, 3].map(x => (
        <group key={x} position={[x, 3.02, 6.5]}>
          <mesh>
            <boxGeometry args={[0.28, 0.06, 5.4]} />
            <meshBasicMaterial color={night ? '#ffe5bf' : '#fffff8'} toneMapped={false} />
          </mesh>
          <pointLight position={[0, -0.3, 0]} distance={8} intensity={night ? 13 : 8} color="#fff1d7" />
        </group>
      ))}
    </group>
  );
}
