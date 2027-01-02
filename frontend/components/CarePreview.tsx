import {useI18n} from '@/lib/i18n';
import {roomById} from '@/lib/clinic2d-data';
import {roomNameFor} from '@/lib/clinic2d-i18n';

// Future stops are informational only. Never pass them to the route planner.
export default function CarePreview({remaining}:{remaining?:string[]}) {
  const {locale}=useI18n();
  const [later,wait]= {
    vi:['Chặng sau · chưa đến lượt','Chờ nhân viên xác nhận từng chặng. Khi đủ kết quả, chờ khoa chỉ định gọi lại.'],
    en:['Later · not yet called','Wait for staff confirmation at each stop. After all results, wait for the referring department to call you back.'],
    es:['Después · aún no es su turno','Espere confirmación en cada sala y la llamada del servicio cuando estén todos los resultados.'],
    fr:['Ensuite · attendez votre tour','Attendez la validation à chaque étape, puis le rappel du service après tous les résultats.'],
    zh:['后续 · 请勿提前前往','每一步都请等待工作人员确认。结果齐全后，等待原科室再次叫号。'],
    hi:['आगे · अभी बारी नहीं है','हर चरण पर स्टाफ की पुष्टि की प्रतीक्षा करें। सभी रिपोर्ट आने पर मूल विभाग की कॉल का इंतज़ार करें।'],
  }[locale];
  const rooms=Array.isArray(remaining)?remaining.filter(id=>['p202','p205','p304'].includes(id)).map(id=>roomById(id)!).slice(0,2):[];
  return <span className="block basis-full text-sm font-normal">
    {rooms.length>0 && <span data-care-later className="my-1 block border-l-2 border-border-strong pl-2"><strong>{later}</strong>
      {rooms.map((room,i)=><span className="block" key={i}>{i+1}. {room.code} · {roomNameFor(room,locale)}</span>)}
    </span>}{wait}
  </span>;
}
