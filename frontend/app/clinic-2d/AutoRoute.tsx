import {useCallback,useEffect,useLayoutEffect,useRef,useState,type RefObject} from 'react';
import {Route,Square,Navigation} from 'lucide-react';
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
type Visit={id:number;room:string|null;status:string};
type Run={index:number;id:number|null;room:string;kind:string;phase:'start'|'moving'|'wait'|'confirm'|'pending'};
type Props={view:RefObject<HTMLDivElement|null>;ready:boolean;walk:boolean;selected:string;visit?:Visit;steps:readonly {roomId:string}[];go:(id:string)=>void};
const kind=(visit?:Visit)=>visit?.status==='care'?'care':visit?.status==='pharmacy'?'pharmacy':'clinic';

// Only the verified visit supplies live stops. The example never advances a real visit.
export default function AutoRoute(props:Props){
  const {locale}=useI18n();
  const w=text[locale];
  const {view,ready,walk,selected,visit,steps}=props;
  const [run,setRun]=useState<Run|null>(null);
  const [notice,setNotice]=useState(0);
  const active=useRef<Run|null>(null);
  const latest=useRef(props);
  useLayoutEffect(()=>{latest.current=props;});
  const dest=visit?.room?.trim().toLowerCase()??'';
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
    latest.current.go(next.room);
    setNotice(0);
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
      else if(s==='idle' && current.id && latest.current.visit?.room?.toLowerCase()!==current.room) return;
      else if(current.phase!=='confirm' && (s==='idle'||s==='blocked'||s==='seated'||s==='walking')) stop();
    }
    function cancel(){stop();}
    function keys(e:KeyboardEvent){
      if(!active.current || e.ctrlKey || e.altKey || e.metaKey) return;
      if(['Escape','KeyW','KeyS','KeyA','KeyD','KeyQ','KeyE','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)) stop();
    }
    function moved(e:Event){
      const current=active.current;
      if(current?.id && current.kind==='clinic' && (e as CustomEvent).detail?.visit===current.id){
        update({...current,phase:'confirm'});
        el?.dispatchEvent(new Event('clinic-pause'));
      }
    }
    el?.addEventListener('clinic-status',status);
    window.addEventListener('ql:room-moved',moved,true);
    window.addEventListener('keydown',keys,true);
    window.addEventListener('blur',cancel);
    window.addEventListener('offline',cancel);
    document.addEventListener('visibilitychange',cancel);
    return ()=>{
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
        if(visit?.id!==run.id) return stop();
        if(visit.status==='finished') return stop(5);
        if(!dest){
          if(visit.status!=='awaiting_assignment') return stop(7);
          if(run.phase!=='pending'){
            update({...run,phase:'pending'});
            view.current?.dispatchEvent(new Event('clinic-pause'));
          }
          return;
        }
        if(!roomById(dest)) return stop(6);
        if(run.phase==='confirm' && kind(visit)==='clinic') return;
        if(run.phase==='pending' && dest===run.room) return begin(run);
        if(dest!==run.room){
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
      <span role="status" className="min-w-0 flex-1 font-semibold">{run.id===null?w[0]+' '+(run.index+1)+'/'+steps.length:w[1]} · {run.phase==='pending'?w[7]:room && room.code+' '+roomNameFor(room,locale)}{run.phase==='wait' && run.id!==null?' · '+w[3]:''}</span>
      {run.phase==='confirm' && visit?.id===run.id && roomById(dest) && <button data-confirm-room type="button" className={button+' bg-primary text-white'} onClick={()=>begin({...run,room:dest,kind:kind(visit)})}>{dest===run.room?w[1]:w[4]} → {dest.toUpperCase()}</button>}
    </> : <>
      {visit && visit.status!=='finished' && (roomById(dest)?<button type="button" data-auto-patient disabled={!ready} className={button+' bg-primary text-white'} onClick={()=>begin({id:visit.id,index:0,room:dest,kind:kind(visit),phase:'start'})}><Navigation size={16}/>{w[1]} · {visit.room}</button>:<span>{dest?w[6]:w[7]}</span>)}
      <button type="button" data-auto-sample disabled={!ready} className={button+' border border-border-strong'} onClick={()=>begin({id:null,index:0,room:steps[0].roomId,kind:'sample',phase:'start'})}><Route size={16}/>{w[0]} · {steps.length}</button>
      {notice>0 && <span role="status">{w[notice]}</span>}
    </>}
  </div>;
}
