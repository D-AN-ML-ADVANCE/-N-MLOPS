'use client';

import { useLayoutEffect, useRef } from 'react';
import { CanvasTexture, Color, InstancedMesh, MeshBasicMaterial, Object3D, SRGBColorSpace } from 'three';

type Props = { locale?:string; floor: number; open: boolean; onChoose?: (kind: 'lift' | 'stairs') => void };
type Part = [x: number, y: number, z: number, width: number, height: number, depth: number, color: string, pitch?: number];

const steel = '#8aa4b3';
const trim = '#355568';
const wall = '#e3eef0';
const teal = '#087c80';

// One draw per clickable assembly, including the treads and rail posts.
function Parts({ parts }: { parts: Part[] }) {
  const mesh = useRef<InstancedMesh>(null!);
  useLayoutEffect(() => {
    const target = mesh.current;
    const part = new Object3D();
    parts.forEach(([x, y, z, w, h, d, color, pitch = 0], i) => {
      part.position.set(x, y, z);
      part.rotation.x = pitch;
      part.scale.set(w, h, d);
      part.updateMatrix();
      target.setMatrixAt(i, part.matrix);
      target.setColorAt(i, new Color(color));
    });
    target.instanceMatrix.needsUpdate = true;
    if (target.instanceColor) target.instanceColor.needsUpdate = true;
    target.computeBoundingSphere();
  }, [parts]);
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, parts.length]} receiveShadow>
      <boxGeometry />
      <meshStandardMaterial roughness={0.58} metalness={0.12} />
    </instancedMesh>
  );
}

function Sign({ x, z, text, background }: { x: number; z: number; text: string; background: string }) {
  const material = useRef<MeshBasicMaterial>(null!);
  useLayoutEffect(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 112;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, 512, 112);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 62px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(text, 256, 78, 470);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    const surface = material.current;
    surface.map = texture;
    surface.needsUpdate = true;
    return () => texture.dispose();
  }, [background, text]);
  return (
    <mesh position={[x, 2.61, z]}>
      <planeGeometry args={[1.76, 0.385]} />
      <meshBasicMaterial ref={material} toneMapped={false} />
    </mesh>
  );
}

function elevator(open: boolean): Part[] {
  const parts: Part[] = [
    [-1, .036, 1.59, 1.62, .025, .25, '#1c60a0'],
    [-1, 2.34, -.1, 1.23, .035, 1.8, '#f8fafc'],
    [-1, 1.55, -1.735, 1.2, .94, .055, '#7eabbc'],
    [-1, 1.47, -1.88, 2, 2.94, 0.24, wall],
    [-1, 2.65, -0.2, 2, 0.58, 3.12, wall],
    [-1, 0.025, -0.16, 1.98, 0.05, 3.2, steel],
    [-1, 1, -1.7, 1.65, 0.065, 0.08, trim],
    [-1, 2.32, 1.37, 1.66, 0.1, 0.14, trim],
    [-1, 2.94, -0.26, 2, 0.06, 3.24, teal],
    [-0.12, 1.15, 1.45, 0.21, 0.49, 0.06, '#10213a'],
    [-0.12, 1.24, 1.49, .12, .12, .025, open ? '#55f9bb' : '#ffd173'],
    [-0.12, 1.05, 1.49, .12, .12, .025, '#c9ddfa'],
  ];
  for (const side of [-1, 1]) {
    const width = open ? 0.105 : 0.725;
    const center = -1 + side * (0.736 - width / 2);
    parts.push(
      [-1 + side * 0.87, 1.18, -0.2, 0.26, 2.36, 3.12, wall],
      [-1 + side * 0.78, 1.14, 1.37, 0.09, 2.28, 0.14, trim],
      [center, 1.16, 1.31, width, 2.22, 0.09, '#b4c9d3'],
      [center - side * (width / 2 - 0.025), 1.16, 1.36, 0.04, 2.22, 0.015, steel],
    );
  }
  return parts;
}

const stairs: Part[] = [[1, 2.61, 1.57, 1.82, 0.425, 0.09, trim]];
const rise = 0.18;
const run = 0.3;
for (let i = 0; i < 12; i++) {
  const top = (i + 1) * rise;
  const z = 1.65 - i * run;
  stairs.push([1, top / 2, z, 1.87, top, run, wall], [1, top, z + 0.11, 1.87, 0.022, 0.08, i===0||i===11?'#f7ba37':'#45596a']);
}
for (const x of [0.15, 1.85]) {
  for (const i of [0, 3, 6, 9, 11]) {
    stairs.push([x, (i + 1) * rise + 0.39, 1.65 - i * run, 0.048, 0.78, 0.048, trim]);
  }
  stairs.push([x, 6.5 * rise + 0.78, 0, 0.075, 0.075, 11 * Math.hypot(run, rise), teal, Math.atan2(rise, run)]);
}
const closedLift = elevator(false);
const openLift = elevator(true);

const signs:Record<string,string[]>={vi:['THANG MÁY','THANG BỘ'],en:['LIFT','STAIRS'],fr:['ASCENSEUR','ESCALIER'],es:['ASCENSOR','ESCALERAS'],hi:['लिफ़्ट','सीढ़ियाँ'],zh:['电梯','楼梯']};
export default function CoreModel({ locale='vi',floor, open, onChoose }: Props) {
  const [lift,steps]=signs[locale]??signs.en;
  const start=useRef<{id:number;x:number;y:number}|null>(null);
  return (
    <group>
      {onChoose && (['lift','stairs'] as const).map((kind,i)=>(
        <mesh key={kind} position={[i?1:-1,1.5,1.97]}
          onPointerDown={e=>{
            if(e.button!==0||e.distance>6)return;
            start.current={id:e.pointerId,x:e.clientX,y:e.clientY};e.stopPropagation();
          }}
          onPointerUp={e=>{
            const down=start.current;start.current=null;
            if(!down||down.id!==e.pointerId||e.distance>6||Math.hypot(e.clientX-down.x,e.clientY-down.y)>8)return;
            e.stopPropagation();onChoose(kind);
          }} onClick={e=>{if(e.distance<=6)e.stopPropagation();}}>
          <boxGeometry args={[1.99,3,.055]}/>
          <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false}/>
        </mesh>))}
      <group>
        <Parts parts={open ? openLift : closedLift} />
        <Sign x={-1} z={1.365} text={`↕  ${lift}   ${floor}`} background="#154a92" />
      </group>
      <group>
        <Parts parts={stairs} />
        <Sign x={1} z={1.62} text={`${floor===1?'↗':floor===3?'↘':'↕'}  ${steps}`} background={teal} />
      </group>
    </group>
  );
}
