import { useEffect, useRef, useState } from "react";
import { BookOpen, Building2, ChevronDown, CloudSun, DoorOpen, Hand, Keyboard, Monitor, Navigation, RotateCcw, Route, X } from "lucide-react";
import {actions} from './interactions';
import { useI18n } from "@/lib/i18n";
import { lookLabels, lockLabels } from "./AssetDialog";

export const settingsKey = "queueless.clinic.settings.v1";
const qualities = ["auto", "low", "medium", "high", "ultra"] as const;
const frameRates = [0, 30, 60] as const;
const densities = [0, 1, 2, 3] as const;
const fieldsOfView = [0, ...Array.from({length: 41}, (_, i) => 60 + i)];

export const defaults = {
  gear: 1 as 1 | 3 | 5, sensitivity: 1, follow: true, locked: false,
  minimap: true, floating: true, steady: false, invert: false,
  fov: 0, third: false, quality: "auto" as typeof qualities[number], shadows: true,
  fps: 0 as typeof frameRates[number], showFps: false,
  density: 1 as typeof densities[number], hints: true, ticker: true,
};
export type Preferences = typeof defaults;

export function readSettings(): Preferences {
  const next = { ...defaults };
  try {
    const stored = JSON.parse(localStorage.getItem(settingsKey) || "{}");
    if (stored && typeof stored === "object") {
      for (const key of ["follow", "locked", "minimap", "floating", "steady", "invert", "third", "shadows", "showFps", "hints", "ticker"] as const) {
        if (typeof stored[key] === "boolean") next[key] = stored[key];
      }
      if (stored.fov === 0 || (Number.isFinite(stored.fov) && stored.fov >= 60 && stored.fov <= 100)) next.fov = stored.fov;
      if (qualities.includes(stored.quality)) next.quality = stored.quality;
      if (frameRates.includes(stored.fps)) next.fps = stored.fps;
      if (densities.includes(stored.density)) next.density = stored.density;
      if ([1, 3, 5].includes(stored.gear)) next.gear = stored.gear;
      if (Number.isFinite(stored.sensitivity) && stored.sensitivity >= .5 && stored.sensitivity <= 2) next.sensitivity = stored.sensitivity;
    }
    const layout = localStorage.getItem("queueless.clinic.layout");
    if (layout === "dock" || layout === "float") next.floating = layout === "float";
  } catch { /* Missing storage or invalid data: keep safe defaults. */ }
  return next;
}

export const settingsText = {
  vi: ["Cài đặt 3D", "Tốc độ đi bộ", "Độ nhạy khi nhìn quanh", "Đảo chiều nhìn dọc", "Giữ camera ổn định khi đi", "Hiện bản đồ nhỏ", "Nút điều khiển nổi", "Chuột", "Mặc định", "Lưu cài đặt", "Áp dụng cho bản đồ 3D trên trình duyệt này.", "Không lưu được trên thiết bị. Chỉ áp dụng lần này."],
  en: ["3D settings", "Walking speed", "Look sensitivity", "Invert vertical look", "Steady camera while walking", "Show minimap", "Floating controls", "Mouse", "Reset", "Save settings", "For the 3D map in this browser.", "Unable to save. Applied for this session only."],
  es: ["Ajustes 3D", "Velocidad al caminar", "Sensibilidad de la cámara", "Invertir eje vertical", "Cámara estable al caminar", "Mostrar minimapa", "Controles flotantes", "Ratón", "Restablecer", "Guardar", "Para el mapa 3D en este navegador.", "No se pudo guardar. Solo para esta sesión."],
  fr: ["Réglages 3D", "Vitesse de marche", "Sensibilité de la caméra", "Inverser l’axe vertical", "Caméra stable en marchant", "Afficher la mini-carte", "Commandes flottantes", "Souris", "Réinitialiser", "Enregistrer", "Pour le plan 3D dans ce navigateur.", "Enregistrement impossible. Pour cette session uniquement."],
  zh: ["3D 设置", "行走速度", "视角灵敏度", "反转垂直视角", "行走时保持镜头稳定", "显示小地图", "悬浮控件", "鼠标", "恢复默认", "保存设置", "仅适用于本浏览器中的 3D 地图。", "无法保存，仅在本次会话中生效。"],
  hi: ["3D सेटिंग्स", "चलने की गति", "कैमरे की संवेदनशीलता", "ऊपर-नीचे की दिशा उलटें", "चलते समय कैमरा स्थिर रखें", "छोटा नक्शा दिखाएँ", "फ़्लोटिंग नियंत्रण", "माउस", "रीसेट", "सहेजें", "इस ब्राउज़र के 3D नक्शे के लिए।", "सेटिंग सहेजी नहीं गई। केवल इस सत्र में लागू।"],
};

const advancedText = {
  vi: ["Góc nhìn và hướng dẫn", "Góc nhìn", "Góc nhìn thứ ba", "Hiện gợi ý", "Đồ họa và hiệu suất", "Chất lượng", "Tự động", "Thấp (tiết kiệm pin)", "Trung bình", "Cao", "Cực cao", "Đổ bóng", "Giới hạn FPS", "Không giới hạn", "Hiện FPS", "Mật độ người", "Không có", "Thấp"],
  en: ["View and guidance", "Field of view", "Third-person view", "Show hints", "Graphics and performance", "Quality", "Auto", "Low (battery saver)", "Medium", "High", "Ultra", "Shadows", "FPS limit", "Unlimited", "Show FPS", "Crowd density", "None", "Low"],
  es: ["Vista y ayuda", "Campo de visión", "Vista en tercera persona", "Mostrar pistas", "Gráficos y rendimiento", "Calidad", "Auto", "Baja (ahorro de batería)", "Media", "Alta", "Ultra", "Sombras", "Límite de FPS", "Sin límite", "Mostrar FPS", "Densidad de personas", "Ninguna", "Baja"],
  fr: ["Vue et aide", "Champ de vision", "Vue à la troisième personne", "Afficher les conseils", "Graphismes et performances", "Qualité", "Auto", "Basse (économie de batterie)", "Moyenne", "Haute", "Ultra", "Ombres", "Limite d’images/s", "Sans limite", "Afficher les images/s", "Densité de la foule", "Nulle", "Basse"],
  zh: ["视角与引导", "视野角度", "第三人称视角", "显示提示", "画面与性能", "画质", "自动", "低（省电）", "中", "高", "超高", "阴影", "帧率上限", "不限", "显示帧率", "人群密度", "无", "低"],
  hi: ["दृश्य और मार्गदर्शन", "दृष्टि कोण", "तीसरे व्यक्ति का दृश्य", "सुझाव दिखाएँ", "ग्राफ़िक्स और प्रदर्शन", "गुणवत्ता", "स्वचालित", "कम (बैटरी बचत)", "मध्यम", "उच्च", "अति उच्च", "छायाएँ", "FPS सीमा", "असीमित", "FPS दिखाएँ", "भीड़ का घनत्व", "कोई नहीं", "कम"],
};

import {words as walkWords} from './WalkActions';
const manualIcons = [Keyboard, Hand, DoorOpen, CloudSun, Building2, Monitor, Route, Navigation, X] as const;
const manuals = {
  en: {
    title: "Illustrated map guide", ticker: "Scroll the live board",
    rows: [
      ["Shortcuts", "1 overview, 2 walk, WASD move, Q/E turn, Shift run, L lock mouse, / search, F full screen."],
      ["Touch", "Drag the joystick to walk. Swipe the scene to look around."],
      ["P702", "In overview, select Shutter · P702, then open or close the shutter."],
      ["Weather", "Choose a city to see its weather or turn weather off."],
      ["Exterior", "Select Building to see the outside and Floor plan to return."],
      ["Live board", "Uncheck “Scroll the live board” and save to pause scrolling."],
      ["Sample Auto", "Auto follows every stop on the sample route."],
      ["Patient Auto", "Auto goes to your assigned room and waits for the next assignment. You must confirm transfers. Auto takes no medical actions."],
      ["Cancel", "Stop Auto to end guidance without cancelling your visit."],
    ],
  },
  vi: {
    title: "Hướng dẫn bản đồ có hình minh họa", ticker: "Cuộn bảng tin trực tiếp",
    rows: [
      ["Phím tắt", "1 tổng quan, 2 đi bộ, WASD di chuyển, Q/E xoay, Shift chạy, L khóa chuột, / tìm kiếm, F toàn màn hình."],
      ["Cảm ứng", "Kéo cần điều khiển để đi. Vuốt trên cảnh để nhìn quanh."],
      ["P702", "Ở chế độ tổng quan, chọn Cửa cuốn · P702 rồi mở hoặc đóng cửa."],
      ["Thời tiết", "Chọn thành phố để xem thời tiết hoặc tắt thời tiết."],
      ["Ngoại cảnh", "Chọn tòa nhà để xem bên ngoài, chọn mặt bằng để quay lại."],
      ["Bảng tin", "Bỏ chọn “Cuộn bảng tin trực tiếp” và lưu để tạm dừng cuộn."],
      ["Auto mẫu", "Auto đi qua tất cả các điểm dừng của lộ trình mẫu."],
      ["Auto cho người bệnh", "Auto đến phòng được chỉ định và chờ chỉ định tiếp theo. Bạn phải xác nhận chuyển phòng. Auto không thực hiện thao tác y tế."],
      ["Hủy", "Dừng Auto để kết thúc dẫn đường mà không hủy lượt khám."],
    ],
  },
  es: {
    title: "Guía ilustrada del mapa", ticker: "Desplazar el panel en directo",
    rows: [
      ["Atajos", "1 vista general, 2 caminar, WASD moverse, Q/E girar, Shift correr, L bloquear el ratón, / buscar, F pantalla completa."],
      ["Táctil", "Arrastra la palanca para caminar. Desliza el dedo por la escena para mirar alrededor."],
      ["P702", "En la vista general, elige Persiana · P702 y abre o cierra la persiana."],
      ["Tiempo", "Elige una ciudad para ver el tiempo o desactiva esta opción."],
      ["Exterior", "Elige el edificio para ver el exterior y el plano para volver."],
      ["Panel en directo", "Desmarca “Desplazar el panel en directo” y guarda para pausar el desplazamiento."],
      ["Auto de ejemplo", "Auto recorre todas las paradas de la ruta de ejemplo."],
      ["Auto para pacientes", "Auto va a la sala asignada y espera la siguiente asignación. Debes confirmar los traslados. Auto no realiza acciones médicas."],
      ["Cancelar", "Detén Auto para finalizar la guía sin cancelar tu visita."],
    ],
  },
  fr: {
    title: "Guide illustré du plan", ticker: "Faire défiler le tableau en direct",
    rows: [
      ["Raccourcis", "1 vue générale, 2 marche, WASD se déplacer, Q/E tourner, Maj courir, L verrouiller la souris, / chercher, F plein écran."],
      ["Tactile", "Déplacez le joystick pour marcher. Balayez la scène pour regarder autour de vous."],
      ["P702", "En vue générale, choisissez Rideau · P702 puis ouvrez ou fermez le rideau."],
      ["Météo", "Choisissez une ville pour voir la météo ou désactivez la météo."],
      ["Extérieur", "Choisissez le bâtiment pour voir l’extérieur et le plan pour revenir."],
      ["Tableau en direct", "Décochez « Faire défiler le tableau en direct » et enregistrez pour suspendre le défilement."],
      ["Auto démo", "Auto passe par chaque arrêt du parcours de démonstration."],
      ["Auto patient", "Auto rejoint la salle attribuée et attend la prochaine affectation. Vous devez confirmer les transferts. Auto n’effectue aucun acte médical."],
      ["Annuler", "Arrêtez Auto pour terminer le guidage sans annuler votre visite."],
    ],
  },
  zh: {
    title: "地图图解指南", ticker: "滚动显示实时看板",
    rows: [
      ["快捷键", "1 总览，2 步行，WASD 移动，Q/E 转向，Shift 跑步，L 锁定鼠标，/ 搜索，F 全屏。"],
      ["触控", "拖动摇杆行走，在场景上滑动以环顾四周。"],
      ["P702", "在总览中选择“卷帘门 · P702”，然后打开或关闭卷帘门。"],
      ["天气", "选择城市查看当地天气，也可以关闭天气显示。"],
      ["外景", "选择建筑查看外景，选择平面图返回。"],
      ["实时看板", "取消勾选“滚动显示实时看板”并保存即可暂停滚动。"],
      ["示例 Auto", "Auto 会依次经过示例路线的所有站点。"],
      ["患者 Auto", "Auto 会前往分配的诊室并等待下一次分配。转诊室须由您确认。Auto 不执行任何医疗操作。"],
      ["取消", "停止 Auto 即可结束导航，不会取消就诊。"],
    ],
  },
  hi: {
    title: "नक्शे की सचित्र मार्गदर्शिका", ticker: "लाइव बोर्ड स्क्रॉल करें",
    rows: [
      ["शॉर्टकट", "1 अवलोकन, 2 पैदल मोड, WASD चलें, Q/E मुड़ें, Shift दौड़ें, L माउस लॉक करें, / खोजें, F पूरी स्क्रीन।"],
      ["स्पर्श", "चलने के लिए जॉयस्टिक खींचें। आसपास देखने के लिए दृश्य पर स्वाइप करें।"],
      ["P702", "अवलोकन में शटर · P702 चुनें, फिर शटर खोलें या बंद करें।"],
      ["मौसम", "मौसम देखने के लिए शहर चुनें या मौसम बंद करें।"],
      ["बाहरी दृश्य", "बाहर से देखने के लिए इमारत चुनें। लौटने के लिए फ़्लोर प्लान चुनें।"],
      ["लाइव बोर्ड", "स्क्रॉल रोकने के लिए “लाइव बोर्ड स्क्रॉल करें” का चयन हटाकर सहेजें।"],
      ["नमूना Auto", "Auto नमूना मार्ग के हर पड़ाव पर जाता है।"],
      ["मरीज़ का Auto", "Auto तय कमरे में जाकर अगला कमरा मिलने तक इंतज़ार करता है। कमरा बदलने की पुष्टि आपको करनी होगी। Auto कोई चिकित्सा कार्य नहीं करता।"],
      ["रद्द करें", "मार्गदर्शन बंद करने के लिए Auto रोकें। इससे आपकी मुलाकात रद्द नहीं होगी।"],
    ],
  },
} as const;

type Props = { initial: Preferences; close(): void; save(value: Preferences): void };

export default function MapSettings({initial, close, save}: Props) {
  const {locale, t} = useI18n();
  const manual = manuals[locale];
  const keys = walkWords[locale];
  const [expanded, setExpanded] = useState(false);
  const labels = settingsText[locale];
  const [view, field, third, hints, graphics, quality, auto, saver, medium, high, ultra,
    shadows, limit, unlimited, showFps, density, none, low] = advancedText[locale];
  const [draft, set] = useState(initial);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const check = (key: "steady" | "minimap" | "floating" | "invert" | "third" | "hints" | "shadows" | "showFps" | "ticker", label: string) => (
    <label className="flex min-h-12 cursor-pointer items-center justify-between gap-4 border-b border-border py-2 font-medium">
      {label}<input type="checkbox" name={key} checked={draft[key]} className="size-5 shrink-0 accent-emerald-700"
        onChange={e => set({...draft, [key]:e.target.checked})} />
    </label>
  );
  const select = <K extends "quality" | "fps" | "density" | "fov">(
    key: K, label: string, values: readonly Preferences[K][], options: string[],
  ) => (
    <label className="my-3 grid gap-1 font-medium">
      {label}
      <select name={key} value={draft[key]} className="min-h-11 min-w-0 rounded-xl border border-border-strong bg-surface px-2 text-base text-ink"
        onChange={e => set({...draft, [key]: values[e.target.selectedIndex]})}>
        {values.map((value, i) => <option key={value} value={value}>{options[i]}</option>)}
      </select>
    </label>
  );
  const angles = fieldsOfView.includes(draft.fov) ? fieldsOfView : [...fieldsOfView, draft.fov].sort((a,b) => a-b);
  return (
    <dialog data-settings ref={dialog} aria-labelledby="settings-title" onCancel={e => {e.preventDefault(); close();}}
      className="fixed inset-0 m-auto w-[min(26rem,calc(100%-1.5rem))] max-h-[92dvh] overflow-hidden rounded-2xl border border-border bg-surface text-sm text-ink shadow-xl backdrop:bg-slate-950/55">
      <div className="flex max-h-[90dvh] flex-col">
        <header className="flex items-center justify-between gap-2 border-b border-border px-4 py-2">
          <h2 className="text-xl font-extrabold" id="settings-title">{labels[0]}</h2>
          <button type="button" className="grid size-11 place-items-center rounded-xl hover:bg-surface-muted" aria-label={t("common.cancelAction")} onClick={close}><X size={20}/></button>
        </header>
        <div className="min-h-0 overflow-y-auto overscroll-contain px-4 py-3">
          <p className="mb-4 text-ink-muted">{labels[10]}</p>
          <button type="button" data-manual-toggle aria-expanded={expanded} aria-controls="map-manual"
            className="mb-3 flex min-h-11 w-full items-center gap-2 rounded-xl bg-surface-muted px-3 text-left font-bold"
            onClick={() => setExpanded(!expanded)}>
            <BookOpen aria-hidden size={18}/>{manual.title}
            <ChevronDown aria-hidden size={18} className={`ml-auto shrink-0 ${expanded ? "rotate-180" : ""}`}/>
          </button>
          <table id="map-manual" data-manual hidden={!expanded} aria-label={manual.title}
            className="mb-4 w-full table-fixed text-left leading-5 [overflow-wrap:anywhere]">
            <tbody>{manualIcons.map((Icon, i) => {
              const [topic, instruction] = manual.rows[i];
              return <tr key={topic} className="border-b border-border align-top">
                <th scope="row" className="w-1/3 py-3 pr-2"><Icon aria-hidden size={20} className="mb-1 text-primary"/>{topic}</th>
                <td className="py-3">{instruction}</td>
              </tr>;
            })}<tr className="border-t border-border"><th scope="row" className="p-2 text-left">G · V · E · F</th><td className="p-2">G: {keys[0]} / {keys[1]} · V: {keys[2]} · E: {keys[4]} · F: {keys[5]} / {actions[locale][4]} / {keys[6]}</td></tr>
            <tr className="border-t border-border"><th scope="row" className="p-2">{actions[locale][0]}</th><td className="p-2">P604 · {actions[locale][1]}<br/>P203 · {actions[locale][2]}<br/>P603 · {actions[locale][3]}<br/>P303 · {actions[locale][8]}</td></tr></tbody>
          </table>
          <fieldset>
            <legend className="mb-2 font-bold">{labels[1]}</legend>
            <div className="grid grid-cols-3 gap-2">
              {([1,3,5] as const).map(value => <label key={value} className={`flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border font-bold ${draft.gear === value ? "border-emerald-700 bg-emerald-700 text-white" : "border-border"}`}>
                <input type="radio" name="gear" value={value} checked={draft.gear === value} onChange={() => set({...draft,gear:value})} />{value}×
              </label>)}
            </div>
          </fieldset>
          <label className="mt-5 block font-bold">
            <span className="flex justify-between gap-3">{labels[2]}<span className="tabular-nums">{Math.round(draft.sensitivity*100)}%</span></span>
            <input type="range" className="h-11 w-full accent-emerald-700" name="sensitivity" min={0.5} max={2} step={0.1} value={draft.sensitivity} onChange={e => set({...draft,sensitivity:e.target.valueAsNumber})}/>
          </label>
          <label className="flex items-center justify-between gap-2 border-b border-border pb-3 font-bold">{labels[7]}
            <select name="mouse" value={draft.locked ? "lock" : draft.follow ? "follow" : "drag"}
              className="min-h-11 min-w-0 rounded-xl border border-border-strong bg-surface px-2 text-base text-ink"
              onChange={e => set({...draft, locked:e.target.value === "lock", follow:e.target.value === "lock" ? draft.follow : e.target.value === "follow"})}>
              <option value="follow">{lookLabels[locale][0]}</option><option value="drag">{lookLabels[locale][1]}</option>
              <option value="lock">{lockLabels[locale][0]} · L</option>
            </select>
          </label>
          {check("invert",labels[3])}{check("steady",labels[4])}{check("minimap",labels[5])}{check("floating",labels[6])}
          {check("ticker", manual.ticker)}
          <details className="border-b border-border">
            <summary className="cursor-pointer py-4 font-bold">{view}</summary>
            {select("fov", field, angles, angles.map(angle => angle ? `${angle}°` : auto))}
            {check("third", third)}
            {check("hints", hints)}
          </details>
          <details>
            <summary className="cursor-pointer py-4 font-bold">{graphics}</summary>
            {select("quality", quality, qualities, [auto, saver, medium, high, ultra])}
            {check("shadows", shadows)}
            {select("fps", limit, frameRates, [unlimited, "30", "60"])}
            {check("showFps", showFps)}
            {select("density", density, densities, [none, low, medium, high])}
          </details>
        </div>
        <footer className="flex shrink-0 gap-2 border-t border-border p-3 font-bold">
          <button type="button" data-reset-settings className="flex min-h-11 items-center justify-center gap-1 rounded-xl px-2 hover:bg-surface-muted" onClick={() => set(defaults)}><RotateCcw size={16}/>{labels[8]}</button>
          <button type="button" data-save-settings className="min-h-11 flex-1 rounded-xl bg-emerald-700 px-2 text-white hover:bg-emerald-800" onClick={() => save(draft)}>{labels[9]}</button>
        </footer>
      </div>
    </dialog>
  );
}
