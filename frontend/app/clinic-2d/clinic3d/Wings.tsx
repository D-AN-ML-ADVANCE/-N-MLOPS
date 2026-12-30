'use client';

import { useLayoutEffect, useMemo, useRef } from 'react';
import { CanvasTexture, Color, InstancedMesh, Matrix4, MeshBasicMaterial, SRGBColorSpace } from 'three';
import { wards } from './wards';

type Ward = (typeof wards)[number];
type Props = { floor: number; night: boolean; onRoom: (code: string) => void };
type Block = [x: number, y: number, z: number, width: number, height: number, depth: number, color: string];
const frame = '#345365', white = '#fafbf7', oak = '#c8915c';
const accent = (floor: number) => floor === 2 ? '#126590' : '#176751';

function Batch({ blocks, lit = false }: { blocks: Block[]; lit?: boolean }) {
  const ref = useRef<InstancedMesh>(null!);
  useLayoutEffect(() => {
    const mesh = ref.current, matrix = new Matrix4(), tint = new Color();
    blocks.forEach(([x, y, z, w, h, d, color], i) => {
      mesh.setMatrixAt(i, matrix.makeScale(w, h, d).setPosition(x, y, z));
      mesh.setColorAt(i, tint.set(color));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [blocks]);
  return <instancedMesh ref={ref} args={[undefined, undefined, blocks.length]} raycast={() => null} receiveShadow={!lit}>
    <boxGeometry />
    {lit ? <meshBasicMaterial toneMapped={false} /> : <meshStandardMaterial roughness={0.72} />}
  </instancedMesh>;
}

function furnish(kind: string, color: string, box: (...block: Block) => void) {
  function bench(z: number, length: number) {
    box(7.44, .42, z, .72, .84, length, white);
    box(7.4, .87, z, .85, .07, length + .06, oak);
    for (const offset of [-.28, .28]) box(7.06, .7, z + offset, .05, .04, .29, frame);
  }
  function seat(x: number, z: number) {
    box(x, .22, z, .13, .44, .13, frame);
    box(x, .47, z, .54, .1, .54, color);
    box(x - .24, .75, z, .07, .54, .54, color);
  }
  function bed(z: number) {
    box(7.14, .25, z, .85, .5, 1.95, frame);
    box(7.14, .6, z, 1, .2, 2.02, white);
    box(7.14, .77, z - .7, .76, .14, .38, '#e2edf1');
    box(7.14, .73, z + .36, 1.03, .1, 1.32, '#78b8b9');
  }
  switch (kind) {
    case 'dorm':
      bed(-1.14); bed(1.14); break;
    case 'imaging':
      bed(1.2);
      box(7.18, .44, -1.04, .76, .88, .84, white);
      box(7.18, .93, -1.04, .94, .1, .96, frame);
      box(7.46, 1.16, -1.04, .09, .42, .12, frame);
      box(7.46, 1.51, -1.04, .13, .69, .92, white);
      box(7.38, 1.51, -1.04, .04, .59, .82, '#192636');
      for (let i = 0; i < 7; i++) box(7.35, 1.68 - .06 * i, -1.04, .03, .05, .08 + .08 * i, i % 2 ? '#909ea2' : '#647581');
      break;
    case 'lab':
      bench(0, 4);
      for (let i = 0; i < 9; i++) {
        const z = i * .2 - 1.64;
        box(7.29, 1.06, z, .13, .31, .13, ['#85bfc9', '#dd8956', '#7db486'][i % 3]);
        box(7.29, 1.24, z, .09, .06, .09, white);
      }
      box(7.42, 1.18, 1, .53, .55, 1, frame);
      box(7.14, 1.2, 1, .04, .34, .69, '#a7ebe2');
      break;
    case 'rehab':
      for (const x of [6.62, 7.53]) {
        for (const z of [-1.45, 1.45]) box(x, .48, z, .08, .96, .08, frame);
        box(x, .99, 0, .09, .09, 3.5, oak);
      }
      box(7.08, .02, 0, 1.28, .04, 3.8, '#73aaba');
      break;
    case 'library': case 'reading':
      for (const z of [-1.75, -.45]) {
        box(7.62, 1.08, z, .45, 2.16, 1.28, oak);
        for (let row = 0; row < 5; row++) for (let i = 0; i < 9; i++) {
          box(7.34, .26 + row * .41, z + (i - 4) * .13, .18, .29 + .03 * (i % 3), .11,
            [frame, '#cc6a45', color, '#dfb354', white][(row + i) % 5]);
        }
      }
      bench(1.26, 1.75); seat(6.72, 1.26); break;
    case 'plant':
      for (const z of [-1.4, 0, 1.4]) {
        box(7.31, 1.11, z, 1, 2.22, 1.3, frame);
        box(6.79, 1.12, z, .05, 2, 1.2, '#8ba1a9');
        for (let i = 0; i < 8; i++) box(6.75, .4 + .09 * i, z, .04, .04, .9, frame);
        box(6.74, 1.75, z, .06, .15, .42, '#80e4a6');
      }
      break;
    case 'garden':
      box(7.21, .28, 0, 1.05, .56, 4.16, oak);
      box(7.21, .57, 0, .91, .05, 4, '#614631');
      for (let i = 0; i < 7; i++) {
        const z = (i - 3) * .56, h = .49 + (i % 3) * .29;
        box(7.2, .59 + h / 2, z, .07, h, .07, '#54733b');
        box(7.2, .59 + h, z, .55, .62, .52, i % 2 ? '#468455' : '#79aa56');
        box(7.1, .98 + h, z, .33, .23, .35, '#96bf63');
      }
      break;
    case 'meeting': case 'training':
      box(7.38, .77, 0, .79, .09, 3.7, oak);
      for (const z of [-1.4, 1.4]) box(7.38, .37, z, .51, .74, .1, frame);
      for (const z of [-1.26, 0, 1.26]) seat(6.72, z);
      box(5, 1.56, 2.35, 2.75, 1.42, .08, frame);
      box(5, 1.56, 2.3, 2.61, 1.28, .03, white);
      break;
    default:
      bench(-1.1, 1.9); seat(6.72, -1.1);
      box(7.53, 1.06, -1.1, .1, .32, .12, frame);
      box(7.5, 1.35, -1.1, .09, .53, .91, frame);
      box(7.44, 1.35, -1.1, .04, .45, .82, '#93d4df');
      if (kind === 'consult') bed(1.24);
      else bench(1.2, 1.9);
  }
}

function layout(rooms: Ward[], floor: number, night: boolean) {
  const solid: Block[] = [], lit: Block[] = [];
  const color = accent(floor), wall = floor === 2 ? '#e2eef2' : '#eff1e4';
  const lamp = night ? '#ffe7c2' : '#fffefa';
  solid.push([0, -.05, 12, 16, .1, 20, '#d8e3e1'], [0, 3.1, 12, 16, .1, 20, white],
    [0, 1.525, 21.95, 16, 3.05, .1, wall], [0, 1.65, 21.86, 2.4, 2.1, .07, color]);
  lit.push([0, 1.65, 21.8, .31, 1.33, .06, lamp], [0, 1.65, 21.79, 1.33, .31, .06, lamp]);
  for (const side of [-1, 1]) {
    solid.push([side * 7.95, 1.525, 12, .1, 3.05, 19.8, wall], [side * 1.27, .003, 12, .08, .006, 20, color]);
    for (const z of [2.05, 7, 12, 17]) solid.push([side * 5, 1.525, z, 6, 3.05, .1, wall]);
  }
  for (const room of rooms) {
    const s = Math.sign(room.x), z = room.z;
    function box(x: number, y: number, dz: number, w: number, h: number, d: number, tint: string) {
      solid.push([s * x, y, z + dz, w, h, d, tint]);
    }
    box(5, .002, 0, 5.8, .004, 4.9, floor === 2 ? '#c5dde3' : '#ead8bf');
    for (const end of [-1, 1]) {
      box(2.07, 1.525, end * 1.8, .10, 3.05, 1.4, wall);
      box(2.095, 1.17, end * 1.05, .19, 2.34, .1, color);
      box(2.02, .12, end * 1.8, .04, .24, 1.4, frame);
      box(2.02, 1.01, end * 1.8, .04, .11, 1.4, oak);
    }
    if(room.restricted){
      box(2.09,1.16,0,.09,2.32,2.02,frame);
      for (const offset of [-.49,.49]) box(2.03,1.16,offset,.06,2.24,.94,'#95aeb6');
      box(1.96,1.12,.32,.1,.28,.17,'#a12535');
    }
    box(2.06, 2.695, 0, .12, .71, 2.2, wall);
    box(2.04, 2.65, 0, .22, .62, 3.08, frame);
    box(7.86, 1.89, 0, .07, 1.57, 3.84, frame);
    for (const offset of [-1.24, 0, 1.24]) lit.push([s * 7.81, 1.89, z + offset, .04, 1.43, 1.18, night ? '#223859' : '#b9e3ed']);
    lit.push([s * 5, 3.02, z, 2.7, .06, .35, lamp], [s * .84, 3.02, z, .2, .06, 3.6, lamp]);
    furnish(room.kind, color, box);
  }
  return { solid, lit };
}

function Sign({ room, onRoom }: { room: Ward; onRoom: Props['onRoom'] }) {
  const material = useRef<MeshBasicMaterial>(null!);
  const side = Math.sign(room.x);
  useLayoutEffect(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200; canvas.height = 224;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = accent(room.floor); ctx.fillRect(0, 0, 1200, 224);
    ctx.fillStyle = white; ctx.fillRect(0, 0, 286, 224);
    ctx.textAlign = 'center'; ctx.font = 'bold 100px sans-serif';
    ctx.fillStyle = accent(room.floor); ctx.fillText(room.code, 143, 146, 258);
    ctx.fillStyle = white; ctx.font = 'bold 87px sans-serif'; ctx.fillText(room.vi, 743, 105, 867);
    ctx.font = '58px sans-serif'; ctx.fillText(room.en, 743, 184, 867);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace; texture.anisotropy = 4;
    material.current.map = texture; material.current.needsUpdate = true;
    return () => texture.dispose();
  }, [room]);
  return <mesh position={[side * 1.92, 2.65, room.z]} rotation={[0, -side * Math.PI / 2, 0]}
    onClick={event => { event.stopPropagation(); onRoom(room.code); }}>
    <planeGeometry args={[3, .56]} />
    <meshBasicMaterial ref={material} toneMapped={false} />
  </mesh>;
}

export default function Wings({ floor, night, onRoom }: Props) {
  const rooms = useMemo(() => wards.filter(room => room.floor === floor), [floor]);
  const { solid, lit } = useMemo(() => layout(rooms, floor, night), [rooms, floor, night]);
  return <group>
    <Batch blocks={solid} /><Batch blocks={lit} lit />
    {rooms.map(room => <Sign key={room.code} room={room} onRoom={onRoom} />)}
    {[7, 17].map(z => <pointLight key={z} position={[0, 2.78, z]} distance={10} intensity={night ? 16 : 10} color="#fff1db" />)}
  </group>;
}
