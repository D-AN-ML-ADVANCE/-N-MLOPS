import { useEffect, useRef, useState } from "react";
import { RotateCcw, X } from "lucide-react";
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
  density: 1 as typeof densities[number], hints: true,
};
export type Preferences = typeof defaults;

export function readSettings(): Preferences {
  const next = { ...defaults };
  try {
    const stored = JSON.parse(localStorage.getItem(settingsKey) || "{}");
    if (stored && typeof stored === "object") {
      for (const key of ["follow", "locked", "minimap", "floating", "steady", "invert", "third", "shadows", "showFps", "hints"] as const) {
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

type Props = { initial: Preferences; close(): void; save(value: Preferences): void };

export default function MapSettings({initial, close, save}: Props) {
  const {locale, t} = useI18n();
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
  const check = (key: "steady" | "minimap" | "floating" | "invert" | "third" | "hints" | "shadows" | "showFps", label: string) => (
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
