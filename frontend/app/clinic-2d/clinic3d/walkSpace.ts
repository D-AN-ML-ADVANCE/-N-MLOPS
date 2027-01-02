import {roomById} from '@/lib/clinic2d-data';
import {doorwayForRoom, toWorld, type AABB} from './sceneSpec';
import type {Vec2M} from './controls';

// The ER start is 34 cm from the outside face of P604. Keep planning
// and physical clearance identical, including at that narrow spawn.
export function walkRadius(wheelchair:boolean) { return wheelchair ? .34 : .30; }

export function arrivalYaw(id:string) {
  const room=roomById(id);
  if (!room) return null;
  if (['p203','p303','p404'].includes(id)) return 0;
  const {inward}=doorwayForRoom(room);
  return Math.atan2(inward.x,-inward.y)*180/Math.PI;
}

export function arrival(id:string) {
  const room=roomById(id);
  if (!room) return null;
  if(id==='p203') return toWorld(814,948);
  if(id==='p303') return toWorld(365,1006);
  if(id==='p404') return toWorld(635,980);
  const {center,inward}=doorwayForRoom(room);
  return {x:center.x-.8*inward.x,z:center.z-.8*inward.y};
}

// Only the walker's feet count. The door pad stops short of the wall plane (0.8 m).
export function checkpointRadius(id:string) {
  return ['p203','p303','p404'].includes(id) ? .85 : .55;
}
export function atCheckpoint(id:string,pos:Vec2M) {
  const goal=arrival(id);
  return !!goal && Math.hypot(pos.x-goal.x,pos.z-goal.z)<=checkpointRadius(id);
}

// Sweep a padded horizontal boom. When backed into a wall prefer first person.
export function boom(pos:Vec2M,x:number,z:number,boxes:AABB[],sitting:boolean) {
  let length=2.6;
  for(const b of boxes){
    if(sitting && pos.x>=b.minX && pos.x<=b.maxX && pos.z>=b.minZ && pos.z<=b.maxZ) continue;
    const ax=(b.minX-.14-pos.x)/(x||1e-10), bx=(b.maxX+.14-pos.x)/(x||1e-10);
    const az=(b.minZ-.14-pos.z)/(z||1e-10), bz=(b.maxZ+.14-pos.z)/(z||1e-10);
    const near=Math.max(0,Math.min(ax,bx),Math.min(az,bz));
    if(near<=Math.min(Math.max(ax,bx),Math.max(az,bz))) length=Math.min(length,near-.05);
  }
  return length<.85?0:length;
}
