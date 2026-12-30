import {useRef} from 'react';
import {useFrame} from '@react-three/fiber';
import {Ray, type Mesh} from 'three';
import {CLINIC_ROOMS} from '@/lib/clinic2d-data';
import {interactive} from './furniture3d';
import {buildAllFurniture, type FurnitureObject} from './furnitureSpec';
import {hiddenByWall} from './lineOfSight';
import type {ClinicControls} from './controls';

const objects = buildAllFurniture(CLINIC_ROOMS).filter(item=>interactive.has(item.kind));
export default function Target({controlsRef,onTarget,hints}:{controlsRef:{current:ClinicControls|null};onTarget:(item:FurnitureObject|null)=>void;hints:boolean}) {
  const marker = useRef<Mesh>(null);
  const before = useRef<FurnitureObject|null|undefined>(undefined);
  useFrame(()=>{
    const pose=controlsRef.current?.getWalkPose();
    if(!pose || !marker.current) return;
    const yaw=pose.yawDeg*Math.PI/180;
    const sx=Math.sin(yaw), sz=-Math.cos(yaw);
    let best: FurnitureObject|null=null, score=Infinity;
    const ray=new Ray();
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
    marker.current.visible=!!best && hints;
    if(best) marker.current.position.set(best.cx,best.y0+best.h+.08,best.cz);
    if(best!==before.current){before.current=best;onTarget(best);}
  });
  return <mesh ref={marker} raycast={()=>{}} visible={false}>
    <octahedronGeometry args={[.095]}/><meshBasicMaterial color="#00ffd0" toneMapped={false}/>
  </mesh>;
}
