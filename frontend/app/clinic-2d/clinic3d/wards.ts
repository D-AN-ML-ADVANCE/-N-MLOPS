// Virtual annexes; never send these codes to the queue or room-assignment APIs.
import {core} from './levels';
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
export const wards=spec.map(([kind,vi,en],i)=>({kind,vi,en,floor:i<8?2:3,code:(i<8?'B':'C')+'0'+(i%8+1),
  x:i%2?5:-5,z:4.5+5*Math.floor((i%8)/2),reserve:i<7,restricted:i>=8&&kind!=='garden'}));
export type Ward=typeof wards[number];
export const byCode=(code:string)=>wards.find(w=>w.code===code);
export function inside(floor:number,x:number,z:number){
  return wards.find(w=>w.floor===floor && Math.abs(x-core.x-w.x)<3 && Math.abs(z-core.z-w.z)<2.5)?.code??'';
}
// Swept step, widened jambs for chairs. Staff-only suites stop at the door.
export function wingStep(floor:number,point:{x:number;z:number},dx:number,dz:number){
 let x=point.x-core.x,z=point.z-core.z;
 const valid=(a:number,b:number)=>Math.abs(a)<=1.58 ? b>=2.45&&b<=21.45 : wards.some(w=>w.floor===floor&& !w.restricted && Math.sign(a)===Math.sign(w.x)&&Math.abs(a)<=5.85&&Math.abs(b-w.z)<(Math.abs(a)<2.55?.54:1.08));
 const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.08));
 for(let i=0;i<steps;i++){
   if(valid(x+dx/steps,z))x+=dx/steps;
   if(valid(x,z+dz/steps))z+=dz/steps;
 }
 return {x:x+core.x,z:z+core.z};
}
export const stopX=(w:Ward)=>Math.sign(w.x)*(w.restricted?-.65:3.15);
export function wingPath(start:{x:number;z:number},ward?:Ward){
 const from=wards.find(w=>Math.abs(start.z-core.z-w.z)<1.2 && Math.sign(start.x-core.x)===Math.sign(w.x));
 const z=core.z+(ward?.z??3.7);
 return [start,...(from&&Math.abs(start.x-core.x)>1.58?[{x:start.x,z:core.z+from.z}]:[]),
   {x:core.x,z:from&&Math.abs(start.x-core.x)>1.58?core.z+from.z:start.z},{x:core.x,z},
   ...(ward?[{x:core.x+stopX(ward),z}]:[])];
}
