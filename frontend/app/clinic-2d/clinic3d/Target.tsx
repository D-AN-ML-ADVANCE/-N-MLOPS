import {useRef, useState} from 'react';
import {useFrame} from '@react-three/fiber';
import {Billboard, ScreenSizer} from '@react-three/drei';
import {Ray} from 'three';
import {CLINIC_ROOMS} from '@/lib/clinic2d-data';
import {interactive} from './furniture3d';
import {buildAllFurniture, type FurnitureObject} from './furnitureSpec';
import {hiddenByWall} from './lineOfSight';
import type {ClinicControls} from './controls';

function ignorePick() {}

const objects = buildAllFurniture(CLINIC_ROOMS).filter(item=>interactive.has(item.kind));
export default function Target({controlsRef,target,onTarget,hints}:{target:FurnitureObject|null;controlsRef:{current:ClinicControls|null};onTarget:(item:FurnitureObject|null)=>void;hints:boolean}) {
  const [ray] = useState(() => new Ray());
  const before = useRef<FurnitureObject|null|undefined>(undefined);
  useFrame(()=>{
    const pose=controlsRef.current?.getWalkPose();
    if(!pose) return;
    const yaw=pose.yawDeg*Math.PI/180;
    const sx=Math.sin(yaw), sz=-Math.cos(yaw);
    let best: FurnitureObject|null=null, score=Infinity;
    ray.origin.set(pose.pos.x,1.35,pose.pos.z);
    for(const item of objects){
      const x=item.cx-pose.pos.x,z=item.cz-pose.pos.z;
      if(Math.abs(x)>10 || Math.abs(z)>10) continue;
      const distance=Math.hypot(x,z), along=x*sx+z*sz;
      const range=item.kind==='ambulance'?4.5:item.kind==='calls'?10:['ticket','checkin'].includes(item.kind)?4.5:2.2;
      if(distance>range || along<.80*distance || distance<.1) continue;
      const cost=distance+8*(1-along/distance);
      if(cost>=score) continue;
      ray.direction.set(x,0,z).normalize();
      if(hiddenByWall(ray,distance)) continue;
      best=item;
      score=cost;
    }
    if(best!==before.current){before.current=best;onTarget(best);}
  });
  // Same target as the action button. No second picker or animation loop.
  // Keep depth testing: a hint must never reveal furniture behind a wall.
  if (!hints || !target) return null;
  return (
    <Billboard position={[target.cx, target.y0 + target.h + .12, target.cz]}>
      <ScreenSizer>
        <mesh raycast={ignorePick}>
          <ringGeometry args={[5, 10, 32]} />
          <meshBasicMaterial color="#06342e" toneMapped={false} fog={false} />
        </mesh>
        <mesh raycast={ignorePick}>
          <ringGeometry args={[6, 9, 32]} />
          <meshBasicMaterial color="#56ffcd" toneMapped={false} fog={false} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-2} />
        </mesh>
      </ScreenSizer>
    </Billboard>
  );
}
