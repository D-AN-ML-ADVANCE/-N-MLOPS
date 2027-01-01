"use client";
import VisitHistory from '@/components/VisitHistory';

import { useEffect, useState } from "react";
import { UserRoundPlus } from "lucide-react";
import { patientFetch, usePatientSession } from "@/lib/auth";
import { DEPARTMENT_KEYS, VISIT_STATUS_KEYS, patientEmailOnly, useI18n } from "@/lib/i18n";
import LanguageSwitcher from "./LanguageSwitcher";

export const familyCopy = {
 vi: ["Vé đang dùng", "Đăng ký cho người thân", patientEmailOnly ? "Tôi được phép đăng ký cho người này. Người xác minh địa chỉ email chung có thể xem và quản lý vé của cả gia đình." : "Tôi được phép đăng ký cho người này. Người xác minh số điện thoại chung có thể xem và quản lý vé của cả gia đình.", patientEmailOnly ? "Kiểm tra lại vé đang dùng. Không thể lấy hai vé cùng tên hoặc quá 5 vé trên một địa chỉ email. Nếu trùng tên, hãy đến quầy tiếp đón." : "Kiểm tra lại vé đang dùng. Không thể lấy hai vé cùng tên hoặc quá 5 vé trên một số. Nếu trùng tên, hãy đến quầy tiếp đón.", "Đi đến phòng", "Khi có kết quả, quay lại khoa đã chỉ định. Không cần đăng ký lại.", "Quay lại khoa", "Đã chuyển đến", "Chưa có vé đang dùng"],
 en: ["Active tickets", "Register a family member", patientEmailOnly ? "I have permission to register this person. Anyone who verifies this shared email address can view and manage all family tickets." : "I have permission to register this person. Anyone who verifies this shared number can view and manage all family tickets.", patientEmailOnly ? "Check active tickets. Only one per name and five per email address. Ask reception if names match." : "Check active tickets. Only one per name and five per number. Ask reception if names match.", "Go to room", "When results are ready, return to the referring department. No new registration needed.", "Return to", "Referred to", "No active tickets"],
 es: ["Turnos activos", "Registrar a un familiar", patientEmailOnly ? "Tengo permiso. Quien verifique este correo electrónico podrá ver y gestionar todos los turnos de la familia." : "Tengo permiso. Quien verifique este número podrá ver y gestionar todos los turnos de la familia.", patientEmailOnly ? "Revise los turnos: uno por nombre y cinco por correo electrónico. Si coinciden los nombres, acuda a recepción." : "Revise los turnos: uno por nombre y cinco por número. Si coinciden los nombres, acuda a recepción.", "Vaya a la sala", "Cuando estén los resultados, vuelva al servicio de origen sin registrarse de nuevo.", "Vuelva a", "Derivación a", "Sin turnos activos"],
 fr: ["Tickets actifs", "Inscrire un proche", patientEmailOnly ? "J’ai son autorisation. Toute personne qui vérifie cette adresse e-mail peut consulter et gérer tous les tickets de la famille." : "J’ai son autorisation. Toute personne qui vérifie ce numéro peut consulter et gérer tous les tickets de la famille.", patientEmailOnly ? "Vérifiez les tickets : un par nom et cinq par adresse e-mail. En cas d’homonymie, contactez l’accueil." : "Vérifiez les tickets : un par nom et cinq par numéro. En cas d’homonymie, contactez l’accueil.", "Allez en salle", "Une fois les résultats prêts, retournez au service initial sans vous réinscrire.", "Retour au service", "Orientation vers", "Aucun ticket actif"],
 hi: ["सक्रिय टोकन", "परिजन का पंजीकरण करें", patientEmailOnly ? "मुझे अनुमति है। इस ईमेल पते को सत्यापित करने वाला व्यक्ति परिवार के सभी टोकन देख और संभाल सकता है।" : "मुझे अनुमति है। इस नंबर को सत्यापित करने वाला व्यक्ति परिवार के सभी टोकन देख और संभाल सकता है।", patientEmailOnly ? "एक नाम पर एक और एक ईमेल पते पर पाँच टोकन। नाम समान हों तो रिसेप्शन से मिलें।" : "एक नाम पर एक और एक नंबर पर पाँच टोकन। नाम समान हों तो रिसेप्शन से मिलें।", "कमरे में जाएँ", "रिपोर्ट तैयार होने पर मूल विभाग में लौटें। फिर पंजीकरण नहीं करना है।", "वापस जाएँ", "रेफ़र किया गया", "कोई सक्रिय टोकन नहीं"],
 zh: ["当前排队号", "为家人挂号", patientEmailOnly ? "我已获得授权。验证此邮箱地址的人可以查看和管理全家的排队号。" : "我已获得授权。验证此手机号的人可以查看和管理全家的排队号。", patientEmailOnly ? "请检查现有排队号。每个姓名限一个，每个邮箱地址限五个。同名请咨询前台。" : "请检查现有排队号。每个姓名限一个，每个手机号限五个。同名请咨询前台。", "请前往房间", "结果出来后请返回原科室，无需重新挂号。", "请返回", "已转至", "暂无排队号"],
};

type Visit = {id:number; name:string; age:number; department:string; token_number:number; status:string};
export function FamilyVisits({current}:{current?:number}) {
 const {locale,t}=useI18n();
 const copy=familyCopy[locale];
 const owner=usePatientSession();
 const [rows,setRows]=useState<Visit[] | null>(null);
 const [error,setError]=useState(false);
 useEffect(()=>{
   if(!owner) return;
   const controller=new AbortController();
   async function load(){
     try {
       const res=await patientFetch('/patients/mine/active',{cache:'no-store',signal:controller.signal});
       if(!res.ok) throw Error();
       const data=await res.json();
       if(!Array.isArray(data)) throw Error();
       if(!controller.signal.aborted){setRows(data);setError(false);}
     }catch{ if(!controller.signal.aborted) setError(true); }
   }
   void load();
   const timer=setInterval(()=>{if(!document.hidden) void load();},15000);
   return ()=>{controller.abort();clearInterval(timer);};
 },[owner]);
 if(!owner) return null;
 return <section className="mb-5 text-ink">
  <div className="flex flex-wrap items-center justify-between gap-2">
   {current ? <h2 className="font-bold">{copy[0]}</h2> : <><h1 className="text-2xl font-extrabold">{copy[0]}</h1><LanguageSwitcher /></>}
   {current && !error && rows && rows.length<5 && <a href="/register?member=1" className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-blue-700 underline"><UserRoundPlus size={18}/>{copy[1]}</a>}
  </div>
  {error && <div role="alert">{t('verify.errorUnreachable')} <button className="min-h-11 underline" onClick={()=>location.reload()}>{t('common.retry')}</button></div>}
  {!rows ? (error ? null : <p>{t('common.loading')}</p>) : <div className="mt-2 grid grid-cols-[repeat(auto-fit,minmax(min(140px,100%),1fr))] gap-2">
   {rows.map(r=><a key={r.id} href={'/queue/'+r.id} aria-current={current===r.id?'page':undefined} className="min-w-0 flex-auto rounded-xl border border-border bg-surface px-4 py-3 text-sm hover:border-blue-600 aria-[current=page]:border-info aria-[current=page]:bg-info-surface aria-[current=page]:ring-1 aria-[current=page]:ring-info">
    <strong className="block break-words">{r.name} · {r.age}</strong>
    <span className="font-semibold">#{r.token_number} · {DEPARTMENT_KEYS[r.department]?t(DEPARTMENT_KEYS[r.department]):r.department}</span>
    <span className={r.status==='called'?'block font-bold text-success':'block text-ink-muted'}>{error?'':r.status==='awaiting_assignment'?t('journey.title'):VISIT_STATUS_KEYS[r.status]?t(VISIT_STATUS_KEYS[r.status]):''}</span>
   </a>)}
   {!error && !rows.length && <p>{copy[8]}</p>}
  </div>}
  <VisitHistory/>
  {!current && !error && rows && rows.length<5 && <a className="mt-4 flex min-h-12 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-3 font-bold text-white" href={rows.length?'/register?member=1':'/register'}><UserRoundPlus size={18}/>{rows.length?copy[1]:t('register.title')}</a>}
 </section>;
}
