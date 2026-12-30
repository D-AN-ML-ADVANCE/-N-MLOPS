'use client';

import { useLayoutEffect, useMemo, useRef } from 'react';
import { CanvasTexture, Color, InstancedMesh, Matrix4, MeshBasicMaterial, SRGBColorSpace } from 'three';
import { wards, seats, seatWidth, bedOffsets, aisles, slab, itemsFor, byCode } from './wards';

type Ward = (typeof wards)[number];
type Props = { onSeat:(code:string, number:number)=>void; zone:string; values:Record<string,boolean>; onItem:(id:string)=>void; floor: number; night: boolean; onRoom: (code: string) => void };
type Block = [x: number, y: number, z: number, width: number, height: number, depth: number, color: string];
const frame = '#345365', white = '#fafbf7', oak = '#c8915c';
const accent = (floor: number) => floor === 2 ? '#126590' : '#176751';

function Batch({ blocks, lit = false, chairs, pick }: { blocks: Block[]; lit?: boolean; chairs?: {room:Ward; number:number}[]; pick?:Props['onSeat'] }) {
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
  return <instancedMesh ref={ref} args={[undefined, undefined, blocks.length]} raycast={chairs ? InstancedMesh.prototype.raycast : () => null} receiveShadow={!lit}
    onClick={chairs ? event => {
      if (event.instanceId === undefined || event.delta > 5) return;
      const seat = chairs[event.instanceId];
      if (!seat || event.distance > 4.5) return;
      event.stopPropagation();
      pick?.(seat.room.code, seat.number);
    } : undefined}>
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
  for (const z of bedOffsets(kind)) bed(z);
  switch (kind) {
    case 'dorm':
      break;
    case 'imaging':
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
      if (!bedOffsets(kind).length) bench(1.2, 1.9);
  }
}

function layout(rooms: Ward[], floor: number, night: boolean) {
  const solid: Block[] = [], lit: Block[] = [], chairs: Block[] = [];
  const targets: {room:Ward;number:number}[] = [];
  const color = accent(floor), wall = floor === 2 ? '#e2eef2' : '#eff1e4';
  const tealSeat=night?'#438d94':'#167877';
  const lamp = night ? '#ffe7c2' : '#fffefa';
  const {x,z:cz,w,d}=slab;
  solid.push([x,-.05,cz,w,.1,d,'#d8e3e1'],[x,3.1,cz,w,.1,d,white]);
  for(const side of [-1,1])solid.push([x+side*w/2,1.525,cz,.2,3.05,d,wall],[x,1.525,cz+side*d/2,w,3.05,.2,wall]);
  for(const aisle of aisles)for(const dir of [-1,1]){
    solid.push([aisle+dir*1.27,.003,cz,.08,.006,d,color]);
    for(const z of [-9,13])lit.push([aisle,3,z,.26,.05,6,lamp]);
  }
  for(const z of [-3.25,3.25]){
    solid.push([x,.005,z,w-.3,.006,.13,color]);
    for(const dx of [-12,0,12])lit.push([x+dx,3,z,4,.05,.26,lamp]);
  }
  for (const room of rooms) {
    const s = room.side, z = room.z;
    function box(x: number, y: number, dz: number, w: number, h: number, d: number, tint: string) {
      solid.push([room.aisle+s * x, y, z + dz*room.depth/5, w, h, d*room.depth/5, tint]);
    }
    box(5, .002, 0, 5.8, .004, 4.9, floor === 2 ? '#c5dde3' : '#ead8bf');
    for (const end of [-1, 1]) {
      box(2.07, 1.525, end * (1.25+2.5/room.depth), .10, 3.05, 2.5-5/room.depth, wall);
      box(2.095, 1.17, end * 1.05*5/room.depth, .19, 2.34, .1, color);
      box(2.02, .12, end * 1.8, .04, .24, 1.4, frame);
      box(2.02, 1.01, end * 1.8, .04, .11, 1.4, oak);
    }
    for(const dz of [-2.45,2.45])box(5,1.525,dz,6,3.05,.1,wall);
    box(7.95,1.525,0,.1,3.05,5,wall);
    box(2.06, 2.695, 0, .12, .71, 2.2, wall);
    box(2.04, 2.65, 0, .22, .62, 3.08, frame);
    box(7.86, 1.89, 0, .07, 1.57, 3.84, frame);
    for (const offset of [-1.24, 0, 1.24]) lit.push([room.aisle+s * 7.81, 1.89, z + offset*room.depth/5, .04, 1.43, 1.18*room.depth/5, night ? '#223859' : '#b9e3ed']);
    lit.push([room.aisle+s * 5, 3.02, z, 2.7, .06, .35, lamp], [room.aisle+s * .84, 3.02, z, .2, .06, 3.6, lamp]);
    for(const [i,seat] of seats.entries()){
      // Keep each visible part pickable without enabling raycasts on the entire building.
      const width=seatWidth-.015;
      function part(x:number,y:number,w:number,h:number,d:number,tint:string){
        chairs.push([room.aisle+s*x,y,z+seat,w,h,d,tint]);
        targets.push({room,number:i+1});
      }
      part(1.7,.23,.14,.46,.34*room.depth/5,frame);
      part(1.69,.49,.52,.1,width,tealSeat);
      part(1.89,.78,.09,.54,width,tealSeat);
    }
    furnish(room.kind, color, box);
  }
  return { solid, lit, chairs, targets };
}

function Sign({ room, onRoom }: { room: Ward; onRoom: Props['onRoom'] }) {
  const material = useRef<MeshBasicMaterial>(null!);
  const side = room.side;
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
  return <mesh position={[room.aisle+side * 1.92, 2.65, room.z]} rotation={[0, -side * Math.PI / 2, 0]}
    onClick={event => { event.stopPropagation(); onRoom(room.code); }}>
    <planeGeometry args={[3, .56]} />
    <meshBasicMaterial ref={material} toneMapped={false} />
  </mesh>;
}

export default function Wings({ floor, night, onRoom, zone, values, onItem, onSeat }: Props) {
  const rooms = useMemo(() => wards.filter(room => room.floor === floor), [floor]);
  const { solid, lit, chairs, targets } = useMemo(() => layout(rooms, floor, night), [rooms, floor, night]);
  const current=byCode(zone);
  return <group>
    {current && <group position={[current.aisle,0,current.z]} scale={[current.side,1,current.depth/5]}>
      {itemsFor(current).map(id=>{
        const [x,y,z,w,h,d,color]=id==='window'?[7.74,1.89,0,.05,1.5,3.8,'#25516a'] as const:id.startsWith('bed')?[7.12,.78,bedOffsets(current.kind)[id==='bed2'?1:0],1.26,.15,2,'#88d7cf'] as const:id==='book'?[7.05,1.05,-1,.42,.18,.6,'#de993e'] as const:[7.39,1.35,-1.1,.05,.48,.86,'#116268'] as const;
        return <mesh key={id} position={[x,y,z]} onClick={e=>{e.stopPropagation();onItem(id)}}><boxGeometry args={[w,h,d]}/><meshBasicMaterial color={values[id]&&id!=='window'?'#fff3ca':color} transparent opacity={id==='window'&&!values[id]?0.06:1}/></mesh>;
      })}
    </group>}
    <Batch blocks={chairs} chairs={targets} pick={onSeat} />
    <Batch blocks={solid} /><Batch blocks={lit} lit />
    {rooms.map(room => <Sign key={room.code} room={room} onRoom={onRoom} />)}
    {[7, 17].map(z => <pointLight key={z} position={[0, 2.78, z]} distance={10} intensity={night ? 16 : 10} color="#fff1db" />)}
  </group>;
}
