import {useEffect,useState} from 'react';
import {Building2, Layers, Cloud, CloudRain, CloudLightning, CloudFog, Snowflake, Moon, Sun, RefreshCw, Play, Pause, RotateCcw} from 'lucide-react';
import {REGIONS,useRegion} from '@/lib/region';
import {useI18n} from '@/lib/i18n';

// Representative city per display region, NOT device location or hospital address.
const cities: Record<string,[string,number,number]> = {
  VN:['TP.HCM',10.82,106.63], HN:['Hà Nội',21.03,105.85], DN:['Đà Nẵng',16.05,108.20],
  HP:['Hải Phòng',20.86,106.68], CT:['Cần Thơ',10.03,105.78], HUE:['Huế',16.46,107.59],
  IN:['New Delhi',28.61,77.21], US:['New York',40.71,-74.01], CA:['Toronto',43.65,-79.38],
  GB:['London',51.51,-.13], FR:['Paris',48.86,2.35], ES:['Madrid',40.42,-3.70], CN:['Shanghai',31.23,121.47],
  SG:['Singapore',1.35,103.82], JP:['Tokyo',35.68,139.69], KR:['Seoul',37.57,126.98], AU:['Sydney',-33.87,151.21],
  DE:['Berlin',52.52,13.40], PH:['Manila',14.60,120.98], TH:['Bangkok',13.76,100.50], ID:['Jakarta',-6.21,106.85],
  BR:['São Paulo',-23.55,-46.63], MX:['Ciudad de México',19.43,-99.13],
};
const labels={
  vi:['Tòa nhà','Mặt bằng','Thời tiết theo thành phố','Tắt thời tiết','Chưa có dữ liệu','Thử lại','Nắng','Mây','Sương mù','Mưa','Tuyết','Dông','Đêm'],
  en:['Building','Floor plan','City weather','Weather off','Unavailable','Retry','Clear','Cloudy','Fog','Rain','Snow','Storm','Night'],
  hi:['भवन','नक्शा','शहर का मौसम','मौसम बंद','उपलब्ध नहीं','फिर कोशिश करें','साफ़','बादल','कोहरा','बारिश','बर्फ़','तूफ़ान','रात'],
  zh:['建筑','平面图','城市天气','关闭天气','暂无数据','重试','晴','多云','雾','雨','雪','雷暴','夜晚'],
  fr:['Bâtiment','Plan','Météo par ville','Sans météo','Indisponible','Réessayer','Clair','Nuages','Brume','Pluie','Neige','Orage','Nuit'],
  es:['Edificio','Plano','Clima por ciudad','Sin clima','Sin datos','Reintentar','Despejado','Nubes','Niebla','Lluvia','Nieve','Tormenta','Noche'],
};
const timelineLabels={
  vi:['Dự báo 24 giờ tới','Phát','Tạm dừng','Về hiện tại','Bây giờ'],
  en:['Next 24 hours','Play','Pause','Reset to now','Now'],
  hi:['अगले 24 घंटे','चलाएँ','रोकें','वर्तमान पर लौटें','अभी'],
  zh:['未来24小时','播放','暂停','回到现在','现在'],
  fr:['Prochaines 24 heures','Lire','Pause','Revenir au présent','Maintenant'],
  es:['Próximas 24 horas','Reproducir','Pausar','Volver al presente','Ahora'],
};
const kinds=['clear','cloud','fog','rain','snow','storm'] as const;
export type WeatherKind=typeof kinds[number];
type Observation={city:string;kind:WeatherKind;night:boolean;temperature:number;time:number};
const key='ql.map.weather.city';
const cache=new Map<string,Observation[]>();
const interval=900000;
function classify(code:number):WeatherKind {
  if([95,96,99].includes(code)) return 'storm';
  if([71,73,75,77,85,86].includes(code)) return 'snow';
  if([51,53,55,56,57,61,63,65,66,67,80,81,82].includes(code)) return 'rain';
  if([45,48].includes(code)) return 'fog';
  if(code===2 || code===3) return 'cloud';
  if(code===0 || code===1) return 'clear';
  throw Error('weather code');
}
type Hourly={time:number[];temperature_2m:number[];is_day:number[];weather_code:number[]};
function timeline(current:Observation,h?:Hourly){
  const rows=[current];
  if(!h || !Array.isArray(h.time)) return rows;
  for(let i=0;i<h.time.length && rows.length<=24;i++){
    const time=h.time[i]*1000;
    const temperature=h.temperature_2m?.[i], day=h.is_day?.[i];
    if(!Number.isFinite(h.time[i]) || time<=rows[rows.length-1].time || time>current.time+86400000 ||
       !Number.isFinite(temperature) || (day!==0 && day!==1)) continue;
    try {
      rows.push({city:current.city,time,temperature:Math.round(temperature),night:day===0,kind:classify(h.weather_code?.[i])});
    } catch { /* Unknown hourly codes must not invalidate current weather. */ }
  }
  return rows;
}
// Visual simulation thresholds, not control signals for a real building.
export function climate(data?:Observation){
  const cooling=!!data && data.temperature>=28;
  const heating=!!data && data.temperature<16;
  const boost=!!data && (data.temperature>=35 || data.kind==='storm' || data.kind==='snow');
  return {cooling,heating,boost,shield:boost||cooling||heating||data?.kind==='rain'};
}
const systems={
  vi:['Tiện nghi mô phỏng','Làm mát','Sưởi ấm','Thông gió','Tăng cường','Kính bảo vệ','Kính tự động'],
  en:['Simulated climate','Cooling','Heating','Ventilation','Boost','Weather shield','Auto glass'],
  fr:['Simulation','Climatisation','Chauffage','Ventilation','Renforcé','Vitrage protégé','Vitrage auto'],
  es:['Simulación','Refrigeración','Calefacción','Ventilación','Refuerzo','Cristal protector','Cristal automático'],
  zh:['环境模拟','制冷','供暖','通风','增强','防护玻璃','自动玻璃'],
  hi:['सिमुलेशन','ठंडा','गर्म','वेंटिलेशन','तेज़','सुरक्षा काँच','स्वचालित काँच'],
};
export function useCityWeather(){
  const {region}=useRegion();
  const [choice,setChoice]=useState<string>();
  const [reading,setReading]=useState<Observation[]>();
  const [selected,setSelected]=useState(0);
  const [playing,setPlaying]=useState(false);
  const [error,setError]=useState('');
  const [attempt,retry]=useState(0);
  useEffect(()=>{
    let saved='';
    try { saved=localStorage.getItem(key) || ''; } catch {}
    const value=saved==='off'||Object.hasOwn(cities,saved)?saved:'';
    const timer=setTimeout(()=>setChoice(value),0);
    return ()=>clearTimeout(timer);
  },[]);
  const city=choice||region.code;
  useEffect(()=>{
    if(choice===undefined || city==='off') return;
    let disposed=false, controller:AbortController|undefined;
    let timer:number|undefined;
    async function refresh(){
      if(document.hidden || controller) return;
      const cached=cache.get(city);
      if(cached && Date.now()-cached[0].time<interval){
        setReading(cached); setError('');
        timer=window.setTimeout(refresh,Math.max(30000,cached[0].time+interval-Date.now()));
        return;
      }
      const [,lat,lon]=cities[city];
      controller=new AbortController();
      const timeout=setTimeout(()=>controller?.abort(),8000);
      try{
        const url='https://api.open-meteo.com/v1/forecast?latitude='+lat+'&longitude='+lon+'&current=temperature_2m,is_day,weather_code&hourly=temperature_2m,is_day,weather_code&forecast_hours=25&timeformat=unixtime';
        const response=await fetch(url,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'});
        if(!response.ok) throw Error('weather');
        const {current:c,hourly}=await response.json();
        if(disposed) return;
        if(!Number.isFinite(c.temperature_2m) || ![0,1].includes(c.is_day) || !Number.isFinite(c.time) || Math.abs(Date.now()-c.time*1000)>2*interval) throw Error('invalid');
        const data=timeline({city,kind:classify(c.weather_code),night:c.is_day===0,temperature:Math.round(c.temperature_2m),time:c.time*1000},hourly);
        cache.set(city,data); setReading(data); setError('');
      } catch {
        if(!disposed){setPlaying(false);setSelected(0);setError(city);setReading(undefined);}
      } finally {
        clearTimeout(timeout);controller=undefined;
        if(!disposed) timer=window.setTimeout(refresh,interval);
      }
    }
    function resume(){window.clearTimeout(timer);void refresh();}
    resume();
    document.addEventListener('visibilitychange',resume);
    window.addEventListener('online',resume);
    return ()=>{disposed=true;controller?.abort();window.clearTimeout(timer);document.removeEventListener('visibilitychange',resume);window.removeEventListener('online',resume);};
  },[choice,city,attempt]);
  const rows=reading?.[0].city===city?reading:undefined;
  const index=Math.max(0,rows?.findIndex(row=>row.time===selected)??0);
  const last=(rows?.length??1)-1;
  useEffect(()=>{
    if(!playing || !rows || index>=last) return;
    const timer=window.setTimeout(()=>{
      setSelected(rows[index+1].time);
      if(index+1===last) setPlaying(false);
    },1200);
    return ()=>window.clearTimeout(timer);
  },[playing,rows,index,last]);
  function seek(position:number){
    setPlaying(false);
    setSelected(position?rows?.[position]?.time??0:0);
  }
  function togglePlay(){
    if(index===last) setSelected(0);
    setPlaying(!playing);
  }
  return {city,data:rows?.[index],index,last,playing,seek,togglePlay,failed:city===error,
    retry:()=>{setError('');retry(n=>n+1);}, choose:(value:string)=>{seek(0);setChoice(value);setError('');setReading(undefined);try{localStorage.setItem(key,value);}catch{}}};
}
export default function WeatherBar({weather,exterior,toggle,shutter,ready}:{ready:boolean;weather:ReturnType<typeof useCityWeather>;exterior:boolean;toggle:()=>void;shutter?:()=>void}){
  const {locale}=useI18n();
  const t=labels[locale];
  const {city,data,failed,index,last,playing}=weather;
  const [forecast,play,pause,reset,now]=timelineLabels[locale];
  const Playback=playing?Pause:Play;
  const sys=systems[locale], {cooling,heating,boost,shield}=climate(data);
  const timeZone=REGIONS.find(r=>r.code===city)?.zone??'Asia/Ho_Chi_Minh';
  const stamp=index && data?new Date(data.time).toLocaleDateString(locale,{weekday:'short',timeZone}):now;
  const i=kinds.indexOf(data?.kind??'clear');
  const Icon=[data?.night?Moon:Sun,Cloud,CloudFog,CloudRain,Snowflake,CloudLightning][i];
  const View=exterior?Layers:Building2;
  return <div className="flex flex-wrap items-center gap-x-2 border-b border-border bg-surface px-2 py-1 text-xs text-ink">
    <button data-exterior disabled={!ready} type="button" aria-pressed={exterior} onClick={toggle} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-border-strong px-2 font-bold aria-pressed:bg-primary aria-pressed:text-white"><View size={17}/>{t[+exterior]}</button>
    {shutter && <button type="button" disabled={!ready} data-shutter className="min-h-11 rounded-xl border border-border-strong px-2 font-semibold" onClick={shutter}>
      {{vi:'Cửa cuốn',en:'Shutter',fr:'Rideau',es:'Persiana',zh:'卷帘门',hi:'शटर'}[locale]} · P702</button>}
    <select data-city value={city} onChange={e=>weather.choose(e.target.value)} aria-label={t[2]} className="min-h-11 min-w-0 max-w-40 basis-28 grow shrink-0 rounded-lg bg-surface px-1 text-sm font-semibold">
      {Object.entries(cities).map(([value,[name]])=><option key={value} value={value}>{name}</option>)}
      <option value="off">{t[3]}</option>
    </select>
    {city!=='off' && <div data-weather={data?.kind??(failed?'failed':'loading')} data-night={data?.night} className="flex min-h-10 flex-wrap items-center gap-2 text-ink-muted">
      {data?<><Icon aria-hidden size={17}/><strong className="text-ink">{data.temperature}°C</strong>{data.night?t[12]+(i?' · '+t[i+6]:''):t[i+6]}
      <time dateTime={new Date(data.time).toISOString()}>{last>0 && (index?forecast+' · ':'')+stamp+' · '}{new Date(data.time).toLocaleTimeString(locale,{hour:'2-digit',minute:'2-digit',timeZone,hour12:false})} · {cities[city][0]}</time></>:failed?<>{t[4]}<button type="button" className="inline-flex min-h-11 items-center gap-1 font-bold underline" onClick={weather.retry}><RefreshCw size={14}/>{t[5]}</button></>:'…'}
      <a className="inline-flex min-h-11 items-center underline" href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a>
    </div>}
    {data && last>0 && <div role="group" aria-label={forecast} className="flex min-w-0 grow basis-60 items-center gap-1">
      <button type="button" aria-label={playing?pause:play} title={playing?pause:play} onClick={weather.togglePlay} className="grid size-11 shrink-0 place-items-center rounded-lg border border-border-strong"><Playback aria-hidden size={16}/></button>
      <input data-hour-slider type="range" min={0} max={last} step={1} value={index} aria-label={forecast}
        aria-valuetext={index?stamp+' '+new Date(data.time).toLocaleTimeString(locale,{timeZone,hour:'2-digit',minute:'2-digit',hour12:false}):now}
        onChange={e=>weather.seek(e.currentTarget.valueAsNumber)} className="h-11 min-w-0 flex-1 cursor-pointer accent-primary"/>
      <button type="button" aria-label={reset} title={reset} onClick={()=>weather.seek(0)} className="grid size-11 shrink-0 place-items-center rounded-lg border border-border-strong"><RotateCcw aria-hidden size={16}/></button>
    </div>}
    <div data-hvac={cooling?'cooling':heating?'heating':'fan'} data-shield={shield} className="flex basis-full flex-wrap items-center gap-1 py-1 text-ink-muted">
      <strong>{sys[0]}</strong> · {sys[shield?5:6]} · {cooling?sys[1]+' · ':heating?sys[2]+' · ':''}{sys[3]}{boost?' ↑ '+sys[4]:''}
    </div>
  </div>;
}
