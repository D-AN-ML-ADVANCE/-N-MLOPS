import {useEffect,useRef,useState,type RefObject} from 'react';
import {wards,byCode} from './clinic3d/wards';
import {X,ChevronRight,LockKeyhole,Armchair,ArrowUpDown,Footprints,Trees} from 'lucide-react';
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
const labels={
 vi:['Khám & dự phòng','Nội bộ & kỹ thuật','Sơ đồ tầng','Dự phòng · chỉ khi được phân công','Nội bộ · dừng trước cửa','Đi đến','Mỗi lần một tầng','Đang ở đây','Mô phỏng · không thay đổi phòng trên phiếu khám'],
 en:['Clinics & overflow','Staff & facilities','Floor directory','Overflow · assignment required','Staff only · stop outside','Go to','One floor at a time','You are here','Simulation · your assigned clinic stays the same'],
 fr:['Consultations & renfort','Personnel & technique','Annuaire','Sur affectation','Personnel · arrêt devant la porte','Aller','Un étage à la fois','Vous êtes ici','Simulation · affectation inchangée'],
 es:['Consultas y reserva','Personal y servicios','Directorio','Solo con asignación','Personal · parada exterior','Ir','Un piso a la vez','Está aquí','Simulación · consulta sin cambios'],
 hi:['क्लिनिक और अतिरिक्त कक्ष','कर्मचारी और रखरखाव','निर्देशिका','केवल आवंटन पर','केवल स्टाफ · बाहर रुकें','जाएँ','एक बार में एक मंज़िल','आप यहाँ हैं','सिमुलेशन · कक्ष नहीं बदला है'],
 zh:['专科与备用诊室','职工与设备','楼层索引','备用 · 需分配','仅员工 · 门口止步','前往','每次一层','当前位置','模拟 · 不改变分配的诊室']
};
export function chooseFloorLabel(locale:keyof typeof words){return words[locale][7];}
export function placeLabel(locale:keyof typeof words,near:number){const w=words[locale];return near===0?w[1]+' · '+w[2]:w[3]+' '+near;}
export function floorLabel(locale:keyof typeof words,n:number){return words[locale][0]+' '+n+' · '+(n===1?words[locale][4]:labels[locale][n-2]);}
const benches=buildOutdoorFurniture().filter(o=>o.garden);
type Props=LevelState & {targetRoom?:string;view:RefObject<HTMLDivElement|null>;wheelchair:boolean;moving:boolean;reduced:boolean;disabled:boolean};
export default function Transit({targetRoom,view,floor,near,zone,wheelchair,moving,reduced,disabled}:Props){
 const {locale}=useI18n(), t=words[locale];
 const [stairs,choose]=useState(false), [ride,go]=useState(0);
 const copy=labels[locale], picker=useRef<HTMLDialogElement>(null);
 const [opened,setOpened]=useState(false);
 const [destination,setDestination]=useState(0);
 const requested=useRef(0);
 const [blocked,setBlocked]=useState(false);
 const hints={vi:['Tự đi tới thang rồi chuyển tầng','Đã dừng. Chọn lại tầng để tiếp tục.','Chọn cách di chuyển'],en:['Walk to the lift or stairs and change floors automatically','Stopped. Choose a floor to try again.','Travel by'],fr:['Trajet automatique jusqu’au niveau choisi','Arrêt. Sélectionnez à nouveau un niveau.','Accès'],es:['Ruta automática hasta la planta elegida','Parada. Vuelva a elegir planta.','Acceso'],zh:['自动前往电梯或楼梯并换层','已停止，请重新选择楼层。','出行方式'],hi:['अपने आप चुनी मंज़िल तक जाएँ','रुक गए। मंज़िल फिर चुनें।','माध्यम']}[locale];
 const [selection,setSelection]=useState('');
 const active=byCode(zone);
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
   function direct(e:Event){
     if(disabled||ride||moving)return;
     choose(!wheelchair&&(e as CustomEvent<number>).detail===-1);
     setBlocked(false);
     el?.dispatchEvent(new Event('clinic-pause'));setOpened(true);picker.current?.showModal();
   }
   function landed(){
     const next=requested.current;
     requested.current=0;setDestination(0);
     if(next&&!disabled)go(next);
   }
   function cancel(e:Event){
     const status=(e as CustomEvent).detail;
     if(!requested.current||!['idle','blocked'].includes(status))return;
     queueMicrotask(()=>{if(requested.current){requested.current=0;setDestination(0);setBlocked(true);}});
   }
   function key(e:KeyboardEvent){
     if((e.code!=='KeyT'&&(near!==0||e.code!=='Enter'))||e.ctrlKey||e.altKey||e.metaKey||e.repeat||document.activeElement!==el)return;
     e.preventDefault();direct(new CustomEvent('clinic-use-core',{detail:0}));
   }
   el?.addEventListener('clinic-landed',landed);
   el?.addEventListener('clinic-transit',select);
   el?.addEventListener('clinic-use-core',direct);
   el?.addEventListener('clinic-status',cancel);
   el?.addEventListener('keydown',key);
   return ()=>{el?.removeEventListener('clinic-landed',landed);el?.removeEventListener('clinic-transit',select);el?.removeEventListener('clinic-use-core',direct);el?.removeEventListener('clinic-status',cancel);el?.removeEventListener('keydown',key);};
 },[view,near,disabled,moving,ride,wheelchair]);
 useEffect(()=>{
   if(disabled){requested.current=0;picker.current?.close();dialog.current?.close();}
 },[disabled]);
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
 function travel(n:number){
   picker.current?.close();
   if(core){go(n);return;}
   const el=view.current;
   if(!el||disabled||moving)return;
   el.focus({preventScroll:true});
   setDestination(n);requested.current=n;
   el.dispatchEvent(new CustomEvent('clinic-approach',{detail:0}));
 }
 const method=usingStairs?'stairs':'lift';
 function floors(expanded:boolean){return <div className={expanded?'grid gap-2':'flex flex-wrap gap-1'}>{[1,2,3].map(n=>{
   const locked=usingStairs&&Math.abs(n-floor)>1;
   return <button type="button" data-to-level={n} key={n} disabled={disabled||n===floor||locked} className={'flex min-h-11 flex-1 items-center gap-2 rounded-xl border px-2 py-1 text-left font-semibold '+(n===floor?'border-border bg-canvas text-ink-muted':'border-border-strong bg-surface text-ink enabled:hover:border-primary disabled:opacity-50')} onClick={e=>travel(Number(e.currentTarget.dataset.toLevel))}>
     <span className={'grid size-7 shrink-0 place-items-center rounded-lg font-bold '+(n===floor?'bg-emerald-700 text-white':'bg-slate-800 text-white')}>{n}</span>
     <span className="flex-1">{n===1?t[4]:copy[n-2]}{expanded&&<small className="block font-normal text-ink-muted">{n===floor?copy[7]:locked?copy[6]:n===2?'B01 – B36':n===3?'C01 – C36':'P001 – P706'}</small>}</span>
     {expanded&&n!==floor&&(locked?<LockKeyhole size={16}/>:<ChevronRight size={16}/>)}
   </button>})}</div>}
 const btn='inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-xl border border-border-strong bg-surface px-2 font-bold text-ink disabled:opacity-50 aria-pressed:bg-primary aria-pressed:text-white';
 return <section data-level={floor} className="border-y border-border bg-canvas px-2 py-1 text-xs text-ink">
   <div className="flex flex-wrap items-center gap-2 py-1">
     <strong className="flex-1 text-sm">{floorLabel(locale,floor)}</strong>
     {targetRoom && <button type="button" data-clone-target={targetRoom} className={btn} disabled={disabled||moving||!!ride||!!zone} onClick={()=>{
       if(floor!==2){ travel(2); return; }
       setSelection(targetRoom);
       view.current?.dispatchEvent(new CustomEvent('clinic-ward',{detail:targetRoom}));
       view.current?.focus({preventScroll:true});
     }}>{copy[5]} · {t[0]} 2 → {targetRoom}</button>}
     <button type="button" data-quick-floor aria-haspopup="dialog" aria-keyshortcuts="T" aria-label={t[7]} title={t[7]+' · T'} disabled={disabled||moving||!!ride} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-3 text-sm font-bold text-white disabled:opacity-60" onClick={()=>view.current?.dispatchEvent(new CustomEvent('clinic-use-core',{detail:0}))}><ArrowUpDown size={16}/>{t[7]}<kbd aria-hidden="true" className="hidden rounded border border-white/50 px-1 text-xs sm:inline">T</kbd></button>
   </div>
   {destination>0&&moving?<div className="flex items-center gap-2 border-t border-border py-1" role="status"><span className="flex-1">{t[10]} {t[usingStairs?2:1]} → <b>{floorLabel(locale,destination)}</b></span><button type="button" data-stop-transfer className={btn} onClick={()=>{requested.current=0;setDestination(0);view.current?.dispatchEvent(new Event('clinic-pause'))}}>{t[8]}</button></div>:null}
   {blocked&&<p role="status">{hints[1]}</p>}
   <div className="flex flex-wrap items-center gap-1">
    {([0,-1,1,2] as const).map(id=>floor>1&&id>0?null:<button key={id} type="button" data-transit={id} className={btn+' flex-1'} disabled={disabled||moving||(wheelchair&&id===-1)} aria-pressed={id>0?near===id:core&&usingStairs===(id===-1)} onClick={()=>view.current?.dispatchEvent(new CustomEvent('clinic-transit',{detail:id}))}>
      {id>0?<Trees size={16}/>:id===0?<ArrowUpDown size={16}/>:<Footprints size={16}/>}{id>0?t[3]+' '+id:t[1-id]}</button>)}
   </div>
   {wheelchair&&<p>{t[11]}</p>}
   {core&&!opened&&<div className="my-2 grid gap-2"><span className="font-semibold">{t[usingStairs?2:1]} · {t[7]} {usingStairs&&'· '+copy[6]}</span>{floors(false)}</div>}
   <dialog ref={picker} onKeyDown={e=>{e.stopPropagation();const n=Number(e.key);if(!e.repeat&&[1,2,3].includes(n)&&n!==floor&&(!usingStairs||Math.abs(n-floor)===1)){e.preventDefault();travel(n)}}} onClose={()=>setOpened(false)} data-floor-picker data-method={method} aria-label={t[7]} className="fixed inset-0 m-auto max-h-[92dvh] w-[min(94vw,410px)] overflow-y-auto rounded-2xl bg-surface p-4 text-sm text-ink backdrop:bg-slate-950/65">
    <header className="mb-3 flex items-center gap-2 text-lg font-bold">{t[7]} · {t[0]} {floor}<button type="button" className={btn+' ml-auto'} aria-label={t[8]} onClick={()=>picker.current?.close()}><X size={18}/></button></header>
    <div role="group" aria-label={hints[2]} className="mb-3 flex gap-1 rounded-xl bg-canvas p-1">
      {[false,true].map(stair=><button key={String(stair)} data-method-tab={stair?'stairs':'lift'} type="button" disabled={wheelchair&&stair} aria-pressed={stair===usingStairs} onClick={()=>choose(stair)} className={btn+' flex-1'}>{stair?<Footprints size={17}/>:<ArrowUpDown size={17}/>}{t[stair?2:1]}</button>)}
    </div>
    <p className="mb-2 text-xs leading-5 text-ink-muted">{wheelchair?t[11]:usingStairs?copy[6]:!core?hints[0]:floorLabel(locale,floor)}</p>
    {opened&&floors(true)}<p className="mt-3 text-xs text-ink-muted">{copy[8]}</p>
   </dialog>
   {floor>1&&<div className="mt-1 border-t border-border py-2">
    <label className="block font-semibold" htmlFor="wing-directory">{copy[2]} · {floor===2?'B01 – B36':'C01 – C36'}</label>
    <div className="my-1 flex gap-2"><select id="wing-directory" data-directory className="min-h-11 min-w-0 flex-1 rounded-xl border border-border-strong bg-surface px-2 text-sm text-ink" value={byCode(selection)?.floor===floor?selection:''} onChange={e=>setSelection(e.target.value)}>
     <option value="">{copy[2]}</option>{wards.filter(w=>w.floor===floor).map(w=><option key={w.code} value={w.code}>{w.code} · {locale==='vi'?w.vi:w.en}</option>)}
    </select><button type="button" data-go-ward disabled={disabled||(!moving&&byCode(selection)?.floor!==floor)} className={btn+' bg-emerald-700! text-white!'} onClick={()=>{
      view.current?.dispatchEvent(moving?new Event('clinic-pause'):new CustomEvent('clinic-ward',{detail:selection}));view.current?.focus({preventScroll:true});
    }}>{moving?t[8]:copy[5]}</button></div>
    <p role="status" className="text-ink-muted">{active&&<strong>{active.code} · {locale==='vi'?active.vi:active.en} · </strong>}{byCode(selection)?.floor===floor&&byCode(selection)?.restricted?copy[4]:byCode(selection)?.floor===floor&&byCode(selection)?.reserve?copy[3]:copy[8]}</p>
   </div>}
   {floor===1&&near>0&&!moving&&!wheelchair&&<div className="flex gap-1 pt-1">{benches.filter(b=>b.garden===near).map((seat,i)=><button type="button" key={i} disabled={disabled} className={btn} data-garden-seat={i+1} onClick={()=>view.current?.dispatchEvent(new CustomEvent('clinic-seat',{detail:seat}))}><Armchair size={16}/>{t[9]} {i+1}</button>)}</div>}
   <dialog ref={dialog} onKeyDown={e=>e.stopPropagation()} onCancel={()=>go(0)} className="fixed inset-0 m-auto w-72 rounded-2xl bg-surface p-5 text-center text-ink backdrop:bg-black/70">
     {usingStairs?<Footprints size={32} className="mx-auto"/>:<ArrowUpDown size={32} className="mx-auto"/>}
     <p role="status" className="my-4 text-base font-bold">{t[10]} {floorLabel(locale,ride)}</p>
     <progress aria-label={t[10]} className="w-full accent-emerald-700"/>
     <button type="button" className={btn+' mt-4'} onClick={()=>go(0)}>{t[8]}</button>
   </dialog>
 </section>;
}
