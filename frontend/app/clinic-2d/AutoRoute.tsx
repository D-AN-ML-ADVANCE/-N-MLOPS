import {useCallback,useEffect,useLayoutEffect,useRef,useState,type RefObject} from 'react';
import type {sampleCatalog} from './sampleCatalog';
import {BookOpen,ChevronUp,Route,Square,Navigation} from 'lucide-react';
import {useI18n} from '@/lib/i18n';
import {roomById} from '@/lib/clinic2d-data';
import {roomNameFor} from '@/lib/clinic2d-i18n';

const text={
  vi:['Auto mẫu','Auto theo vé','Dừng Auto','Chờ chỉ định tiếp theo','Xác nhận đổi phòng','Đã hoàn tất','Chưa có phòng trên bản đồ','Đang chờ phân phòng','Đã dừng'],
  en:['Auto sample','Follow my visit','Stop Auto','Waiting for the next instruction','Confirm room change','Finished','Room not mapped','Waiting for assignment','Stopped'],
  fr:['Démo auto','Suivre ma visite','Arrêter','En attente de la suite','Confirmer le changement','Terminé','Salle hors plan','En attente de salle','Arrêté'],
  es:['Demo auto','Seguir mi visita','Detener','Esperando indicaciones','Confirmar cambio','Fin','Sala sin mapa','Esperando sala','En pausa'],
  hi:['ऑटो नमूना','मेरी यात्रा','रोकें','अगले निर्देश की प्रतीक्षा','कमरा बदलें','पूरा हुआ','कमरा नक्शे पर नहीं','कमरे की प्रतीक्षा','रुका'],
  zh:['自动演示','跟随就诊','停止','等待下一步指示','确认换诊室','已完成','无对应房间','等待分配','已停止'],
};
type Visit={id:number;token:number;refreshing?:boolean;room:string|null;status:string};
type Run={index:number;token?:number;id:number|null;room:string;kind:string;phase:'start'|'moving'|'wait'|'confirm'|'pending'};
type Props={view:RefObject<HTMLDivElement|null>;ready:boolean;walk:boolean;selected:string;visit?:Visit;catalog:ReturnType<typeof sampleCatalog>;title:string;steps:readonly {roomId:string;note?:string}[];go:(id:string,index:number)=>void};
// A waiting area is a navigation suggestion, never a clinical assignment.
function kind(visit?:Visit){
  if(visit?.status==='care'||visit?.status==='pharmacy') return visit.status;
  if(!visit?.room && visit?.status==='waiting') return 'lounge';
  if(!visit?.room && visit?.status==='awaiting_assignment') return 'desk';
  return 'clinic';
}
function destination(visit?:Visit){
  if(kind(visit)==='desk') return 'p203';
  if(kind(visit)==='lounge') return 'p303';
  return visit?.room?.trim().toLowerCase()??'';
}
const guidance={
  vi:['Gặp lễ tân để phân phòng','Chờ gọi số tại sảnh','Chờ bên ngoài đến khi được gọi','Đã gọi số · đến cửa phòng','Đang khám · chờ chỉ định','Làm theo chỉ định · chờ trả kết quả','Nhận thuốc theo đơn · chờ xác nhận','Quay lại bác sĩ đọc kết quả'],
  en:['Ask reception for a room','Wait in the lounge','Wait outside until called','Called · go to the door','Consultation in progress','Follow the order · wait for results','Collect prescription · await confirmation','Return for results review'],
  fr:['Demander une salle à l’accueil','Attendre dans le hall','Attendre devant la salle','Appel · aller à la porte','Consultation en cours','Attendre les résultats','Retrait des médicaments à confirmer','Revoir le médecin'],
  es:['Solicite sala en recepción','Espere en el vestíbulo','Espere fuera hasta el llamado','Acuda a la puerta','Consulta en curso','Espere los resultados','Retire la medicación y espere confirmación','Volver para revisar resultados'],
  hi:['स्वागत पर कमरा पूछें','प्रतीक्षालय में रुकें','बुलाने तक बाहर रुकें','दरवाज़े पर जाएँ','परामर्श जारी है','रिपोर्ट की प्रतीक्षा करें','दवा लेकर पुष्टि की प्रतीक्षा करें','रिपोर्ट लेकर डॉक्टर के पास लौटें'],
  zh:['请到接待处安排诊室','在大厅候诊','请在门外等候叫号','已叫号，请到门口','正在就诊','按医嘱检查，等待结果','凭处方取药并等候确认','返回诊室查看结果'],
};

// Only the verified visit supplies live stops. The example never advances a real visit.
export default function AutoRoute(props:Props){
  const {locale}=useI18n();
  const w=text[locale];
  const {view,ready,walk,selected,visit,steps}=props;
  const [run,setRun]=useState<Run|null>(null);
  const [notice,setNotice]=useState(0);
  const [details,setDetails]=useState(false);
  const {catalog,title}=props;
  const active=useRef<Run|null>(null);
  const latest=useRef(props);
  useLayoutEffect(()=>{latest.current=props;});
  const dest=destination(visit);
  const messages=guidance[locale];
  const instruction=kind(visit)==='desk'?0:kind(visit)==='lounge'?1:visit?.status==='waiting'?2:visit?.status==='called'?3:visit?.status==='consulting'?4:visit?.status==='care'?5:visit?.status==='pharmacy'?6:-1;
  const reviewing=run?.id===null && run.room!=='p303' && run.index>0 && steps.slice(0,run.index).some(s=>s.roomId===run.room);
  function update(value:Run|null){active.current=value;setRun(value);}
  const stop=useCallback((message=8)=>{
    if(!active.current) return;
    update(null);setNotice(message);
    view.current?.dispatchEvent(new Event('clinic-pause'));
  },[view]);
  const begin=useCallback((next:Run)=>{
    if(!roomById(next.room)) return stop(6);
    update(null);
    view.current?.dispatchEvent(new Event('clinic-pause'));
    latest.current.go(next.room,next.index);
    setNotice(0);setDetails(false);
    update({...next,phase:'start'});
  },[view,stop]);
  useEffect(()=>{
    const el=view.current;
    function status(e:Event){
      const current=active.current;
      if(!current) return;
      const s=(e as CustomEvent).detail;
      if(s==='walking' && current.phase==='start') update({...current,phase:'moving'});
      else if(s==='arrived' && current.phase==='moving') update({...current,phase:'wait'});
      else if(s==='idle' && current.id && destination(latest.current.visit)!==current.room) return;
      else if(current.phase!=='confirm' && (s==='idle'||s==='blocked'||s==='seated'||s==='walking')) stop();
    }
    function cancel(){stop();}
    function keys(e:KeyboardEvent){
      if(!active.current || e.ctrlKey || e.altKey || e.metaKey) return;
      if(['Escape','KeyW','KeyS','KeyA','KeyD','KeyQ','KeyE','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)) stop();
    }
    function moved(e:Event){
      const current=active.current;
      const detail=(e as CustomEvent).detail;
      if(current?.id && current.kind==='clinic' && detail?.visit===current.id && typeof detail.target==='string'){
        update({...current,phase:'confirm'});
        el?.dispatchEvent(new Event('clinic-pause'));
      }
    }
    el?.addEventListener('clinic-stop-tour',cancel);
    el?.addEventListener('clinic-status',status);
    window.addEventListener('ql:room-moved',moved,true);
    window.addEventListener('keydown',keys,true);
    window.addEventListener('blur',cancel);
    window.addEventListener('offline',cancel);
    document.addEventListener('visibilitychange',cancel);
    return ()=>{
      el?.removeEventListener('clinic-stop-tour',cancel);
      el?.removeEventListener('clinic-status',status);
      window.removeEventListener('ql:room-moved',moved,true);
      window.removeEventListener('keydown',keys,true);
      window.removeEventListener('blur',cancel);
      window.removeEventListener('offline',cancel);
      document.removeEventListener('visibilitychange',cancel);
    };
  },[view,ready,stop]);
  useEffect(()=>{
    if(!run) return;
    const timer=window.setTimeout(()=>{
      if(active.current!==run) return;
      if(!ready || !walk || selected!==run.room || document.hidden) return stop();
      if(run.id!==null){
        if(visit?.id!==run.id || visit.token!==run.token) return stop();
        if(visit.refreshing && run.phase==='confirm') return;
        if(visit.status==='finished') return stop(5);
        if(!dest) return stop(7);
        // During reassignment do not send someone already at a clinic back to reception.
        if(kind(visit)==='desk' && run.kind==='clinic'){
          if(run.phase!=='pending'){
            update({...run,phase:'pending'});
            view.current?.dispatchEvent(new Event('clinic-pause'));
          }
          return;
        }
        if(!roomById(dest)) return stop(6);
        if(run.phase==='confirm' && kind(visit)==='clinic') return;
        if(run.phase==='pending' && dest===run.room) return begin({...run,kind:kind(visit)});
        if(dest!==run.room || run.kind!==kind(visit)){
          if(run.kind==='clinic' && kind(visit)==='clinic') {
            update({...run,phase:'confirm'});
            view.current?.dispatchEvent(new Event('clinic-pause'));
          } else begin({...run,room:dest,kind:kind(visit)});
          return;
        }
      }
      if(run.phase==='start'){
        view.current?.dispatchEvent(new Event('clinic-autostart'));
        if(active.current===run) stop();
      } else if(run.phase==='wait' && run.id===null){
        const index=run.index+1;
        if(!steps[index]) return stop(5);
        begin({...run,index,room:steps[index].roomId});
      }
    },run.phase==='wait' && run.id===null ? 2300 : run.phase==='start'?120:0);
    return ()=>clearTimeout(timer);
  },[run,ready,selected,walk,dest,visit,steps,view,begin,stop]);
  const room=run && roomById(run.room);
  const button='inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold disabled:opacity-50';
  return <div data-automation={run?.phase??'off'} className="flex flex-wrap items-center gap-2 bg-surface px-2 py-1 text-xs text-ink">
    {run ? <>
      <button data-stop-auto type="button" className={button+' bg-red-700 text-white'} onClick={()=>stop()}><Square size={14}/>{w[2]}</button>
      <span role="status" className="min-w-0 flex-1 font-semibold">{run.id===null?w[0]+' '+(run.index+1)+'/'+steps.length:w[1]} · {run.phase==='pending'?w[7]:room && room.code+' '+roomNameFor(room,locale)}{reviewing?' · '+messages[7]:''}{run.id!==null && run.phase!=='pending' && run.phase!=='confirm' && instruction>=0?' · '+messages[instruction]:''}</span>
      {run.phase==='confirm' && visit?.id===run.id && visit.token===run.token && kind(visit)==='clinic' && roomById(dest) && <button data-confirm-room type="button" className={button+' bg-primary text-white'} onClick={()=>begin({...run,room:dest,kind:kind(visit)})}>{dest===run.room?w[1]:w[4]} → {dest.toUpperCase()}</button>}
    </> : <>
      {visit && visit.status!=='finished' && (roomById(dest)?<button type="button" data-auto-patient disabled={!ready} className={button+' bg-primary text-white'} onClick={()=>begin({id:visit.id,token:visit.token,index:0,room:dest,kind:kind(visit),phase:'start'})}><Navigation size={16}/>{w[1]} · {dest.toUpperCase()}{!visit.room && instruction>=0?' · '+messages[instruction]:''}</button>:<span>{dest?w[6]:w[7]}</span>)}
      <button type="button" data-auto-sample disabled={!ready} className={button+' border border-border-strong'} onClick={()=>begin({id:null,index:0,room:steps[0].roomId,kind:'sample',phase:'start'})}><Route size={16}/>{w[0]} · {steps.length}</button>
      <button type="button" data-sample-details aria-expanded={details} aria-controls="sample-plan" onClick={()=>setDetails(v=>!v)} className={button+' text-ink underline underline-offset-4 hover:bg-success-surface'}>
        {details?<ChevronUp size={16}/>:<BookOpen size={16}/>}{details?catalog.less:catalog.more}
      </button>
      {details && <section id="sample-plan" data-sample-plan aria-label={title} className="min-w-0 basis-full border-t border-border px-1 py-3 text-sm [overflow-wrap:anywhere]">
        <h3 className="font-bold">{title}</h3>
        <p className="mt-1 text-xs leading-5 text-ink-muted">{catalog.notice}</p>
        <ol className="mt-3">
          {steps.map(({roomId,note},i)=>{
            const stop=roomById(roomId);
            return <li key={i} className="relative flex gap-3 pb-3 last:pb-0">
              {i<steps.length-1 && <span className="absolute bottom-0 left-3 top-6 border-l border-border-strong"/>}
              <span className="z-10 grid size-6 shrink-0 place-items-center rounded-full bg-emerald-800 text-xs font-bold text-white">{i+1}</span>
              <div className="min-w-0"><strong className="leading-6">{stop && stop.code+' · '+roomNameFor(stop,locale)}</strong>
                <p className="leading-5 text-ink-muted">{note}</p></div>
            </li>;
          })}
        </ol>
      </section>}
      {notice>0 && <span role="status">{w[notice]}</span>}
    </>}
  </div>;
}
