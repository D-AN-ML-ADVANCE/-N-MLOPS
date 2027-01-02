// Only the mapped B rooms participate in dispatch. Reuse the existing consult model.
import {cloneSource} from '../../../lib/clinic-shared';
import {roomById} from '../../../lib/clinic2d-data';
import {planWalk} from './walkPlanner';
import {resolveMove,type AABB} from './sceneSpec';
import {core,stops} from './levels';
const spec=[
 ['consult','Nội tổng hợp','General medicine'],['consult','Tim mạch','Cardiology'],
 ['consult','Nhi khoa','Pediatrics'],['consult','Cơ xương khớp','Orthopedics'],
 ['lab','Lấy mẫu xét nghiệm','Sample collection'],['imaging','Siêu âm','Ultrasound'],
 ['rehab','Phục hồi chức năng','Rehabilitation'],['reading','Phòng đọc','Reading room'],
 ['meeting','Phòng họp giao ban','Briefing room'],['training','Phòng đào tạo','Training room'],
 ['office','Điều phối trực','Duty office'],['library','Thư viện y khoa','Medical library'],
 ['dorm','KTX bác sĩ nội trú A','Resident quarters A'],['dorm','KTX bác sĩ nội trú B','Resident quarters B'],
 ['plant','Kỹ thuật tòa nhà','Building services'],['garden','Vườn trong nhà','Indoor garden'],
];
export type Access='clinical'|'staff'|'public';
export const slab={x:1.4,z:4.3,w:58,d:37.8}; // world centre (0,-6.1), exactly the ground footprint
// Contiguous room banks, not narrow gaps between rear walls. Keep both
// east–west crossings clear of the 4 m lift core. Local slab centre is x=1.4.
export const aisles=[slab.x,slab.x-18.65,slab.x+18.65];
const rows=[6.825,11.475,16.125,20.775,-12,-7];
const amenities=[['reading','Góc đọc sách','Reading room'],['garden','Vườn nghỉ','Garden'],['info','Máy tra cứu','Information kiosk'],['rest','Phòng nghỉ','Rest room']];
const extras=[['consult','Phòng khám','Consultation'],['lab','Lấy mẫu','Sampling'],['imaging','Chẩn đoán hình ảnh','Imaging'],['rehab','Phục hồi chức năng','Rehabilitation']];
const internal=[['meeting','Giao ban','Briefing'],['training','Đào tạo','Training'],['plant','Kỹ thuật','Facilities'],['dorm','Khu lưu trú','Resident quarters']];
export const wards=[2,3].flatMap(floor=>Array.from({length:36},(_,i)=>{
 const aisle=aisles[Math.floor(i/12)],side=i%2?1:-1;
 const source=cloneSource.get('b'+String(i+1).padStart(2,'0'));
 const original=floor===2&&source?roomById(source):undefined;
 const [kind,vi,en]=original?['consult',original.nameVi,original.nameEn]:i<8?spec[(floor-2)*8+i]:i%8<4?amenities[i%4]:(floor===2?extras:internal)[i%4];
 const access:Access=['reading','garden','info','rest'].includes(kind)?'public':floor===2?'clinical':'staff';
 const code=(floor===2?'B':'C')+String(i+1).padStart(2,'0');
 return {kind,vi,en,floor,code,aisle,side,x:aisle+side*5,depth:i%12<8?4.65:5,z:rows[Math.floor(i%12/2)],access,reserve:access==='clinical',restricted:access==='staff'};
}));
export type Ward=typeof wards[number];
export const byCode=(code:string)=>wards.find(w=>w.code===code);
// Local bed centres in the 5 m room model. The renderer and camera scale by depth.
export const bedOffsets=(kind:string)=>kind==='dorm'?[-1.14,1.14]:kind==='imaging'?[1.2]:['rest','consult'].includes(kind)?[1.24]:[];
export const itemsFor=(w:Ward)=>['window',...bedOffsets(w.kind).map((_,i)=>i?'bed2':'bed'),...(['info','consult','office','rest'].includes(w.kind)?['computer']:[]),...(['reading','library'].includes(w.kind)?['book']:[])];
export function inside(floor:number,x:number,z:number){
 return wards.find(w=>w.floor===floor && Math.abs(x-core.x-w.x)<3 && Math.abs(z-core.z-w.z)<w.depth/2)?.code??'';
}
export const stopX=(w:Ward,enter=false)=>w.aisle+w.side*(enter?3.15:-.65);
// Four and three seats against the wall, leaving a 1.12 m clear entrance.
export const seats=[1.46,2.02,.9,-.67,-1.14,-1.61,-2.08];
export const seatWidth=.45;
export const solids:AABB[]=[];
function box(x:number,z:number,w:number,d:number,tag='structure'){
 solids.push({minX:core.x+x-w/2,maxX:core.x+x+w/2,minZ:core.z+z-d/2,maxZ:core.z+z+d/2,tag});
}
for(const side of [-1,1]){
 box(slab.x+side*slab.w/2,slab.z,.2,slab.d);box(slab.x,slab.z+side*slab.d/2,slab.w,.2);
}
box(0,0,4,4);
for(const w of wards.filter(w=>w.floor===2)){
 for(const end of [-1,1]){
  box(w.x,w.z+end*(w.depth/2-.05),6,.1);
  box(w.aisle+w.side*2.05,w.z+end*(w.depth/4+.5),.2,w.depth/2-1);
 }
 for(const dz of seats)box(w.aisle+w.side*1.69,w.z+dz,.54,seatWidth,'bench');
 box(w.aisle+w.side*7.125,w.z,1.75,w.depth);
 box(w.aisle+w.side*2,w.z,.14,2,'door'+w.code.slice(1));
}
const maps=new Map<string,AABB[]>();
function blockers(open:string){
 const key=open.slice(1);
 if(!maps.has(key))maps.set(key,solids.filter(b=>b.tag!=='door'+key));
 return maps.get(key)!;
}
export function wingStep(floor:number,point:{x:number;z:number},dx:number,dz:number,open=''){
 const boxes=blockers(byCode(open)?.floor===floor?open:'');
 const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.08));
 let p=point;
 for(let i=0;i<steps;i++)p=resolveMove(p,dx/steps,dz/steps,.34,boxes);
 return p;
}
export function wingPath(start:{x:number;z:number},ward?:Ward,open='',enter=false){
 const dest=ward?{x:core.x+stopX(ward,enter),z:core.z+ward.z}:stops[0];
 const boxes=blockers(open);
 const route=planWalk(start,dest,boxes,.4);
 return route.length?route:planWalk(start,dest,boxes,.33999);
}
