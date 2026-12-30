import {useEffect,useRef,useState,type RefObject} from 'react';
import {Armchair,ArrowUpDown,Footprints,Trees} from 'lucide-react';
import {useI18n} from '@/lib/i18n';
import {buildOutdoorFurniture} from './clinic3d/furnitureSpec';
import type {LevelState} from './clinic3d/levels';

const words={
 vi:['Tầng','Thang máy','Thang bộ','Vườn','Sảnh khám','Sảnh đọc sách','Vườn trong nhà','Chọn tầng','Hủy','Ghế','Đang đi tới','Xe lăn dùng thang máy'],
 en:['Floor','Lift','Stairs','Garden','Clinics','Reading lounge','Indoor garden','Choose floor','Cancel','Seat','Heading to','Use the lift with a wheelchair'],
 fr:['Niveau','Ascenseur','Escalier','Jardin','Consultations','Salon de lecture','Jardin intérieur','Choisir le niveau','Annuler','Place','Direction','Fauteuil : utilisez l’ascenseur'],
 es:['Planta','Ascensor','Escaleras','Jardín','Consultas','Sala de lectura','Jardín interior','Elegir planta','Cancelar','Asiento','Destino','En silla de ruedas, use el ascensor'],
 hi:['मंज़िल','लिफ़्ट','सीढ़ियाँ','बगीचा','क्लिनिक','पठन कक्ष','इनडोर गार्डन','मंज़िल चुनें','रद्द करें','सीट','गंतव्य','व्हीलचेयर के लिए लिफ़्ट लें'],
 zh:['楼层','电梯','楼梯','花园','门诊','阅览厅','室内花园','选择楼层','取消','座位','前往','轮椅请使用电梯']
};
export function placeLabel(locale:keyof typeof words,near:number){const w=words[locale];return near===0?w[1]+' · '+w[2]:w[3]+' '+near;}
export function floorLabel(locale:keyof typeof words,n:number){return words[locale][0]+' '+n+' · '+words[locale][n+3];}
const benches=buildOutdoorFurniture().filter(o=>o.garden);
type Props=LevelState & {view:RefObject<HTMLDivElement|null>;wheelchair:boolean;moving:boolean;reduced:boolean;disabled:boolean};
export default function Transit({view,floor,near,wheelchair,moving,reduced,disabled}:Props){
 const {locale}=useI18n(), t=words[locale];
 const [stairs,choose]=useState(false), [ride,go]=useState(0);
 const dialog=useRef<HTMLDialogElement>(null);
 const usingStairs=stairs&&!wheelchair;
 const core=near===0&&!moving;
 useEffect(()=>{
   const el=view.current;
   function select(e:Event){
     const id=(e as CustomEvent<number>).detail;
     if(disabled||moving||ride||(wheelchair&&id===-1))return;
     if(id<=0)choose(id===-1);
     if(near!==Math.max(0,id)) el?.dispatchEvent(new CustomEvent('clinic-approach',{detail:Math.max(0,id)}));
     el?.focus({preventScroll:true});
   }
   el?.addEventListener('clinic-transit',select);
   return ()=>el?.removeEventListener('clinic-transit',select);
 },[view,near,disabled,moving,ride,wheelchair]);
 useEffect(()=>{
   if(!ride||!core||disabled)return;
   const el=view.current, modal=dialog.current;
   el?.dispatchEvent(new Event('clinic-stop-tour'));
   el?.dispatchEvent(new Event('clinic-pause'));
   modal?.showModal();
   const timer=setTimeout(()=>{
     el?.dispatchEvent(new CustomEvent('clinic-level',{detail:{level:ride,stairs:usingStairs}}));
     go(0);modal?.close();el?.focus({preventScroll:true});
   },reduced?100:usingStairs?2300:1200+Math.abs(ride-floor)*450);
   return ()=>{clearTimeout(timer);modal?.close();};
 },[ride,core,disabled,view,usingStairs,reduced,floor]);
 const btn='inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-xl border border-border-strong bg-surface px-2 font-bold text-ink disabled:opacity-50 aria-pressed:bg-primary aria-pressed:text-white';
 return <section data-level={floor} className="border-y border-border bg-canvas px-2 py-1 text-xs text-ink">
   <div className="flex flex-wrap items-center gap-1">
    <strong className="mr-auto py-1">{floorLabel(locale,floor)}</strong>
    {([0,-1,1,2] as const).map(id=>floor>1&&id>0?null:<button key={id} type="button" data-transit={id} className={btn} disabled={disabled||moving||(wheelchair&&id===-1)} aria-pressed={id>0?near===id:core&&usingStairs===(id===-1)} onClick={()=>view.current?.dispatchEvent(new CustomEvent('clinic-transit',{detail:id}))}>
      {id>0?<Trees size={16}/>:id===0?<ArrowUpDown size={16}/>:<Footprints size={16}/>}{id>0?t[3]+' '+id:t[1-id]}</button>)}
   </div>
   {wheelchair&&<p>{t[11]}</p>}
   {core&&<div className="mt-1 flex flex-wrap items-center gap-1" aria-live="polite"><span>{t[usingStairs?2:1]} · {t[7]}</span>
     {[1,2,3].map(n=><button type="button" data-to-level={n} key={n} className={btn} disabled={disabled||n===floor||(usingStairs&&Math.abs(n-floor)>1)} onClick={()=>go(n)}>{n} · {t[3+n]}</button>)}
   </div>}
   {floor===1&&near>0&&!moving&&!wheelchair&&<div className="flex gap-1 pt-1">{benches.filter(b=>b.garden===near).map((seat,i)=><button type="button" key={i} disabled={disabled} className={btn} data-garden-seat={i+1} onClick={()=>view.current?.dispatchEvent(new CustomEvent('clinic-seat',{detail:seat}))}><Armchair size={16}/>{t[9]} {i+1}</button>)}</div>}
   <dialog ref={dialog} onCancel={()=>go(0)} className="fixed inset-0 m-auto w-72 rounded-2xl bg-surface p-5 text-center text-ink backdrop:bg-black/70">
     {usingStairs?<Footprints size={32} className="mx-auto"/>:<ArrowUpDown size={32} className="mx-auto"/>}
     <p role="status" className="my-4 text-base font-bold">{t[10]} {floorLabel(locale,ride)}</p>
     <progress aria-label={t[10]} className="w-full accent-emerald-700"/>
     <button type="button" className={btn+' mt-4'} onClick={()=>go(0)}>{t[8]}</button>
   </dialog>
 </section>;
}
