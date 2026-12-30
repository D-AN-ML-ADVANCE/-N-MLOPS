import {useRef} from 'react';
import {useFrame} from '@react-three/fiber';
import {Matrix4,type InstancedMesh} from 'three';

// Ground floor only. Broad automatic bays at the front and rear, as well
// as both wings. Lift each pair above head height before the walker crosses.
const panels=([true,false] as const).flatMap(horizontal=>[-1,1].flatMap(side=>{
  const n=horizontal?20:14, span=(horizontal?58:37.8)/n;
  return Array.from({length:n},(_,i)=>{
    const u=(i+.5-n/2)*span;
    return {horizontal,x:horizontal?u:29*side,z:-6.1+(horizontal?18.9*side:u),span};
  });
}));
const mat=new Matrix4();
export default function Glass({shield,night,walk,reduced}:{shield:boolean;night:boolean;walk:boolean;reduced:boolean}){
  const panes=useRef<InstancedMesh>(null), frames=useRef<InstancedMesh>(null), tape=useRef<InstancedMesh>(null);
  const state=useRef<number[]>([]);
  useFrame(({camera,invalidate},dt)=>{
    const glass=panes.current, trim=frames.current, stripe=tape.current;
    if(!glass||!trim||!stripe)return;
    const player=walk?camera.userData.walker:null;
    let dirty=false,active=false;
    panels.forEach(({x,z,horizontal,span},i)=>{
      const across=player?Math.abs(horizontal?player.z-z:player.x-x):Infinity;
      const along=player?Math.abs(horizontal?player.x-x:player.z-z):Infinity;
      const open=across<(shield?2.25:3.2) && along<span/2+.85;
      const goal=open?1:0, prev=state.current[i];
      if(prev===goal)return;
      // Never let a lagging animation occlude the person walking through.
      const t=reduced||prev===undefined||(open&&across<1.15)?goal:
        open?Math.min(1,prev+dt*7):Math.max(0,prev-dt*2);
      state.current[i]=t;
      active ||= t!==goal; dirty=true;
      const put=(mesh:InstancedMesh,j:number,u:number,y:number,w:number,h:number,d:number)=>{
        mat.makeScale(horizontal?w:d,h,horizontal?d:w).setPosition(x+(horizontal?u:0),y,z+(horizontal?0:u));
        mesh.setMatrixAt(j,mat);
      };
      const lift=3.15*t;
      put(glass,i,0,(5.1+lift)/2,span,5.1-lift,.03);
      put(trim,2*i,-span/2,(5.1+lift)/2,.052,5.1-lift,.062);
      put(trim,2*i+1,0,lift+.05,span,.1,.07);
      put(stripe,i,0,lift+1.06,span-.12,.085,.056);
    });
    if(dirty)for(const mesh of [glass,trim,stripe])mesh.instanceMatrix.needsUpdate=true;
    if(active)invalidate();
  });
  const count=panels.length;
  return <group name="Weather doors">
    <instancedMesh ref={panes} args={[undefined,undefined,count]} frustumCulled={false} raycast={()=>null}>
      <boxGeometry/><meshStandardMaterial color={night?'#629fc1':'#72c9dc'} transparent opacity={shield?.42:.18} roughness={.14} depthWrite={false}/>
    </instancedMesh>
    <instancedMesh ref={frames} args={[undefined,undefined,count*2]} frustumCulled={false} raycast={()=>null}>
      <boxGeometry/><meshStandardMaterial color="#395c70"/>
    </instancedMesh>
    <instancedMesh ref={tape} args={[undefined,undefined,count]} frustumCulled={false} raycast={()=>null}>
      <boxGeometry/><meshBasicMaterial color={shield?'#f6b54d':'#36afad'}/>
    </instancedMesh>
  </group>;
}
