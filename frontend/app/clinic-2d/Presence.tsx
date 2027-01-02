import {useEffect,useRef,useState} from 'react';
import {Users} from 'lucide-react';
import {apiUrl,fetchWithTimeout} from '@/lib/api';
import {useI18n} from '@/lib/i18n';

const labels={
 vi:['Giao lưu ẩn danh','Rời','Trên bản đồ cùng bạn','Vẫy tay','Cảm ơn','Xin chào','Đang kết nối…','Thử kết nối lại…','Đã gửi','Không chia sẻ vị trí hay thông tin khám.'],
 en:['Join anonymously','Leave','Others on this map','Wave','Thanks','Hello','Connecting…','Reconnecting…','Sent','No position or visit details shared.'],
 fr:['Participer anonymement','Quitter','Autres visiteurs','Saluer','Merci','Bonjour','Connexion…','Reconnexion…','Envoyé','Aucune position ni donnée médicale partagée.'],
 es:['Entrar anónimamente','Salir','Otros visitantes','Saludar','Gracias','Hola','Conectando…','Reconectando…','Enviado','No se comparte la ubicación ni la consulta.'],
 zh:['匿名互动','离开','其他访客','挥手','谢谢','你好','连接中…','重新连接…','已发送','不分享位置或就诊信息。'],
 hi:['गुमनाम रूप से जुड़ें','छोड़ें','अन्य आगंतुक','हाथ हिलाएँ','धन्यवाद','नमस्ते','जुड़ रहा है…','फिर जुड़ रहा है…','भेजा गया','स्थान या जाँच विवरण साझा नहीं किए जाते।'],
};
const gestures=['wave','thanks','hello'];
const icons=['👋','🙏','💬'];
const endpoint='/map/presence';
function post(secret:string,gesture?:string,leave=false,signal?:AbortSignal){
 return fetchWithTimeout(apiUrl(endpoint),{method:'POST',headers:{'Content-Type':'application/json'},signal,
  body:JSON.stringify({secret,gesture,leave}),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',keepalive:leave});
}
export default function Presence(){
 const {locale}=useI18n();const t=labels[locale];
 const [enabled,toggle]=useState(false);
 return <div className="flex flex-wrap items-center gap-2 border-b border-border bg-surface px-3 text-xs text-ink">
   <button data-presence type="button" aria-pressed={enabled} className="flex min-h-11 items-center gap-2 font-bold text-primary underline" onClick={()=>toggle(!enabled)}><Users size={16}/>{enabled?t[1]:t[0]}</button>
   {enabled?<Channel/>:<span className="text-ink-muted">{t[9]}</span>}
 </div>;
}
function Channel(){
 const {locale}=useI18n();const t=labels[locale];
 const [count,setCount]=useState(-1),[message,show]=useState(-1),[busy,lock]=useState(false);
 const send=useRef<(value:string)=>void>(()=>{});
 useEffect(()=>{
   let secret='',disposed=false,active:AbortController|undefined,timer:number,unlock:number,expiry:number;
   const seen=new Set<string>();
   function note(n:number){window.clearTimeout(expiry);show(n);expiry=window.setTimeout(()=>show(-1),4500);}
   async function refresh(value?:string){
     if(disposed||document.hidden||active)return;
     window.clearTimeout(timer);
     const req=new AbortController();active=req;
     if(value)lock(true);
     try{
       const res=await post(secret,value,false,req.signal);
       if(!res.ok)throw Error();
       const data=await res.json();
       if(disposed||req.signal.aborted)return;
       if(!data.secret||!Number.isInteger(data.others)||!Array.isArray(data.events))throw Error();
       secret=data.secret;setCount(data.others);
       if(value)note(3);
       for(const event of data.events){
         const n=gestures.indexOf(event.gesture);
         if(n!==-1&&!seen.has(event.id)){seen.add(event.id);note(n);}
       }
       while(seen.size>128)seen.delete(seen.values().next().value!);
     }catch{if(!disposed&&!req.signal.aborted)setCount(-2);}
     finally{
       if(active===req){active=undefined;
         if(!disposed){if(value)unlock=window.setTimeout(()=>lock(false),3100);timer=window.setTimeout(refresh,3000);}
       }
     }
   }
   function pause(){
     window.clearTimeout(timer);window.clearTimeout(unlock);window.clearTimeout(expiry);
     active?.abort();active=undefined;
     if(secret)void post(secret,undefined,true).catch(()=>{});
     secret='';
   }
   function visibility(){if(document.hidden){pause();lock(false);setCount(-1);show(-1);}else void refresh();}
   send.current=value=>{if(!secret)return;if(active){active.abort();active=undefined;}void refresh(value);};
   void refresh();document.addEventListener('visibilitychange',visibility);
   return ()=>{disposed=true;pause();document.removeEventListener('visibilitychange',visibility);};
 },[]);
 return <><span data-others={count}>{count<0?t[count===-1?6:7]:t[2]+': '+count}</span>
   {gestures.map((g,i)=><button key={g} data-gesture={g} type="button" disabled={busy||count<1} onClick={()=>send.current(g)} className="min-h-11 rounded-lg border border-border-strong px-2 font-bold disabled:opacity-50">{icons[i]} {t[i+3]}</button>)}
   <strong data-greeting={message} role="status">{message===3?t[8]:message>=0?icons[message]+' '+t[message+3]:''}</strong></>;
}
