import {useEffect,type RefObject} from 'react';
import {actions,canRest,isBed} from './interactions';
import {CircleCheck,MapPin,Undo2,Bed,Accessibility,Armchair,Camera,Hand,Navigation,Square,PersonStanding} from 'lucide-react';
import {useI18n} from '@/lib/i18n';
import type {ClinicRoom} from '@/lib/clinic2d-data';
import {doorSeats,type FurnitureObject} from './clinic3d/furnitureSpec';

export const words = {
  vi:['Tự đi','Dừng','Đổi góc nhìn','Xe lăn','Tương tác','Ngồi','Đứng lên','Đã đến','Không tìm thấy đường trống'],
  en:['Auto walk','Stop','Switch view','Wheelchair','Interact','Sit','Stand','Arrived','No clear path'],
  hi:['अपने आप चलें','रुकें','दृश्य बदलें','व्हीलचेयर','देखें','बैठें','उठें','पहुँचे','रास्ता नहीं मिला'],
  fr:['Marche auto','Arrêter','Changer de vue','Fauteuil roulant','Interagir','S’asseoir','Se lever','Arrivée','Passage bloqué'],
  es:['Ir solo','Parar','Cambiar vista','Silla de ruedas','Interactuar','Sentarse','Levantarse','Llegaste','Sin ruta libre'],
  zh:['自动行走','停止','切换视角','轮椅','互动','坐下','起身','已到达','通道受阻'],
};
type Props={reached:boolean;saved:boolean;view:RefObject<HTMLDivElement|null>;target:FurnitureObject|null;seated:boolean;wheelchair:boolean;third:boolean;guide:string;paused:boolean;selected:ClinicRoom;toggleThird:()=>void;toggleWheel:()=>void;interact:(item:FurnitureObject)=>void};
export default function WalkActions({reached,saved,view,target,seated,wheelchair,third,guide,paused,selected,toggleThird,toggleWheel,interact}:Props){
  const {locale}=useI18n();
  const w=words[locale];
  const [savedText,back]={
    vi:['Đã lưu mốc 3D','Về mốc'],en:['3D checkpoint saved','Return to marker'],
    fr:['Repère 3D enregistré','Revenir au repère'],es:['Punto 3D guardado','Volver al punto'],
    zh:['已保存 3D 位置','返回标记'],hi:['3D स्थान सहेजा','वापस जाएँ'],
  }[locale];
  const moving=guide==='walking';
  const room=selected.code;
  const canSit=seated || (!wheelchair && target && canRest(target.kind));
  const bed=!seated && target && isBed(target.kind);
  const rest=bed?actions[locale][4]:w[seated?6:5];
  function run(code:string){
    if(paused || !view.current) return false;
    if(code==='KeyV') toggleThird();
    else if(code==='KeyG' && !seated) view.current.dispatchEvent(new Event('clinic-guide'));
    else if(code==='KeyE' && target && !seated && !moving) interact(target);
    else if(code==='KeyF' && canSit && !moving) view.current.dispatchEvent(new CustomEvent('clinic-seat',{detail:target}));
    else if(code==='wheel' && !seated && !moving) toggleWheel();
    else return false;
    view.current.focus({preventScroll:true});
    return true;
  }
  useEffect(()=>{
    function key(e:KeyboardEvent){
      if(e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || (e.target as HTMLElement)?.closest?.('input,textarea,select,dialog,[contenteditable]')) return;
      if(!view.current?.closest('.clinic-stage')?.matches(':hover,:focus-within')) return;
      if(e.repeat ? ['KeyV','KeyG'].includes(e.code) || (e.code==='KeyF' && canSit) || (e.code==='KeyE' && target) : run(e.code)){
        e.preventDefault(); e.stopImmediatePropagation();
      }
    }
    window.addEventListener('keydown',key,true);
    return ()=>window.removeEventListener('keydown',key,true);
  });
  const cls='inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-xl border border-border-strong px-2 font-bold aria-pressed:bg-primary aria-pressed:text-white disabled:opacity-50';
  return <div className="bg-surface text-xs text-ink">
    <div className="flex flex-wrap items-center gap-1 p-1">
      <button type="button" data-walk-auto disabled={seated} aria-keyshortcuts="G" title={w[+moving]+' · G'} className={cls+' flex-auto '+(moving?'bg-red-700 text-white':'bg-primary text-white')} onClick={()=>run('KeyG')}>{moving?<Square size={16}/>:<Navigation size={16}/>}{w[+moving]} {room}<kbd className="hidden sm:inline">G</kbd></button>
      {canSit && !moving && <button type="button" data-sit className={cls} title={rest+' · F'} aria-keyshortcuts="F" onClick={()=>run('KeyF')}>{seated?<PersonStanding size={18}/>:bed?<Bed size={18}/>:<Armchair size={18}/>}<span>{rest}</span><kbd className="hidden sm:inline">F</kbd></button>}
      {target && !moving && !seated && <button type="button" data-interact={target.kind} className={cls} title={w[4]+' · E'} aria-keyshortcuts="E" onClick={()=>run('KeyE')}><Hand size={17}/><span>{w[4]}</span><kbd className="hidden sm:inline">E</kbd></button>}
      <button type="button" data-camera-toggle className={cls} aria-pressed={third} title={w[2]+' · V'} aria-keyshortcuts="V" onClick={()=>run('KeyV')}><Camera size={18}/><span className="sr-only sm:not-sr-only">{w[2]}</span><kbd className="hidden sm:inline">V</kbd></button>
      <button type="button" data-wheel-toggle className={cls} disabled={seated||moving} aria-pressed={wheelchair} title={w[3]} onClick={()=>run('wheel')}><Accessibility size={19}/><span className="sr-only sm:not-sr-only">{w[3]}</span></button>
    </div>
    <div role="status" className="text-center font-bold">
      {guide==='blocked' && w[8]}
      {saved && !moving && !seated && <div className="flex flex-wrap items-center justify-center gap-2 border-t border-border bg-success-surface px-2 py-1.5 text-ink">
        {reached?<CircleCheck size={18}/>:<MapPin size={16}/>}
        <span>{reached?w[7]+' · ':''}{room} · {savedText}</span>
        {reached && !wheelchair && doorSeats(selected).map(seat=>(
          <button type="button" key={seat.doorSeat} data-door-seat={seat.doorSeat} disabled={paused} className={cls} onClick={()=>{
            view.current?.dispatchEvent(new CustomEvent('clinic-seat',{detail:seat}));
            view.current?.focus({preventScroll:true});
          }}><Armchair size={17}/>{actions[locale][8]} 0{seat.doorSeat}</button>
        ))}
        {!reached && <button type="button" data-return-checkpoint disabled={paused} className={cls+' bg-emerald-700 text-white'} onClick={()=>{
          view.current?.dispatchEvent(new Event('clinic-return-checkpoint'));
          view.current?.focus({preventScroll:true});
        }}><Undo2 size={16}/>{back} {room}</button>}
      </div>}
    </div>
  </div>;
}
