"use client";
import SessionBar from "@/components/SessionBar";

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ForwardRefExoticComponent, type RefAttributes, type RefObject } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { MapTicketButton, MapTicketContext, MapTicketDialog } from "./MapTicketLookup";
import CallTicker from './CallTicker';
import {sampleCatalog} from './sampleCatalog';
import AutoRoute from './AutoRoute';
import Presence from './Presence';
import WeatherBar, {climate,useCityWeather} from './WeatherBar';
import {flushSync} from 'react-dom';
import {actions} from './interactions';
import WardObjects from './WardObjects';
import {byCode,itemsFor,seats} from './clinic3d/wards';
import Transit,{chooseFloorLabel,floorLabel,placeLabel} from './Transit';
import WalkActions,{words as walkWords} from './WalkActions';
import MapSettings, { defaults, readSettings, settingsKey, settingsText, type Preferences } from "./MapSettings";
import AssetDialog, { lockLabels, lookLabels } from "./AssetDialog";
import type { FurnitureObject } from "./clinic3d/furnitureSpec";
import { CardSummary, DoorCard } from './DoorCard';
import { useRoomAccess } from './useRoomAccess';
import { usePatientSession, usePortalSession } from "@/lib/auth";
import RoomAlerts from "@/components/RoomAlerts";
import MyVisit from "./MyVisit";
import { useMapVisit } from "./useMapVisit";
import RoomBoard, { useRoomBoard } from "./RoomBoard";
import RoomIdentity from "./RoomIdentity";
import RoomActions from "./RoomActions";
import SkipLink from "@/components/SkipLink";
import RoomDirectory, { DirectoryButton, openDirectory } from "./RoomDirectory";
import { useI18n } from "@/lib/i18n";
import {
  ArrowLeft, Check, ChevronDown, ChevronLeft, ChevronRight, Clock3, DoorOpen, Eye, Footprints, MapPin, Maximize2, Minus, Navigation, Plus, RotateCcw, RotateCw,
  Ambulance, LockKeyhole, Armchair, ChevronsUp, Settings, Lock, LockOpen, Mouse, Gauge, Gamepad2, PanelBottom, Undo2, Scan, Search, Shrink, Stethoscope, X,
} from "lucide-react";
import {
  CLINIC_ROOMS, isForecourt,
  buildRoute, roomById, routeOriginLabel, searchRooms, getNearestRooms, getRelatedRooms, getRoomJourney, routeBetweenRooms, routeThroughRooms,
  type ClinicCategory, type ClinicRoom, type ClinicZone,
} from "@/lib/clinic2d-data";
import { cloneSource, sortRooms, type ListSort } from "@/lib/clinic-shared";
import {
  categoryLabelFor, categoryLongFor, categoryShortFor, doctorLabelFor,
  reasonFor, roomFunctionFor, roomNameFor,
  routeOriginFor, routeStepFor, textFor, zoneLabelFor, zoneLongFor, zoneShortFor,
} from "@/lib/clinic2d-i18n";
import type { ClinicMode } from "./clinic3d/controls";
import { ClassicMapLink, SceneBoundary } from "./clinic3d/ClinicScene";
import type { ClinicSceneHandle, ClinicSceneProps, ModeRequestReason } from "./clinic3d/ClinicSceneR3F";


const ClinicScene = dynamic(() => import("./clinic3d/ClinicSceneR3F"), {
  ssr: false,
  loading: () => null,
}) as unknown as ForwardRefExoticComponent<ClinicSceneProps & RefAttributes<ClinicSceneHandle>>;

// `stroke` is the SVG cell border (non-text, 3:1+ on white). `solid` backs
// white icons/text, so it uses the darker 700 step that reaches 4.5:1.
const CAT_STYLE: Record<ClinicCategory, { fill: string; stroke: string; solid: string }> = {
  kham: { fill: "#dcfce7", stroke: "#16a34a", solid: "#15803d" },
  canlam: { fill: "#dbeafe", stroke: "#0284c7", solid: "#0369a1" },
  capcuu: { fill: "#fee2e2", stroke: "#dc2626", solid: "#dc2626" },
  dichvu: { fill: "#fef3c7", stroke: "#d97706", solid: "#b45309" },
  hanhchinh: { fill: "#e2e8f0", stroke: "#64748b", solid: "#64748b" },
  daotao: { fill: "#ede9fe", stroke: "#7c3aed", solid: "#7c3aed" },
};

// Shared fullscreen toggle for the map section: used by the fullscreen button
// and the `f` keyboard shortcut (only when the map has focus).
function toggleMapFullscreen(section: HTMLElement | null, wrapper: HTMLElement | null) {
  if (document.fullscreenElement) {
    document.exitFullscreen()
      .then(() => wrapper?.focus({ preventScroll: true }))
      .catch(() => {});
  } else {
    section?.requestFullscreen?.()
      .then(() => wrapper?.focus({ preventScroll: true }))
      .catch(() => {});
  }
}

// PERF v93: rows are memoised — selecting a room updates only the old/new
// row instead of reconciling all 48 rows + their ~17 nodes each.
const RoomRow = memo(function RoomRow({
  room, isSel, onSelect, selectedRowRef,
}: {
  room: ClinicRoom;
  isSel: boolean;
  onSelect: (id: string) => void;
  selectedRowRef: RefObject<HTMLButtonElement | null>;
}) {
  const { t, locale } = useI18n();
  const rName = roomNameFor(room, locale);
  const roomAriaLabel = [room.code, rName, categoryLabelFor(room.category, locale), room.open ? t("clinic.openNow") : t("clinic.closed")].join(", ");
  return (
    <li>
      <button
        type="button" onClick={() => onSelect(room.id)}
        ref={isSel ? selectedRowRef : undefined}
        aria-current={isSel ? "true" : undefined}
        aria-label={roomAriaLabel}
        className={`flex min-h-14 h-full w-full items-center gap-2 px-3 py-1.5 text-left transition motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${isSel ? "border-l-4 border-emerald-600 bg-surface-muted pl-2" : "hover:bg-canvas active:bg-surface-muted"}`}
      >
        <span className="h-8 w-2 shrink-0 rounded-full" style={{ background: CAT_STYLE[room.category].stroke }} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="shrink-0 rounded bg-slate-900 px-1.5 py-0.5 text-[11px] font-extrabold text-white">{room.code}</span>
            <span
              className={`h-2.5 w-2.5 shrink-0 rounded-full ${room.open ? "bg-green-500" : "bg-slate-500"}`}
              aria-hidden="true"
            />
            <span title={rName} className="min-w-0 flex-1 text-sm font-bold leading-tight text-ink">{rName}</span>
            {isSel ? <span className="shrink-0 rounded-full bg-primary px-1.5 py-0.5 text-[11px] font-extrabold text-white">{t("clinic.viewing")}</span> : null}
          </span>

          <span className="block truncate text-xs font-semibold text-ink-muted">
            {categoryLabelFor(room.category, locale)} · {room.open ? t("clinic.openNow") : t("clinic.closed")}
          </span>
        </span>
        <MapPin className={`h-4 w-4 shrink-0 ${isSel ? "text-emerald-600" : "text-ink-subtle"}`} aria-hidden="true" />
      </button>
    </li>
  );
});

export default function Clinic3DClient() {
  const { t, locale } = useI18n();
  const [selectedId, setSelectedId] = useState<string>("p404");
  const [query, setQuery] = useState("");
  const [zone, setZone] = useState<ClinicZone | "all">("all");
  const [category, setCategory] = useState<ClinicCategory | "all">("all");
  const [openOnly, setOpenOnly] = useState(false);
  const weather = useCityWeather();
  const [exterior,setExterior] = useState(false);
  const [showRoute, setShowRoute] = useState(true);
  const [linkCopied, setLinkCopied] = useState(false);
  const [listSort, setListSort] = useState<ListSort>("relevance");
  const selectedRowRef = useRef<HTMLButtonElement>(null);

  // --- Hidden-scroll guard (lane25, HANDOFF muc 4.1) ----------------------
  // Measured: focusing/clicking the picker or a list row that is outside the
  // viewport made the BROWSER scroll the page (delta 690 picker / 2220 list)
  // BEFORE any bubble-phase handler ran, so the old rAF restore saved the
  // already-jumped scrollY (and its window.scrollTo without behavior:"auto"
  // lost to CSS scroll-behavior:smooth). Root-cause fix, capture phase only:
  // onFocusCapture/onPointerDownCapture on the picker cluster + room <ul>
  // fire on the way DOWN to the target, before focus is applied and before
  // the browser's scroll-into-view step. We snapshot scrollY there and
  // restore it synchronously in that same capture dispatch (plus one rAF
  // backstop for engines that scroll after dispatch), always with
  // behavior:"auto" so smooth CSS cannot animate away from the restore.
  // A11y boundary: a real Tab (or Shift+Tab) keydown sets tabFocusRef; when
  // that flag is armed we restore ONLY if the focused element is already
  // inside the viewport (i.e. the browser scroll was unnecessary), never
  // trapping an off-screen focus. Plain Tab from the top of the page with
  // the target off-screen therefore still scrolls the target into view and
  // the focus ring stays visible inside the internal list frame.
  const guardWinRef = useRef<{ x: number; y: number } | null>(null);
  const tabFocusRef = useRef(false);
  // Audit vòng51(a): gộp rAF one-shot — scroll/selection/announce gọi liên tiếp
  // thay thế frame đang chờ thay vì xếp chồng N callback (cancel trước khi hẹn).
  const scrollRestoreRafRef = useRef<number | null>(null);
  const scrollRestoreFallbackRef = useRef<number | null>(null);
  const announceRafRef = useRef<number | null>(null);
  const announceTimerRef = useRef<number | null>(null);
  // Clear search/filters buttons unmount after they are activated, which would
  // drop keyboard focus to <body>. Move it to the search box (predictable,
  // inside the sticky header) on the next frame after React commits the clear.
  const clearFocusRafRef = useRef<number | null>(null);
  const focusSearchAfterClear = useCallback(() => {
    if (clearFocusRafRef.current !== null) cancelAnimationFrame(clearFocusRafRef.current);
    clearFocusRafRef.current = requestAnimationFrame(() => {
      clearFocusRafRef.current = null;
      searchRef.current?.focus({ preventScroll: true });
    });
  }, []);
  const restoreGuardedScroll = useCallback(() => {
    const saved = guardWinRef.current;
    if (!saved) return;
    if (window.scrollX !== saved.x || window.scrollY !== saved.y) {
      window.scrollTo({ left: saved.x, top: saved.y, behavior: "auto" });
    }
  }, []);
  // fallbackY chỉ dùng cho selectRoom(); guard-focus giữ nguyên semantics
  // cũ (chỉ restore khi guardWinRef còn set).
  const queueGuardedScrollRestore = useCallback((fallbackY?: number) => {
    scrollRestoreFallbackRef.current = fallbackY === undefined ? null : fallbackY;
    if (scrollRestoreRafRef.current !== null) cancelAnimationFrame(scrollRestoreRafRef.current);
    scrollRestoreRafRef.current = requestAnimationFrame(() => {
      scrollRestoreRafRef.current = null;
      const fallback = scrollRestoreFallbackRef.current;
      const saved = guardWinRef.current ??
        (fallback === null ? null : { x: window.scrollX, y: fallback });
      if (!saved) return;
      if (window.scrollX !== saved.x || window.scrollY !== saved.y) {
        window.scrollTo({ left: saved.x, top: saved.y, behavior: "auto" });
      }
    });
  }, []);
  const guardFocusCapture = (e: React.SyntheticEvent<HTMLElement>) => {
    guardWinRef.current = { x: window.scrollX, y: window.scrollY };
    restoreGuardedScroll();
    const target = e.target as HTMLElement | null;
    const wasTab = tabFocusRef.current;
    tabFocusRef.current = false; // one-shot: consumed by this focus
    if (wasTab && target) {
      const r = target.getBoundingClientRect();
      const visible = r.bottom > 0 && r.right > 0 && r.top < window.innerHeight && r.left < window.innerWidth;
      if (!visible) { guardWinRef.current = null; return; }
    }
    queueGuardedScrollRestore();
  };
  const [isFullscreen, setIsFullscreen] = useState(false);

  const patient = usePatientSession();
  const visitModel = useMapVisit();
  const visit = visitModel?.visit;
  const bookingPath = visit ? "/queue/" + visit.id : patient ? "/register" : "/verify";
  const board = useRoomBoard();
  const boardState = board.failed ? 'failed' : board.queues ? 'ready' : 'loading';
  const [clearDoor,onClear]=useState('');
  const [doorOpen, setDoorOpen] = useState(false);
  const [preview, setPreview] = useState<ClinicSceneProps["preview"]>();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [preferences, setPreferences] = useState(defaults);
  const [saveFailed, setSaveFailed] = useState(false);
  const [floating, setFloating] = useState(true);
  function toggleLayout() {
    setFloating(!floating);
    try {
      localStorage.setItem("queueless.clinic.layout", floating ? "dock" : "float");
    } catch { /* Keep the in-memory preference when storage is blocked. */ }
  }
  const [gear, setGear] = useState<1 | 3 | 5>(1);
  const [boost, setBoost] = useState(false);
  const [shift, setShift] = useState(false);
  const speed = shift || boost ? 5 : gear;
  const [mode, setMode] = useState<ClinicMode>("overview");
  const [journeyWalkActive, setJourneyWalkActive] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchIndex, setSearchIndex] = useState(0);
  const [legendOpen, setLegendOpen] = useState(false);
  const [journeyNavOpen, setJourneyNavOpen] = useState(false);
  // Ref đồng bộ state để handler keydown (deps []) đọc được mà không phải
  // đăng ký lại listener mỗi lần mở/đóng disclosure.
  const journeyNavOpenRef = useRef(false);
  useEffect(() => {
    journeyNavOpenRef.current = journeyNavOpen;
  }, [journeyNavOpen]);
  const [announcement, setAnnouncement] = useState("");
  const [sceneReady, setSceneReady] = useState(false);
  const [webglError, setWebglError] = useState(false);
  const [graphicsInterrupted, setGraphicsInterrupted] = useState(false);
  const [zoomLimits, setZoomLimits] = useState({ atMin: false, atMax: false });
  const [reducedMotion, setReducedMotion] = useState(false);
  const [initialRoomId, setInitialRoomId] = useState<string | null>(null);
  const [isCoarse, setIsCoarse] = useState(false);
  const [follow, setFollow] = useState(true);
  const [ticketOpen, setTicketOpen] = useState(false);
  const [asset, setAsset] = useState<FurnitureObject | null>(null);
  const look = lookLabels[locale];
  const [locked, setLocked] = useState(false);
  function applyPreferences(value: Preferences) {
    setPreferences(value);
    setGear(value.gear);
    setFollow(value.follow);
    setLocked(value.locked);
    setFloating(value.floating);
  }
  function savePreferences(value: Preferences) {
    applyPreferences(value);
    try {
      localStorage.setItem(settingsKey, JSON.stringify(value));
      localStorage.setItem("queueless.clinic.layout", value.floating ? "float" : "dock");
      setSaveFailed(false);
    } catch { setSaveFailed(true); }
    setSettingsOpen(false);
  }
  const lockAction = lockLabels[locale][locked ? 1 : 0];
  const touchWalk = mode === "walk" && isCoarse;
  const [joy, setJoy] = useState({ x: 0, y: 0 });
  const sceneRef = useRef<ClinicSceneHandle | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const [target,setTarget] = useState<FurnitureObject|null>(null);
  const [seated,setSeated] = useState(false);
  const [wheelchair,setWheelchair] = useState(false);
  const [level,setLevel]=useState({floor:1,near:-1,zone:'',at:''});
  const upstairs=level.floor>1;
  const suite=byCode(level.zone);
  const [requested,requestWing]=useState('');
  const [wingTarget,setWingTarget]=useState('');
  const [ready,wingReady]=useState('');
  const [item,setItem]=useState('');
  const [values,setValues]=useState<Record<string,boolean>>({});
  const access=useCallback((id:string)=>{
    const key=id.toUpperCase();
    if(['P004','P005','P203','P204','P303','P404','P405','P604'].includes(key))return 'public';
    if(['P006','P106','P601','P602','P603','P605','P606','P701','P702','P703','P705'].includes(key))return 'staff';
    return byCode(key)?.access??'clinical';
  },[]);
  const portal = usePortalSession();
  const owner = patient ?? portal;
  const {card,refresh} = useRoomAccess(owner);
  const assigned = card?.effective_rooms;
  const [challenge, ask] = useState<{id:string; owner:typeof owner}>();
  const pendingDoor = challenge && challenge.owner === owner ? challenge.id : '';
  const pendingRoom = roomById(pendingDoor);
  const pendingWard = byCode(pendingDoor);
  function openAt(id:string) {
    if (access(id) !== 'public') ask({id,owner});
    else if (byCode(id)) requestWing(id);
    else setDoorOpen(true);
  }
  const allowed=useCallback((id:string)=>access(id)==='public'||!!assigned?.includes(id.toUpperCase())||(access(id)==='clinical'&&!!id&&id.toUpperCase()===visit?.grant),[access,assigned,visit?.grant]);
  const denial=(code:string)=>assigned ? ({vi:'Chưa được phân quyền phòng này', en:'Room not assigned', fr:'Salle non attribuée', es:'Sala no asignada', hi:'कमरा आवंटित नहीं', zh:'未获房间权限'})[locale] : label[access(code)==='staff'?1:0];
  const calls=useMemo(()=>{
    const live=board.failed?[]:board.calls;
    return visit?.grant?[{code:visit.grant,token:visit.token},...live.filter(c=>c.code!==visit.grant)]:live;
  },[board.failed,board.calls,visit]);
  const [chair,setChair]=useState<{code:string; number:number}>();
  const bench=chair?.number ?? 0;
  const front=chair?.code||level.zone||level.at;
  const wingOpen=level.zone||((requested===level.at&&allowed(requested))?requested:'');
  function sitOutside(code:string, number:number){
    if(mode!=='walk'||level.zone||guide==='walking'||resting||pendingDoor||settingsOpen||asset) return;
    if(byCode(code)?.floor!==level.floor || seats[number-1]===undefined) return;
    requestWing('');
    setChair({code,number});
  }
  const bedIndex=suite&&allowed(suite.code)?(values.bed?1:values.bed2?2:0):0;
  const resting=!!bench||!!bedIndex;
  function toggleWardItem(id:string){
    if(id==='bed'||id==='bed2'){
      setValues(v=>({...v,bed:false,bed2:false,[id]:!v[id]}));
      setItem('');
    } else setValues(v=>({...v,[id]:!v[id]}));
  }
  const label={vi:['Chờ đúng lượt gọi vào phòng này','Chỉ dành cho nhân viên','Vào phòng','Ra hành lang','Đang mở…','Công cộng'],en:['Wait for your call to this room','Staff only','Enter room','Exit room','Opening…','Public'],fr:['Attendez votre appel','Personnel uniquement','Entrer','Sortir','Ouverture…','Public'],es:['Espere su turno','Solo personal','Entrar','Salir','Abriendo…','Público'],zh:['请等待本室叫号','仅限员工','进入','离开','开启中…','公共'],hi:['बुलावे की प्रतीक्षा करें','केवल कर्मचारी','प्रवेश','बाहर जाएँ','खुल रहा है…','सार्वजनिक']}[locale];
  function onWing(code:string){
    if(resting||guide==='walking')return;
    if(code===level.at&&!wingOpen){openAt(code);return;}
    wrapperRef.current?.dispatchEvent(new CustomEvent('clinic-ward',{detail:code}));
  }
  useEffect(()=>{
    const denied=asset&&asset.roomId!=='outdoor'&&!asset.doorSeat&&!allowed(asset.roomId);
    if(!denied&&(!front||allowed(front)))return;
    const frame=requestAnimationFrame(()=>{
      if(denied)setAsset(null);
      if(front&&!allowed(front)){requestWing('');setItem('');setValues({});}
    });
    return ()=>cancelAnimationFrame(frame);
  },[allowed,front,asset]);
  function interact(obj:FurnitureObject){
    if(obj.roomId==='outdoor'||obj.doorSeat||allowed(obj.roomId))setAsset(obj);
    else visitDoor(obj.roomId);
  }
  useLayoutEffect(()=>{wrapperRef.current?.dispatchEvent(new Event('clinic-view'));},[resting,bedIndex,bench]);
  useEffect(()=>{
    if(!preview||!('roomId' in preview)||allowed(preview.roomId))return;
    const id=requestAnimationFrame(()=>{setDoorOpen(false);if(preview.station==='inside')setPreview({station:'outside',roomId:preview.roomId});});
    return ()=>cancelAnimationFrame(id);
  },[preview,allowed]);
  const nearby=byCode(front);
  const positionLabel=nearby?nearby.code+' · '+(locale==='vi'?nearby.vi:nearby.en):upstairs?floorLabel(locale,level.floor):placeLabel(locale,level.near);
  useLayoutEffect(()=>{
    const view=wrapperRef.current;
    function change(e:Event){const next=(e as CustomEvent<typeof level>).detail;setLevel(next);
      if(next.zone||next.floor===1)setChair(undefined);
      if(!next.zone){setItem('');setValues({});}
      if(!next.zone&&!next.at)requestWing('');}
    view?.addEventListener('clinic-location',change);
    return ()=>view?.removeEventListener('clinic-location',change);
  },[sceneReady,mode]);
  const [guide,setGuide] = useState('idle');
  const [checkpoint,setCheckpoint]=useState({room:'',here:false});
  const saved=mode==='walk' && checkpoint.room===selectedId;
  const reached=saved && checkpoint.here;
  useLayoutEffect(()=>{
    const el=wrapperRef.current;
    function changed(e:Event){setCheckpoint((e as CustomEvent<typeof checkpoint>).detail);}
    el?.addEventListener('clinic-checkpoint',changed);
    return ()=>el?.removeEventListener('clinic-checkpoint',changed);
  },[sceneReady,mode]);
  useLayoutEffect(()=>{
    wrapperRef.current?.dispatchEvent(new Event('clinic-reset-checkpoint'));
  },[selectedId,mode,visit?.id,visit?.room,preview,graphicsInterrupted,sceneReady]);
  useEffect(()=>{
    const view = wrapperRef.current;
    function status(event:Event){
      const value=(event as CustomEvent<string>).detail;
      if(value==='seated'||value==='standing') setSeated(value==='seated');
      else setGuide(value);
    }
    view?.addEventListener('clinic-status',status);
    return ()=>view?.removeEventListener('clinic-status',status);
  },[mode,sceneReady]);
  useEffect(()=>{
    wrapperRef.current?.dispatchEvent(new Event('clinic-view'));
  },[preferences.third,preferences.fov,wheelchair]);
  useEffect(()=>{
    const view=wrapperRef.current;
    view?.dispatchEvent(new Event('clinic-pause'));
    const id=requestAnimationFrame(()=>setGuide('idle'));
    return ()=>cancelAnimationFrame(id);
  },[selectedId,visit?.room,mode,preview,graphicsInterrupted]);
  const assetWasOpen = useRef(false);
  useLayoutEffect(()=>{
    if (!asset && assetWasOpen.current) wrapperRef.current?.focus({preventScroll:true});
    assetWasOpen.current = !!asset;
  },[asset]);
  const stick = useRef<number | null>(null);
  useLayoutEffect(() => {
    const view = wrapperRef.current;
    view?.dispatchEvent(new Event(ticketOpen || asset || settingsOpen ? "clinic-pause" : "clinic-look"));
    if (ticketOpen || asset || settingsOpen || mode !== "walk" || !view) return;
    function toggle(e: KeyboardEvent) {
      if ((e.code !== "KeyM" && e.code !== "KeyL") || e.shiftKey || e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
      if ((e.target as HTMLElement)?.closest?.("input,textarea,select,dialog,[contenteditable]")) return;
      if (!view?.closest(".clinic-stage")?.matches(":hover, :focus-within")) return;
      if (e.code === "KeyL") setLocked(value => !value);
      else if (!locked) setFollow(value => !value);
    }
    window.addEventListener("keydown", toggle);
    return () => window.removeEventListener("keydown", toggle);
  }, [mode, ticketOpen, asset, settingsOpen, follow, locked]);
  const releaseStick = useCallback(() => {
    stick.current = null;
    setJoy({ x: 0, y: 0 });
    setBoost(false);
    sceneRef.current?.setTouchMove({ forward: 0, strafe: 0 });
  }, []);
  useEffect(() => {
    if (mode !== "walk") return;
    const held = new Set<string>();
    function release() { held.clear(); setShift(false); releaseStick(); }
    function key(event: KeyboardEvent) {
      if (event.key !== "Shift") return;
      if (event.type === "keyup") held.delete(event.code);
      else if (document.activeElement === document.body || wrapperRef.current?.contains(document.activeElement)) held.add(event.code);
      setShift(held.size > 0);
    }
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", key);
    window.addEventListener("blur", release);
    document.addEventListener("visibilitychange", release);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", key);
      window.removeEventListener("blur", release);
      document.removeEventListener("visibilitychange", release);
      release();
    };
  }, [mode, releaseStick]);
  const roomSelectRef = useRef<HTMLSelectElement | null>(null);

  const mapSectionRef = useRef<HTMLElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  // v125: filters live in the URL (?q= ?zone= ?category= ?open=) so a filtered
  // view is shareable and Back steps through filter changes. ?room= keeps its
  // own replaceState write (selection is not a history step, v87).
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const q = params.get("q");
    if (q) setQuery(q);
    const z = params.get("zone");
    if (z === "west" || z === "main" || z === "east") setZone(z);
    const c = params.get("category") as ClinicCategory | null;
    if (c && ["kham", "canlam", "capcuu", "dichvu", "hanhchinh", "daotao"].includes(c)) setCategory(c);
    if (params.get("open") === "1") setOpenOnly(true);
    const p = params.get("room");
    if (p && cloneSource.has(p.toLowerCase())) {
      setWingTarget(p.toUpperCase());
      setMode('walk');
      return;
    }
    const room = p ? roomById(p) : undefined;
    if (room) {
      setSelectedId(room.id);
      setInitialRoomId(room.id);
    }
  }, []);

  // Same URL contract as the 2D page: chips push a history entry, typing only
  // replaces the current one after a short idle (keeps the keystroke path free
  // of per-character history writes; the first write is always a replaceState).
  const urlSyncedRef = useRef(false);
  const urlDiscreteRef = useRef({ zone, category, openOnly });
  const urlTimerRef = useRef<number | null>(null);
  const writeUrl = useCallback((q: string, z: string, c: string, o: boolean, push: boolean) => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    const setOrDelete = (key: string, value: string | null) => {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    };
    setOrDelete("q", q.trim() ? q.trim() : null);
    setOrDelete("zone", z === "all" ? null : z);
    setOrDelete("category", c === "all" ? null : c);
    setOrDelete("open", o ? "1" : null);
    const next = `${url.pathname}${url.search}${url.hash}`;
    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (next === current) return;
    if (push && urlSyncedRef.current) window.history.pushState(null, "", next);
    else window.history.replaceState(null, "", next);
    urlSyncedRef.current = true;
  }, []);
  useEffect(() => {
    const prev = urlDiscreteRef.current;
    const discreteChanged = prev.zone !== zone || prev.category !== category || prev.openOnly !== openOnly;
    urlDiscreteRef.current = { zone, category, openOnly };
    if (discreteChanged) {
      if (urlTimerRef.current !== null) { window.clearTimeout(urlTimerRef.current); urlTimerRef.current = null; }
      writeUrl(query, zone, category, openOnly, true);
      return;
    }
    if (urlTimerRef.current !== null) window.clearTimeout(urlTimerRef.current);
    urlTimerRef.current = window.setTimeout(() => {
      urlTimerRef.current = null;
      writeUrl(query, zone, category, openOnly, false);
    }, 220);
    return () => {
      if (urlTimerRef.current !== null) { window.clearTimeout(urlTimerRef.current); urlTimerRef.current = null; }
    };
  }, [query, zone, category, openOnly, writeUrl]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onPop = () => {
      const params = new URLSearchParams(window.location.search);
      setQuery(params.get("q") ?? "");
      const z = params.get("zone");
      setZone(z === "west" || z === "main" || z === "east" ? z : "all");
      const c = params.get("category") as ClinicCategory | null;
      setCategory(c && ["kham", "canlam", "capcuu", "dichvu", "hanhchinh", "daotao"].includes(c) ? c : "all");
      setOpenOnly(params.get("open") === "1");
      const r = params.get("room");
      const room = r ? roomById(r) : undefined;
      setPreview(undefined);
      setSelectedId(room?.id ?? "p404");
      setJourneyWalkActive(false);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // Track fullscreen state so the map button toggles enter/exit correctly.
  useEffect(() => {
    const onFsChange = () => {
      const fs = Boolean(document.fullscreenElement);
      setIsFullscreen(fs);
      if (!fs) {
        // Exiting via the in-fullscreen close button removes the focused node;
        // put keyboard focus back on the map frame instead of dropping it to <body>.
        requestAnimationFrame(() => {
          const active = document.activeElement;
          if (!active || active === document.body) wrapperRef.current?.focus({ preventScroll: true });
        });
      }
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  // "/" or Ctrl/Cmd+K jumps to the search box (unless typing in a field).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.("dialog")) return;
      const target = e.target as HTMLElement | null;
      const typing = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable);
      if (e.key === "Tab") tabFocusRef.current = true; // before typing guard: Tab out of search/select must still arm one-shot so guard keeps focus ring visible
      // v100: keep keyboard focus inside the fullscreen map section. Without a
      // trap, Tab past the last control lands on <body> (the rest of the page is
      // hidden behind the fullscreen element), so keyboard users lose their
      // place and cannot get back with Shift+Tab predictably. Cycle between the
      // first and last visible focusable control of the fullscreen element.
      // Runs before the typing guard so Tab out of the picker <select> is also
      // contained; browser/OS chords (Ctrl/Cmd/Alt+Tab) are never intercepted.
      if (e.key === "Tab" && !e.ctrlKey && !e.metaKey && !e.altKey && document.fullscreenElement === mapSectionRef.current) {
        const fsEl = document.fullscreenElement as HTMLElement;
        const focusables = Array.from(
          fsEl.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        ).filter((el) => el.getClientRects().length > 0 && !el.closest('[aria-hidden="true"]'));
        if (focusables.length > 0) {
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          const active = document.activeElement;
          const inside = !!active && fsEl.contains(active);
          if (e.shiftKey) {
            if (!inside || active === first) { e.preventDefault(); last.focus({ preventScroll: true }); }
          } else if (!inside || active === last) {
            e.preventDefault(); first.focus({ preventScroll: true });
          }
        }
        return;
      }
      if (typing) return;
      // v121: Escape đóng disclosure journey (ARIA APG: disclosure mở phải đóng
      // được bằng Escape). Trước đây chỉ click toggle/step mới đóng.
      if (e.key === "Escape" && journeyNavOpenRef.current) {
        e.preventDefault();
        setJourneyNavOpen(false);
        return;
      }
      if (e.key === "/" || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k")) {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
        return;
      }
      // Esc leaves fullscreen (browser native; explicit for engines that keep it).
      if (e.key === "Escape" && document.fullscreenElement) {
        document.exitFullscreen()
          .then(() => wrapperRef.current?.focus({ preventScroll: true }))
          .catch(() => {});
        return;
      }
      // `f` toggles map fullscreen only while focus is inside the map section,
      // never while typing in a field and never from header/room-list controls.
      if ((e.key === "f" || e.key === "F") && !e.altKey && !e.ctrlKey && !e.metaKey) {
        const section = mapSectionRef.current;
        const active = document.activeElement;
        const focusInMap = !!section && (section.contains(target) || section.contains(active) || document.fullscreenElement === section);
        if (focusInMap) {
          e.preventDefault();
          toggleMapFullscreen(section, wrapperRef.current);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);


  useEffect(() => {
    const rm = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onRm = () => setReducedMotion(rm.matches);
    onRm();
    rm.addEventListener("change", onRm);
    applyPreferences(readSettings());
    const coarseMq = window.matchMedia("(pointer: coarse)");
    const onCoarse = () => setIsCoarse(coarseMq.matches);
    onCoarse();
    coarseMq.addEventListener("change", onCoarse);
    return () => { rm.removeEventListener("change", onRm); coarseMq.removeEventListener("change", onCoarse); };
  }, []);

  // Audit vòng51(a): huỷ rAF đang chờ khi unmount để callback không chạy sau teardown.
  useEffect(() => () => {
    if (scrollRestoreRafRef.current !== null) cancelAnimationFrame(scrollRestoreRafRef.current);
    if (announceRafRef.current !== null) cancelAnimationFrame(announceRafRef.current);
    if (announceTimerRef.current !== null) window.clearTimeout(announceTimerRef.current);
    if (clearFocusRafRef.current !== null) cancelAnimationFrame(clearFocusRafRef.current);
  }, []);

  const selected = roomById(selectedId) ?? CLINIC_ROOMS[0];
  const schedule = board.failed ? null : board.queues?.find(row => row.room === selected.id);
  const matches = useMemo(
    () => searchRooms(query, zone, category).filter((r) => !openOnly || r.open),
    [query, zone, category, openOnly],
  );
  const sortedMatches = useMemo(() => {
    if (listSort === "relevance" || listSort === "code" || board.failed) return sortRooms(matches, listSort === "code" ? "code" : "relevance");
    const known: ClinicRoom[] = [], unknown: ClinicRoom[] = [];
    for (const room of matches) {
      const row = board.queues?.find(q => q.room === room.id);
      if (row && Number.isFinite(row.wait_minutes) && Number.isFinite(row.waiting)) {
        known.push({ ...room, waitMins: row.wait_minutes, queueNow: row.waiting });
      } else unknown.push(room);
    }
    return [...sortRooms(known, listSort), ...unknown];
  }, [matches, listSort, board.failed, board.queues]);
  // v105: searchRooms() returns a fresh array per keystroke, so `new Set(...)`
  // produced a new identity every key. The scenery effect keys on matchIds and
  // calls invalidate(), so typing re-rendered the whole scene (18 WebGL draws)
  // on 9/9 keys even when the matched rooms did not change (measured with a
  // WebGL draw counter). Cache the Set by content signature so identity only
  // changes when the match set really changes.
  const matchSig = matches.map((r) => r.id).join(",");
  // Derived from the signature alone, so the Set identity is stable while the
  // matched rooms are unchanged and there is no missing-deps disable needed.
  const matchIds = useMemo(() => new Set(matchSig ? matchSig.split(",") : []), [matchSig]);
  const filtering = query.trim() !== "" || zone !== "all" || category !== "all" || openOnly;
  const filterCount = Number(zone !== "all") + Number(category !== "all") + Number(openOnly);
  const suggestions = sortedMatches.slice(0, 5);
  const suggest = searchOpen && !!query.trim();
  const activeIndex = Math.min(searchIndex, suggestions.length - 1);
  const pickerList = useMemo(() => (filtering ? sortedMatches : CLINIC_ROOMS), [filtering, sortedMatches]);
  // Keep picker keyboard order aligned with the previous and next buttons.
  const roomGroups = useMemo(() => {
    const groups = new Map<ClinicCategory, ClinicRoom[]>();
    for (const room of pickerList) {
      const list = groups.get(room.category);
      if (list) list.push(room);
      else groups.set(room.category, [room]);
    }
    return [...groups];
  }, [pickerList]);
  const orderedRooms = useMemo(() => roomGroups.flatMap(([, rooms]) => rooms), [roomGroups]);
  const kbRoomIndex = orderedRooms.findIndex((r) => r.id === selected.id);
  const kbPrevRoom = orderedRooms.length === 0
    ? CLINIC_ROOMS[0]
    : kbRoomIndex >= 0
      ? orderedRooms[(kbRoomIndex - 1 + orderedRooms.length) % orderedRooms.length]
      : orderedRooms[orderedRooms.length - 1];
  const kbNextRoom = orderedRooms.length === 0
    ? CLINIC_ROOMS[0]
    : kbRoomIndex >= 0
      ? orderedRooms[(kbRoomIndex + 1) % orderedRooms.length]
      : orderedRooms[0];
  // Live counts on each chip: respect the other filter + the query, so a
  // count always predicts what tapping that chip will show.
  const zoneCounts = useMemo(() => {
    const base = searchRooms(query, "all", category).filter((r) => !openOnly || r.open);
    return {
      all: base.length,
      west: base.filter((r) => r.zone === "west").length,
      main: base.filter((r) => r.zone === "main").length,
      east: base.filter((r) => r.zone === "east").length,
    } as const;
  }, [query, category, openOnly]);
  const categoryCounts = useMemo(() => {
    const base = searchRooms(query, zone, "all").filter((r) => !openOnly || r.open);
    return {
      all: base.length,
      kham: base.filter((r) => r.category === "kham").length,
      canlam: base.filter((r) => r.category === "canlam").length,
      capcuu: base.filter((r) => r.category === "capcuu").length,
      dichvu: base.filter((r) => r.category === "dichvu").length,
      hanhchinh: base.filter((r) => r.category === "hanhchinh").length,
      daotao: base.filter((r) => r.category === "daotao").length,
    } as const;
  }, [query, zone, openOnly]);
  const clearFilters = () => { setQuery(""); setZone("all"); setCategory("all"); setOpenOnly(false); };
  const activeFilterSummary = [
    query.trim() ? t("clinic.filterQuery", { q: query.trim() }) : null,
    zone !== "all" ? t("clinic.filterZoneActive", { zone: zoneLabelFor(zone, locale) }) : null,
    category !== "all" ? t("clinic.filterCategoryActive", { category: categoryLabelFor(category, locale) }) : null,
    openOnly ? t("clinic.onlyOpen") : null,
  ].filter(Boolean).join(" · ");
  // ("/" and Ctrl/Cmd+K focus-search handled by the effect above.)
  const [sample,setSample] = useState(0);
  const [stepCursor,setStepCursor] = useState(0);
  const catalog = useMemo(()=>sampleCatalog(locale),[locale]);
  const standardJourney = catalog.routes[sample];
  const baseRoute = useMemo(() => buildRoute(selected.id), [selected.id]);
  const selectedStep = standardJourney.steps[stepCursor]?.roomId===selectedId ? stepCursor : standardJourney.steps.findIndex(step=>step.roomId===selectedId);
  const stopIndex = journeyWalkActive ? selectedStep : -1;
  const previousStop = stopIndex > 0 ? roomById(standardJourney.steps[stopIndex - 1].roomId) : undefined;
  const nextStop = stopIndex >= 0 ? standardJourney.steps[stopIndex + 1] : undefined;
  const activeRoute = useMemo(() => previousStop ? routeBetweenRooms(previousStop.id, selectedId) ?? baseRoute : baseRoute,
    [previousStop, selectedId, baseRoute]);
  const origin = previousStop ? `${roomNameFor(previousStop, locale)} (${previousStop.code})` : routeOriginFor(routeOriginLabel(selected), locale);
  const route = showRoute ? activeRoute : null;
  const roomJourneyInfo = useMemo(() => stopIndex < 0 ? getRoomJourney(selectedId) : {
    journey: standardJourney, index: stopIndex,
    previousRoomId: previousStop?.id, nextRoomId: nextStop?.roomId,
  }, [selectedId, stopIndex, standardJourney, previousStop, nextStop]);
  const roomJourney = useMemo(() => {
    if (!roomJourneyInfo) return null;
    return {
      journey: {
        ...roomJourneyInfo.journey,
        title: textFor(roomJourneyInfo.journey.title, locale),
        description: textFor(roomJourneyInfo.journey.description, locale),
      },
      index: roomJourneyInfo.index,
      current: roomById(selectedId) ?? CLINIC_ROOMS[0],
      prev: roomJourneyInfo.previousRoomId ? roomById(roomJourneyInfo.previousRoomId) : undefined,
      next: roomJourneyInfo.nextRoomId ? roomById(roomJourneyInfo.nextRoomId) : undefined,
    };
  }, [roomJourneyInfo, selectedId, locale]);
  const nearestRooms = useMemo(() => getNearestRooms(selectedId, 5), [selectedId]);
  const relatedRooms = useMemo(() => getRelatedRooms(selectedId, 6), [selectedId]);
  const announce = useCallback((msg: string) => {
    setAnnouncement("");
    if (announceRafRef.current !== null) cancelAnimationFrame(announceRafRef.current);
    if (announceTimerRef.current !== null) window.clearTimeout(announceTimerRef.current);
    announceRafRef.current = requestAnimationFrame(() => {
      announceRafRef.current = null;
      setAnnouncement(msg);
      // Status pill is transient: clear it so it does not sit over the map forever.
      announceTimerRef.current = window.setTimeout(() => {
        announceTimerRef.current = null;
        setAnnouncement("");
      }, 4000);
    });
  }, []);
  const prevModeRef = useRef<ClinicMode>("overview");
  // startJourneyWalk đã tự announce "Bắt đầu hành trình..." — bỏ qua announce
  // mode mặc định ngay sau đó để thông điệp hành trình không bị ghi đè.
  const suppressModeAnnounceRef = useRef(false);
  // Cùng lý do: bỏ qua announce selectedId ngay sau startJourneyWalk (effect
  // selectedId chạy trước rAF của announce hành trình và sẽ ghi đè nó).
  const suppressSelectedAnnounceRef = useRef<string | null>(null);
  useEffect(() => {
    if (prevModeRef.current === mode) return;
    prevModeRef.current = mode;
    if (suppressModeAnnounceRef.current) { suppressModeAnnounceRef.current = false; return; }
    if (mode === "walk") {
      // Touch devices have no WASD/QE keys: keep the live message short and
      // accurate for the on-screen pad (fits the narrow mobile toast).
      announce(isCoarse ? t("clinic.walkTitle") : t("clinic.announceWalkMode", { code: selected.code, name: roomNameFor(selected, locale) }));
    } else {
      announce(t("clinic.announceOverviewMode"));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);
  const firstAnnounceRef = useRef(true);
  useEffect(() => {
    if (firstAnnounceRef.current) { firstAnnounceRef.current = false; return; }
    if (suppressSelectedAnnounceRef.current === selectedId) { suppressSelectedAnnounceRef.current = null; return; }
    suppressSelectedAnnounceRef.current = null;
    const r = roomById(selectedId);
    if (!r) return;
    const routeText = activeRoute ? ` ${t("clinic.announceRoute", { origin, code: r.code, meters: activeRoute.meters, minutes: activeRoute.minutes })}` : "";
    announce(`${t("clinic.announceSelected", { code: r.code, name: roomNameFor(r, locale), status: r.open ? t("clinic.openNow") : t("clinic.closed") })}${routeText}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  // Keep the selected row visible in the list when selection comes from the
  // map, keyboard, a deep link or a filter change (not only from list clicks).
  // CHỈ cuộn khung danh sách nội bộ: scrollIntoView mặc định cuộn cả trang
  // xuống panel (ảnh proof 08/09/10 canvas trống) — tính thủ công trong listEl.
  const prevListSigRef = useRef<string | null>(null);
  const firstListEffect = useRef(true);
  const roomListRef = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const sig = `${selectedId}|${sortedMatches.map((r) => r.id).join(",")}`;
    if (prevListSigRef.current === sig) return;
    prevListSigRef.current = sig;
    if (firstListEffect.current) { firstListEffect.current = false; return; }
    const list = roomListRef.current;
    const row = selectedRowRef.current;
    const winY = window.scrollY;
    if (list && row) {
      const delta = row.offsetTop - list.clientTop - list.clientHeight / 2 + row.clientHeight / 2;
      list.scrollTo({ top: Math.max(0, delta), behavior: reducedMotion ? "auto" : "smooth" });
    }
    // Chặn mọi scroll lan xuống ancestor (scrollIntoView fallback cũ gây
    // cuộn cả trang xuống panel — ảnh proof 08/09/10). Chỉ khung list tự cuộn.
    if (window.scrollY !== winY) window.scrollTo({ left: window.scrollX, top: winY, behavior: "auto" });
  }, [selectedId, sortedMatches, reducedMotion]);
  const openCount = CLINIC_ROOMS.filter((r) => r.open).length;

  function chooseDirectoryRoom(id: string) {
    document.querySelector<HTMLDialogElement>("#clinic-room-list")?.close();
    selectRoom(id);
  }
  const selectRoom = useCallback((id: string, fly = true) => {
    void fly; // 3D: ClinicScene tự fly-to ở overview / aim ở journey-walk theo selectedId.
    // Giữ nguyên vị trí cuộn trang: click nút trong list khiến trình duyệt tự
    // cuộn trang để nút vào tầm nhìn (ảnh proof 08/09 canvas ngoài viewport).
    const winY = window.scrollY;
    setPreview(undefined);setDoorOpen(false);
    setExterior(false);
    setSelectedId(id);
    setShowRoute(true);
    setLinkCopied(false);
    if (journeyWalkActive) {
      const ids = standardJourney.steps.map((st) => st.roomId);
      if (!ids.includes(id)) setJourneyWalkActive(false);
    }
    const room = roomById(id);
    if (room) {
      const url = new URL(window.location.href);
      url.searchParams.set("room", room.id);
      window.history.replaceState(null, "", url.toString());
    }
    queueGuardedScrollRestore(winY);
  }, [journeyWalkActive, standardJourney, queueGuardedScrollRestore]);

  const handleModeChange = useCallback((next: ClinicMode, reason?: ModeRequestReason) => {
    if (next === "overview") { setGear(preferences.gear); setJourneyWalkActive(false); }
    setPreview(undefined);
    setExterior(false);
    setMode(next);
    // Vào walk bằng nút/phím 2: CHỈ respawn khi đã ở walk (tránh đệ quy
    // handleModeChange -> respawnAtOrigin -> onModeChange đồng bộ). Lần vào
    // walk đầu từ overview do CameraRig setMode áp spawn sau render.
    if (next === "walk" && mode === "walk") sceneRef.current?.respawnAtOrigin();
    // QA 2.11/3.8: bấm nút bằng chuột giữ focus ở <button> nên wrapperFocused()
    // trong controls.ts = false và WASD/1/2 không ăn. Đưa focus về wrapper 3D
    // ngay trong handler (đồng bộ, trước re-render) để bàn phím đi bộ được liền.
    if (reason === "button" || reason === "key2") wrapperRef.current?.focus({ preventScroll: true });
  }, [mode, preferences.gear]);

  function locateClinic(id: string) {
    clearFilters();
    if (cloneSource.has(id.toLowerCase())) {
      setWingTarget(id.toUpperCase());
      if (mode !== 'walk') handleModeChange('walk');
    } else {
      setWingTarget('');
      handleModeChange('overview');
      selectRoom(id);
      sceneRef.current?.flyToRoom(id);
    }
    wrapperRef.current?.focus({ preventScroll: true });
    wrapperRef.current?.scrollIntoView({ block: 'center', behavior: reducedMotion ? 'instant' : 'smooth' });
  }

  const handleSceneSelect = useCallback((id: string) => {
    selectRoom(id);
  }, [selectRoom]);

  function visitDoor(id: string, outside = false) {
    if (!roomById(id) || isForecourt(id)) return;
    if (id !== selectedId) {
      clearFilters();
      selectRoom(id);
    }
    setJourneyWalkActive(false);
    setExterior(false);
    setMode("walk");
    const alreadyOpen=preview?.station==='outside' && preview.roomId===id && doorOpen;
    const opening=!outside && allowed(id) && (access(id)==='public'||alreadyOpen);
    if(!outside && !opening) ask({id,owner});
    const enter=opening && preview?.station==='outside' && preview.roomId===id && doorOpen && clearDoor===id;
    setDoorOpen(opening);
    setPreview({ station: enter ? "inside" : "outside", roomId: id });
    wrapperRef.current?.focus({ preventScroll: true });
  }

  const stationNames=actions[locale];
  function visitStation(station: "kiosk" | "counter" | "waiting" | "chair" | "ambulance" | "locker") {
    clearFilters();
    setJourneyWalkActive(false);

    selectRoom(station === "waiting" || station==='chair' ? "p303" : station==='ambulance'?'p604':"p203");
    setExterior(false);
    setMode("walk");
    setPreview({ station, narrow: (wrapperRef.current?.clientWidth ?? 0) < 600 });
    wrapperRef.current?.focus({ preventScroll: true });
  }

  function chooseSuggestion(id: string) {
    selectRoom(id);
    if (mode === "walk" && !journeyWalkActive) {
      handleModeChange("overview");
      if (id === selectedId) sceneRef.current?.flyToRoom(id);
    }
    setSearchOpen(false);
    setFiltersOpen(false);
    wrapperRef.current?.focus({ preventScroll: true });
  }

  function startJourneyWalk() {
    const ids = standardJourney.steps.map((st) => st.roomId);
    const through = routeThroughRooms(ids);
    if (!through) { announce(t("clinic.journeyRouteError")); return; }
    clearFilters();
    setFiltersOpen(false);
    setJourneyNavOpen(false);
    setStepCursor(0);
    selectRoom(ids[0]);
    setJourneyWalkActive(true);
    if (mode === "walk" && selectedId === ids[0]) sceneRef.current?.respawnAtOrigin();
    setExterior(false);
    setMode("walk");
    suppressModeAnnounceRef.current = true;
    if (selectedId !== ids[0]) suppressSelectedAnnounceRef.current = ids[0];
    wrapperRef.current?.focus({ preventScroll: true });
    announce(t("clinic.announceJourneyStart", { title: textFor(standardJourney.title, locale), n: ids.length, meters: through.totalMeters }));
  }

  function focusDestination() {
    setExterior(false);
    if (mode === "walk") handleModeChange("overview");
    sceneRef.current?.flyToRoom(selected.id);
    wrapperRef.current?.focus({ preventScroll: true });
    announce(t("clinic.announceViewing", { code: selected.code, name: roomNameFor(selected, locale) }));
  }

  function goHome() {
    setPreview(undefined);
    setJourneyWalkActive(false);
    setGear(preferences.gear);
    setMode("overview");
    sceneRef.current?.goHomeOverview();
  }

  // --- Keyboard room picker (lane25) ---------------------------------------
  // Decision (conflict avoidance): ArrowLeft/Right pan/orbit in overview and
  // strafe in walk when the 3D wrapper is focused (controls.ts, guarded by
  // wrapperFocused()), so plain arrows are ONLY repurposed for rooms while
  // focus is inside this picker cluster. The cluster sits OUTSIDE the camera
  // wrapper <div ref={wrapperRef}>, so wrapperFocused() is false there and
  // controls.ts returns early (except its unconditional cancelFly() on
  // movement keys): WASD/QE/1/2/Home keep working exactly as before whenever
  // the wrapper (or body) has focus, and Ctrl/Cmd+K + "/" keep working
  // everywhere except typing targets (effect above). No modifier chord is
  // claimed globally. Enter/Space stay native (button click / select open).
  function stepKeyboardRoom(delta: number) {
    const list = orderedRooms;
    if (list.length === 0) return;
    const current = list.findIndex((r) => r.id === selected.id);
    const base = current >= 0 ? current : (delta > 0 ? -1 : 0);
    const next = list[(base + delta + list.length) % list.length];
    if (next) selectRoom(next.id); // flies + ?room= + live announce (selectedId effect)
  }
  function handleRoomPickerKeyDown(e: React.KeyboardEvent<HTMLElement>) {
    if (e.altKey || e.ctrlKey || e.metaKey) return; // never steal browser/OS chords
    const list = orderedRooms;
    const last = list.length - 1;
    switch (e.key) {
      case "ArrowLeft": e.preventDefault(); e.stopPropagation(); stepKeyboardRoom(-1); break;
      case "ArrowRight": e.preventDefault(); e.stopPropagation(); stepKeyboardRoom(1); break;
      case "Home": if (last < 0) return; e.preventDefault(); e.stopPropagation(); selectRoom(list[0].id); break;
      case "End": if (last < 0) return; e.preventDefault(); e.stopPropagation(); selectRoom(list[last].id); break;
      default: return; // ArrowUp/Down on <select>, Enter/Space on buttons: native behaviour
    }
  }

  function fallbackCopy(text: string, done: () => void) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      done();
    } catch {
      // Clipboard unavailable; leave the button label unchanged.
    }
    document.body.removeChild(ta);
  }

  function copyRoomLink() {
    const url = new URL(window.location.href);
    url.searchParams.set("room", selected.id);
    const text = url.toString();
    // v100: on a repeat copy the button label and the sr-only status span keep
    // the same text, so no live region changes and nothing is re-announced.
    // Route the repeat through announce(), which clears then re-sets its live
    // status (single region changes; first copy still uses the span).
    const done = () => {
      if (linkCopied) announce(t("clinic.linkCopied"));
      setLinkCopied(true);
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(done, () => fallbackCopy(text, done));
    } else {
      fallbackCopy(text, done);
    }
  }


  function toggleFullscreen() {
    toggleMapFullscreen(mapSectionRef.current, wrapperRef.current);
  }

  function zoomCentered(factor: number) {
    if (mode === "overview") sceneRef.current?.dollyBy(factor);
  }
  const zoomInDisabled = zoomLimits.atMin || mode !== "overview";
  const zoomOutDisabled = zoomLimits.atMax || mode !== "overview";
  useEffect(() => {
    if (suggest && activeIndex >= 0) document.getElementById(`clinic-option-${activeIndex}`)?.scrollIntoView({ block: "nearest" });
  }, [suggest, activeIndex]);

  // WebGL context loss is recoverable: hold a transient banner until the canvas
  // reports restoration. Stable identity keeps the scene's listener effect from
  // re-subscribing on unrelated shell renders.
  const handleContextLost = useCallback(() => setGraphicsInterrupted(true), []);
  const handleContextRestored = useCallback(() => setGraphicsInterrupted(false), []);
  const handleZoomLimits = useCallback((limits: { atMin: boolean; atMax: boolean }) => setZoomLimits(limits), []);
  const handleSceneReady = useCallback(() => setSceneReady(true), []);
  const handleSceneError = useCallback(() => setWebglError(true), []);

  const turnButtons = (
    <>
      <TurnButton direction={-1} mode={mode} sceneRef={sceneRef} />
      <TurnButton direction={1} mode={mode} sceneRef={sceneRef} />
    </>
  );

  return (
    <>
      <SkipLink />
      <MapTicketContext.Provider value={() => setTicketOpen(true)}>
      <main id="main" lang={locale} className="min-h-screen overflow-x-clip bg-[#eef3f8] text-ink">
      <a href="#clinic-room-list" onClick={e => { e.preventDefault(); openDirectory(); }} className="skip-link inline-flex min-h-[44px] items-center rounded-full bg-primary px-4 py-2 text-sm font-bold text-white shadow focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2">{t("clinic.skipRoomList")}</a>
      <style>{`
        @media (prefers-reduced-motion: reduce) {
          #clinic3d-live, .skip-link { transition: none !important; }
        }
        .skip-link { position: absolute; left: 1rem; top: -4rem; z-index: 50; transition: top .15s ease-in-out; }
        .skip-link:focus-visible { top: 1rem; }
        /* v99: the input already renders a 44px custom clear button; hide the
           browser's own search cancel X so there is only one clear affordance. */
        #clinic-room-search::-webkit-search-cancel-button,
        #clinic-room-search::-webkit-search-decoration {
          -webkit-appearance: none;
          appearance: none;
          display: none;
        }
        [data-minimap="false"] .clinic-minimap { display: none; }
        .clinic-full-view { display: flex; flex-direction: column; flex: 1 0 auto; }
        @media (min-width: 600px) and (max-height: 540px) {
          :fullscreen .clinic-mode-bar, :fullscreen .clinic-picker-bar { padding-block: 3px; }
          .clinic-full-view { display: grid; grid-template-columns: minmax(0, 1fr) 292px; }
        }
        .clinic-stage[data-floating="true"] {
          .clinic-mode-bar { background: #bdd5eb; border: 0; }
          .clinic-mode-bar button { border-radius: 999px; box-shadow: 0 1px 4px #0f172a29; }
          .clinic-full-view { display: flex; }
          .clinic-controls {
            position: absolute; inset: 0; z-index: 15; pointer-events: none;
            padding: 0; background: transparent; border: none;
          }
          .clinic-controls button, .clinic-pad > [aria-hidden] {
            pointer-events: auto; box-shadow: 0 2px 6px #0f172a40;
          }
          .clinic-pad { display: contents; }
          .clinic-pad > [aria-hidden] { position: absolute; left: 8px; bottom: 8px; opacity: .9; }
          .clinic-pad > div:not([aria-hidden]) { position: absolute; right: 8px; bottom: 108px; }
          .clinic-pad span { display: none; }
          .clinic-pad > button { position: absolute; right: 8px; bottom: 56px; width: 48px; }
          .clinic-pad > button:last-child { bottom: 8px; }
          .clinic-tools { position: absolute; top: 8px; right: 8px; flex-direction: column; }
          .clinic-controls [role="img"] {
            position: absolute; bottom: 8px; right: 8px; min-width: 0;
            max-width: calc(100% - 16px); padding-right: 10px; gap: 0;
            background: #0f172ae6; color: white; border-radius: 10px;
            font-size: 12px; box-shadow: 0 2px 6px #0f172a26;
          }
          .clinic-pad + [role="img"] { right: 64px; max-width: calc(100% - 172px); }
          .clinic-minimap { top: 8px; left: 8px; bottom: auto; max-width: 26%; }
        }
        @media (max-height: 400px) {
          :fullscreen .clinic-stage[data-floating="true"] {
            .clinic-pad > div:not([aria-hidden]) { right: 60px; bottom: 56px; }
            .clinic-tools { flex-direction: row; }
            .clinic-minimap { left: 108px; max-width: 54px; }
          }
        }
        @media (max-width: 359px) {
          .clinic-stage[data-floating="true"] .clinic-pad + [role="img"] {
            font-size: 11px; padding-right: 6px;
          }
          .clinic-stage[data-floating="true"] .clinic-pad + [role="img"] span:first-child {
            font-size: 12px; padding-inline: 5px;
          }
          .clinic-mode-bar { padding-inline: 3px; gap: 2px; }
          .clinic-mode-bar [role="group"] button { padding-inline: 5px; }
        }
        #clinic-room-title, #clinic-room-list { scroll-margin-top: 1rem; }
      `}</style>

      {/* Header */}
      <header className="relative z-40 border-b border-border bg-white/95 shadow-[0_1px_0_0_rgba(15,23,42,0.04)] backdrop-blur">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-x-3 gap-y-0.5 px-3 pt-1 pb-0.5 sm:gap-y-1.5 sm:px-4 sm:py-3">
          <Link href="/" className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-canvas active:bg-surface-muted focus:outline-none focus-visible:ring-2 focus:ring-emerald-500">
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" /> {t("clinic.home")}
          </Link>
          <div className="flex min-w-0 flex-1 items-center gap-2.5">

            <div className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-lg shadow-emerald-200 sm:flex">
              <MapPin className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-base font-extrabold leading-tight tracking-tight sm:text-lg">{t("clinic.pageTitle")}</h1>
              <p className="hidden text-xs font-medium text-ink-muted sm:block">
                {t("clinic.headerMeta3d", { rooms: CLINIC_ROOMS.length, open: openCount })}
              </p>
              <p className="truncate text-[11px] font-medium leading-snug text-ink-muted sm:hidden" aria-hidden="true">
                {t("clinic.headerMetaShort", { rooms: CLINIC_ROOMS.length, open: openCount })}
              </p>
            </div>
          </div>
          <Link prefetch={false} href={`/clinic-2d/classic?room=${selected.id}`} aria-label={t("clinic.map2dLabel")} title={t("clinic.map2dLabel")} className="ml-auto inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 px-2 text-sm font-bold text-emerald-800 hover:bg-emerald-100">2D</Link>
          <div className="flex w-full items-center gap-2 md:w-auto">
          <div className="relative min-w-0 flex-1 md:w-64 md:flex-none"
            onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setSearchOpen(false); }}>
            <label htmlFor="clinic-room-search" className="sr-only">{t("clinic.searchLabel")}</label>
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
            <input
              id="clinic-room-search"
              ref={searchRef}
              type="search" enterKeyHint="search" autoComplete="off" name="clinic-room-search"
              inputMode="search" spellCheck={false} maxLength={80}
              value={query}
              role="combobox" aria-autocomplete="list" aria-expanded={suggest}
              aria-controls={suggest ? "clinic-suggestions" : undefined}
              aria-activedescendant={suggest && activeIndex >= 0 ? `clinic-option-${activeIndex}` : undefined}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => { setQuery(e.target.value); setSearchOpen(true); setSearchIndex(0); }}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return;
                if (e.key === "Escape" && suggest) {
                  e.preventDefault(); setSearchOpen(false);
                } else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && suggestions.length && query.trim()) {
                  e.preventDefault();
                  setSearchOpen(true);
                  setSearchIndex(suggest ? (activeIndex + (e.key === "ArrowDown" ? 1 : -1) + suggestions.length) % suggestions.length : 0);
                } else if (e.key === "Enter" && suggestions.length) {
                  e.preventDefault(); chooseSuggestion(suggestions[suggest ? activeIndex : 0].id);
                }
              }}
              aria-describedby="clinic-room-result-count" placeholder={t("clinic.searchPlaceholder")}
              className={`w-full rounded-full border border-border-strong bg-surface py-2 pl-9 pr-12  min-h-[44px] text-base sm:text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 placeholder:text-ink-subtle`}
            />
            {query && (
              <button
                type="button" onClick={() => { setQuery(""); setSearchIndex(0); focusSearchAfterClear(); }}
                className={`absolute right-1 top-1/2  flex h-[44px] w-[44px] -translate-y-1/2 items-center justify-center rounded-full text-ink-muted hover:text-slate-800 focus:outline-none focus-visible:ring-2 focus:ring-emerald-500`}
                aria-label={t("clinic.clearSearch")}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
            {!query && !filtering && (
              <kbd aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded border border-border-strong bg-canvas px-1.5 py-0.5 text-[11px] font-bold text-slate-700 sm:block" title={t("clinic.searchShortcutTitle")}>/</kbd>
            )}
            {suggest && (
              <ul id="clinic-suggestions" role="listbox" aria-label={t("clinic.searchLabel")}
                className="absolute inset-x-0 top-full z-50 mt-1 max-h-[42dvh] overflow-y-auto rounded-xl border border-border bg-white p-1 shadow-lg">
                {suggestions.length === 0 && <li role="option" aria-disabled="true" aria-selected={false} className="p-3 text-sm">{t("clinic.listEmpty")}</li>}
                {suggestions.map((room, i) => (
                  <li key={room.id} id={`clinic-option-${i}`} role="option" aria-selected={i === activeIndex}
                    onMouseDown={(e) => e.preventDefault()} onClick={() => chooseSuggestion(room.id)}
                    className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-sm hover:bg-slate-100 aria-selected:bg-emerald-50 aria-selected:text-emerald-900">
                    <strong className="shrink-0 rounded-md bg-slate-900 px-1.5 py-1 text-xs text-white">{room.code}</strong>
                    <span className="min-w-0">
                      <span className="block font-bold leading-tight">{roomNameFor(room, locale)}</span>
                      <span className="block text-xs leading-5 text-slate-700">{categoryShortFor(room.category, locale)} · {isForecourt(room.id) ? t("clinic.forecourt") : zoneShortFor(room.zone, locale)}</span>
                    </span>
                    {!room.open && <span className="ml-auto text-xs">{t("clinic.closed")}</span>}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <DirectoryButton />
          </div>
        </div>
        {/* Filters */}
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-2 px-3 pb-2 sm:px-4">
          <button type="button" aria-expanded={filtersOpen} aria-controls="clinic-filters" onClick={() => setFiltersOpen(!filtersOpen)}
            className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-border-strong px-2 text-sm font-semibold aria-expanded:bg-slate-100">
            {category === "all" ? t("clinic.filters") : categoryShortFor(category, locale)}{filterCount > 0 && ` (${filterCount})`} <ChevronDown aria-hidden="true" className="h-4 w-4" />
          </button>
          {filtering && <button type="button" onClick={() => { clearFilters(); focusSearchAfterClear(); }} className="min-h-11 px-1 text-sm font-bold text-blue-700 underline">{t("clinic.clearFilters")}</button>}
          <div id="clinic-filters" hidden={!filtersOpen} className="order-last w-full space-y-2 rounded-xl bg-slate-50 p-2">
          <div role="group" aria-label={t("clinic.filterZone")} className="flex flex-wrap items-center gap-1.5 sm:flex-wrap">
          <span aria-hidden="true" className="text-[11px] font-bold uppercase tracking-wide text-ink-muted sm:inline">{t("clinic.zoneLabel")}</span>
          {([['all', t("clinic.allLabel"), t("clinic.allZones")], ['west', zoneShortFor("west", locale), zoneLongFor("west", locale)], ['main', zoneShortFor("main", locale), zoneLongFor("main", locale)], ['east', zoneShortFor("east", locale), zoneLongFor("east", locale)]] as const).map(([v, label, srLabel]) => (
            <button
              key={v}
              type="button" onClick={() => setZone(v)}
              disabled={zoneCounts[v] === 0 && zone !== v}
              aria-pressed={zone === v}
              title={zoneCounts[v] === 0 && zone !== v ? t("clinic.filterNoneTitle") : srLabel}
              className={`inline-flex min-h-[44px] items-center rounded-full px-3 py-1 text-[11px] font-bold transition motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-1 sm:px-3.5 sm:text-xs disabled:cursor-not-allowed disabled:opacity-40 ${zone === v ? "bg-primary text-white shadow-sm ring-1 ring-emerald-700" : "border border-border-strong bg-surface text-slate-700 hover:bg-canvas active:bg-surface-muted"}`}
            >
              <span aria-hidden="true" className="inline-flex items-center gap-1">{zone === v && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}{label}<span className={`rounded-full px-1.5 py-px text-[11px] font-extrabold tabular-nums ${zone === v ? "bg-white text-emerald-800" : "bg-surface-muted text-slate-700"}`}>{zoneCounts[v]}</span></span><span className="sr-only">{t("clinic.filterOptionSr", { label: srLabel, n: zoneCounts[v] })}</span>
            </button>
          ))}
          </div>
          <div role="group" aria-label={t("clinic.filterCategory")} className="flex flex-wrap items-center gap-1.5 sm:flex-wrap">
          <span aria-hidden="true" className="text-[11px] font-bold uppercase tracking-wide text-ink-muted sm:inline">{t("clinic.categoryLabel")}</span>
          {([['all', t("clinic.allLabel"), t("clinic.allCategories")], ['kham', categoryShortFor("kham", locale), categoryLongFor("kham", locale)], ['canlam', categoryShortFor("canlam", locale), categoryLongFor("canlam", locale)], ['capcuu', categoryShortFor("capcuu", locale), categoryLongFor("capcuu", locale)], ['dichvu', categoryShortFor("dichvu", locale), categoryLongFor("dichvu", locale)], ['hanhchinh', categoryShortFor("hanhchinh", locale), categoryLongFor("hanhchinh", locale)], ['daotao', categoryShortFor("daotao", locale), categoryLongFor("daotao", locale)]] as const).map(([v, label, srLabel]) => (
            <button
              key={v}
              type="button" onClick={() => setCategory(v)}
              disabled={categoryCounts[v] === 0 && category !== v}
              aria-pressed={category === v}
              title={categoryCounts[v] === 0 && category !== v ? t("clinic.filterNoneTitle") : srLabel}
              className={`inline-flex min-h-[44px] items-center rounded-full px-3 py-1 text-[11px] font-bold transition motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-1 sm:px-3.5 sm:text-xs disabled:cursor-not-allowed disabled:opacity-40 ${category === v ? "bg-primary text-white shadow-sm ring-1 ring-emerald-700" : "border border-border-strong bg-surface text-slate-700 hover:bg-canvas active:bg-surface-muted"}`}
            >
              <span aria-hidden="true" className="inline-flex items-center gap-1">{category === v && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}{label}<span className={`rounded-full px-1.5 py-px text-[11px] font-extrabold tabular-nums ${category === v ? "bg-white text-emerald-800" : "bg-surface-muted text-slate-700"}`}>{categoryCounts[v]}</span></span><span className="sr-only">{t("clinic.filterOptionSr", { label: srLabel, n: categoryCounts[v] })}</span>
            </button>
          ))}
          </div>
          <div role="group" aria-label={t("clinic.filterOpen")} className="flex flex-wrap items-center gap-1.5 sm:flex-wrap">
            <button
              type="button" onClick={() => setOpenOnly((v) => !v)}
              aria-pressed={openOnly}
              aria-label={t("clinic.onlyOpen")}
              title={t("clinic.onlyOpen")}
              className={`inline-flex min-h-[44px] items-center rounded-full px-3 py-1 text-[11px] font-bold transition motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-1 sm:px-3.5 sm:text-xs ${openOnly ? "bg-primary text-white shadow-sm ring-1 ring-emerald-700" : "border border-border-strong bg-surface text-slate-700 hover:bg-canvas active:bg-surface-muted"}`}
            >
              <span aria-hidden="true" className="inline-flex items-center gap-1">{openOnly && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}{t("clinic.openNow")}<span className={`rounded-full px-1.5 py-px text-[11px] font-extrabold tabular-nums ${openOnly ? "bg-white text-emerald-800" : "bg-surface-muted text-slate-700"}`}>{openCount}</span></span><span className="sr-only">{t("clinic.openOnlySr", { n: openCount })}</span>
            </button>
          </div>
          </div>
          {!filtersOpen && mode === "overview" && (
            <div className="hidden items-center gap-1 lg:flex" role="group" aria-label={t("clinic.filterZone")}>
              {(["west", "main", "east"] as const).map(v => (
                <button type="button" key={v} aria-pressed={zone === v} disabled={!zoneCounts[v] && zone !== v}
                  className="min-h-11 rounded-lg px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 aria-pressed:bg-emerald-700 aria-pressed:text-white disabled:opacity-50"
                  onClick={() => setZone(zone === v ? "all" : v)}>
                  {zoneShortFor(v, locale)} · {zoneCounts[v]}
                </button>
              ))}
            </div>
          )}
          <span className="hidden min-w-0 flex-1 text-xs font-semibold text-ink-muted 2xl:block">{mode === "walk" ? t("clinic.hintWalk") : t("clinic.hintOverview")}</span>
          <span id="clinic-room-result-count" role="status" aria-live="polite" title={filtering ? activeFilterSummary : undefined} className="mr-auto text-xs font-semibold text-ink-muted max-sm:sr-only">{t("clinic.resultsCount", { n: matches.length })}</span>
          {/* zoom controls */}
          <div role="group" aria-label={t("clinic.zoomControls")} className="flex shrink-0 items-center gap-1.5 ml-auto">
            <button
              type="button" onClick={() => zoomCentered(0.75)}
              className={`flex h-11 w-11 items-center justify-center rounded-lg border border-border-strong bg-surface shadow focus:outline-none focus-visible:ring-2 focus:ring-emerald-500 ${zoomInDisabled ? "cursor-not-allowed opacity-45" : "hover:bg-canvas active:bg-surface-muted"}`}
              aria-label={t("clinic.zoomIn")} aria-keyshortcuts="+" aria-disabled={zoomInDisabled || undefined} title={mode === "walk" ? t("clinic.walkTitle") : zoomLimits.atMin ? t("clinic.zoomAtMax") : t("clinic.zoomInTitle")}
            >
              <Plus className="h-5 w-5" aria-hidden="true" />
            </button>
            <button
              type="button" onClick={() => zoomCentered(1.33)}
              className={`flex h-11 w-11 items-center justify-center rounded-lg border border-border-strong bg-surface shadow focus:outline-none focus-visible:ring-2 focus:ring-emerald-500 ${zoomOutDisabled ? "cursor-not-allowed opacity-45" : "hover:bg-canvas active:bg-surface-muted"}`}
              aria-label={t("clinic.zoomOut")} aria-keyshortcuts="-" aria-disabled={zoomOutDisabled || undefined} title={mode === "walk" ? t("clinic.walkTitle") : zoomLimits.atMax ? t("clinic.zoomAtMin") : t("clinic.zoomOutTitle")}
            >
              <Minus className="h-5 w-5" aria-hidden="true" />
            </button>
            <button
              type="button" onClick={toggleFullscreen}
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-border-strong bg-surface shadow hover:bg-canvas active:bg-surface-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              aria-label={isFullscreen ? t("clinic.fullscreenExit") : t("clinic.fullscreenEnter")} aria-keyshortcuts="f"
              title={isFullscreen ? t("clinic.fullscreenExitTitle") : t("clinic.fullscreenEnterTitle")}
            >
              {isFullscreen ? <Shrink className="h-5 w-5" aria-hidden="true" /> : <Scan className="h-5 w-5" aria-hidden="true" />}
            </button>
            <button
              type="button" onClick={goHome}
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-border-strong bg-surface shadow hover:bg-canvas active:bg-surface-muted focus:outline-none focus-visible:ring-2 focus:ring-emerald-500"
              aria-label={t("clinic.homeView")} aria-keyshortcuts="0" title={t("clinic.homeViewTitle")}
            >
              <Maximize2 className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

        </div>
      </header>

      <div className="mx-auto max-w-[1500px] px-3 pt-2 sm:px-4">
        <nav aria-label={t("clinic.journeyNavAria")} className="rounded-xl border border-border bg-white px-2 py-1">
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button" onClick={() => setJourneyNavOpen((v) => !v)}
              aria-expanded={journeyNavOpen} aria-controls="clinic3d-journey-steps"
              className="inline-flex min-h-11 items-center gap-1 rounded-lg px-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100 sm:text-sm"
            >
              <ChevronDown className={`h-4 w-4 shrink-0 ${journeyNavOpen ? (reducedMotion ? "rotate-180" : "rotate-180 transition-transform") : (reducedMotion ? "" : "transition-transform")}`} aria-hidden="true" />
              {t("clinic.journeyTitle")}
            </button>
            <span className="hidden text-xs font-semibold text-ink-muted lg:inline">{standardJourney.steps.map(s=>s.roomId.toUpperCase()).join(' → ')}</span>
            <button type="button" onClick={journeyWalkActive ? goHome : startJourneyWalk} className="ml-auto inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3 text-xs font-bold text-white hover:bg-emerald-800 sm:text-sm">
              <Footprints className="h-4 w-4 shrink-0" aria-hidden="true" /> {journeyWalkActive ? t("clinic.endTour") : t("clinic.journeyCta")}
            </button>
          </div>
          <label className="mt-1 flex min-w-0 flex-wrap items-center gap-2 text-xs font-semibold text-ink-muted">
            {catalog.choose}
            <select data-sample-mode value={sample} className="min-h-11 w-full min-w-0 max-w-full sm:w-auto sm:flex-1 rounded-xl border border-border bg-surface px-2 text-sm text-ink" onChange={e=>{
            wrapperRef.current?.dispatchEvent(new Event('clinic-stop-tour'));
            setJourneyWalkActive(false);setStepCursor(0);setSample(Number(e.target.value));
          }}>{catalog.routes.map(({title,id},i)=><option key={id} value={i}>{i+1}. {title}</option>)}</select></label>
          <ol id="clinic3d-journey-steps" className={`gap-1.5 overflow-x-auto overscroll-x-contain pb-1 ${journeyNavOpen ? "mt-2 flex flex-wrap" : "hidden"}`} aria-label={t("clinic.journeyStepsAria", { title: textFor(standardJourney.title, locale) })}>
            {standardJourney.steps.map((step, i) => {
              const room = roomById(step.roomId);
              const isCurrent = selectedStep === i;
              const stepAria = t("clinic.journeyStepAria", { n: i + 1, role: textFor(step.role, locale), code: room?.code ?? step.roomId, name: room ? roomNameFor(room, locale) : "" });
              return (
                <li key={`${step.roomId}-${i}`} className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => { setStepCursor(i); selectRoom(step.roomId); setJourneyNavOpen(false); }}
                    aria-current={isCurrent ? "step" : undefined}
                    aria-label={`${stepAria}${step.note ? `. ${textFor(step.note, locale)}` : ""}`}
                    className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-extrabold shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-600 focus-visible:ring-offset-2 ${isCurrent ? "bg-violet-700 text-white" : "border border-violet-300 bg-surface text-violet-900 hover:bg-violet-100 active:bg-violet-200"}`}
                  >
                    <span aria-hidden="true" className="rounded-full bg-slate-900 px-1.5 py-0.5 text-[11px] font-extrabold text-white">{room?.code ?? step.roomId}</span>
                    <span className="">{textFor(step.role, locale)}</span>
                  </button>
                  {i < standardJourney.steps.length - 1 ? <span aria-hidden="true" className="text-violet-500">→</span> : null}
                </li>
              );
            })}
          </ol>
        </nav>
      </div>

      <div className="mx-auto grid max-w-[1500px] grid-cols-1 gap-3 px-3 py-2 sm:gap-4 sm:px-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        {/* Map */}
        <section ref={mapSectionRef} aria-label={t("clinic.map3dLabel")} className={`relative min-w-0 overflow-hidden rounded-2xl border border-border-strong bg-[#dbeafe] shadow-sm lg:self-start ${isFullscreen ? "flex h-full min-h-0 flex-col overflow-y-auto [&>*]:shrink-0" : ""}`}>
          {ticketOpen && <MapTicketDialog close={() => setTicketOpen(false)} />}
          {isFullscreen && <SessionBar fullscreen />}
          {card && <CardSummary card={card} grant={visit?.grant}/>}
          {pendingDoor && <DoorCard key={pendingDoor} code={pendingDoor.toUpperCase()} card={card} signedIn={!!owner}
            name={pendingRoom ? roomNameFor(pendingRoom,locale) : (locale==='vi'?pendingWard?.vi:pendingWard?.en) ?? ''}
            close={()=>ask(undefined)}
            check={()=>refresh(pendingDoor.toUpperCase(),access(pendingDoor)==='clinical' && visit?.grant===pendingDoor.toUpperCase()?visit.id:undefined)}
            open={()=>{
              ask(undefined);
              if (pendingWard) {
                if (level.at===pendingDoor) requestWing(pendingDoor);
              } else if(preview?.station==='outside' && preview.roomId===pendingDoor) setDoorOpen(true);
            }}/>}
          {portal && patient && <div className="border-b border-border bg-surface px-3 py-2 text-sm text-ink" role="status">
            <strong>{patient ? t('sections.patient.title') : t(`login.role.${portal.role}`)}</strong> · {patient ? ({vi:'Đang dùng quyền bệnh nhân. Đăng xuất bệnh nhân để dùng quyền nhân viên.',en:'Patient mode. Sign out of the patient account to use employee access.',fr:'Mode patient. Déconnectez le patient pour accéder au mode personnel.',es:'Modo paciente. Cierra la sesión del paciente para usar la del personal.',zh:'患者模式。退出患者账号后才能使用员工权限。',hi:'मरीज़ मोड। कर्मचारी अधिकारों के लिए मरीज़ खाते से साइन आउट करें।'})[locale] : assigned?.length ? assigned.join(' · ') : label[5]}
          </div>}
          <RoomAlerts onLocate={(visitId, id) => {
            const url = new URL(window.location.href);
            url.searchParams.set("visit", String(visitId));
            window.history.replaceState(null, "", url);
            visitModel?.choose(String(visitId));
            locateClinic(id);
          }} />
          <MyVisit model={visitModel} onCheck={() => setTicketOpen(true)} hours={board.failed ? undefined : board.queues?.find(row => row.room === visit?.room?.toLowerCase())?.timing} onLocate={(id) => {
            locateClinic(id);
          }} />
          <CallTicker lines={board.lines} reduced={reducedMotion} state={boardState} paused={!preferences.ticker || reducedMotion}
            toggle={()=>savePreferences({...preferences,gear,floating,follow,locked,ticker:!preferences.ticker})}
            locate={locateClinic}/>
          <AutoRoute catalog={catalog} title={standardJourney.title} view={wrapperRef} ready={!upstairs && sceneReady && !webglError && !graphicsInterrupted && !ticketOpen && !asset && !settingsOpen && !seated}
            selected={selectedId} walk={mode==='walk'} visit={visit} steps={standardJourney.steps} go={(id,index)=>{
              setStepCursor(index);clearFilters(); setJourneyWalkActive(false); setPreview(undefined); setExterior(false);
              selectRoom(id); setMode('walk'); setShowRoute(true);
              wrapperRef.current?.focus({preventScroll:true});
            }}/>
          {!isFullscreen && <Presence/>}
          <WeatherBar ready={sceneReady && !graphicsInterrupted && !webglError} weather={weather} exterior={exterior} toggle={()=>{
            sceneRef.current?.goHomeOverview(!exterior);
            setExterior(!exterior);
          }} shutter={mode==='overview'?()=>visitDoor('p702',true):undefined}/>
          <div className="clinic-stage relative flex flex-auto flex-col" data-floating={floating && !webglError && !graphicsInterrupted}>
          <div className="clinic-mode-bar sticky top-0 z-30 flex shrink-0 items-center justify-between gap-1 border-b border-border bg-surface-muted p-1.5 sm:p-2">
            <div className="flex flex-wrap gap-1 sm:gap-2" role="group" aria-label={t("clinic.modeGroup")}>
              <button
                type="button"
                onClick={() => handleModeChange("overview", "button")}
                aria-pressed={mode === "overview"}
                aria-keyshortcuts="1"
                className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-extrabold sm:px-3.5 sm:text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 ${mode === "overview" ? "bg-primary text-white" : "border border-border-strong bg-surface text-slate-800 hover:bg-canvas active:bg-surface-muted"}`}
              >
                <Eye className="hidden h-4 w-4 shrink-0 sm:inline" aria-hidden="true" /> {t("clinic.modeOverview")}
              </button>
              <button
                type="button"
                onClick={() => handleModeChange("walk", mode === "walk" ? "key2" : "button")}
                aria-pressed={mode === "walk"}
                aria-keyshortcuts="2"
                className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-extrabold sm:px-3.5 sm:text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 ${mode === "walk" ? "bg-primary text-white" : "border border-border-strong bg-surface text-slate-800 hover:bg-canvas active:bg-surface-muted"}`}
              >
                <Footprints className="hidden h-4 w-4 shrink-0 sm:inline" aria-hidden="true" /> {t("clinic.modeWalk")}
              </button>
              {mode === "walk" && (
                <button type="button" data-speed={speed} aria-label={t("clinic.run") + " " + speed + "×. " + t("clinic.runHint")} title={t("clinic.runHint")}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-xl border border-border-strong bg-surface px-2 text-xs font-extrabold text-ink focus-visible:ring-2 focus-visible:ring-emerald-600 data-[speed=3]:border-blue-800 data-[speed=3]:bg-blue-800 data-[speed=3]:text-white data-[speed=5]:border-amber-400 data-[speed=5]:bg-amber-400 data-[speed=5]:text-slate-950 sm:px-3 sm:text-sm"
                  onClick={() => {
                    setGear(value => value === 1 ? 3 : value === 3 ? 5 : 1);
                    wrapperRef.current?.focus({ preventScroll: true });
                  }}>
                  <Gauge size={16} aria-hidden="true" /><span className="hidden sm:inline">{t("clinic.run")}</span>
                  <span aria-hidden="true" className="tabular-nums">{speed}×</span>
                </button>
              )}
            </div>
            {mode === "walk" && !isCoarse && (
              <>
              <button type="button" data-view-lock aria-keyshortcuts="L" aria-label={lockAction}
                title={lockAction + " (L)"} onClick={() => { setLocked(value => !value); wrapperRef.current?.focus({preventScroll: true}); }}
                className={`flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border px-2 text-sm font-bold ${locked ? "border-amber-500 bg-amber-400 text-slate-950" : "border-border bg-surface text-ink"}`}>
                {locked ? <Lock size={18} aria-hidden="true" /> : <LockOpen size={18} aria-hidden="true" />}
                <span className="hidden xl:inline">{lockAction}</span><kbd className="hidden font-sans sm:inline">L</kbd>
              </button>
              <button type="button" data-look-toggle disabled={locked} aria-pressed={!locked && follow} aria-label={look[0]} aria-keyshortcuts="M"
                title={look.join(" / ") + " (M)"} onClick={() => { setFollow(value => !value); wrapperRef.current?.focus({ preventScroll: true }); }}
                className={`hidden min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl border px-2 text-sm font-bold sm:flex disabled:opacity-50 ${!locked && follow ? "border-emerald-700 bg-emerald-700 text-white" : "border-border bg-surface text-ink"}`}>
                <Mouse size={18} aria-hidden="true" /><span className="hidden 2xl:inline">{look[follow ? 0 : 1]} · M</span>
              </button>
              </>
            )}
            <button type="button" data-map-settings aria-haspopup="dialog" title={settingsText[locale][0]} aria-label={settingsText[locale][0]}
              onClick={() => { releaseStick(); setShift(false); setSettingsOpen(true); }}
              className="ml-auto flex h-11 shrink-0 items-center justify-center gap-1 rounded-xl border border-border-strong bg-surface px-3 text-sm font-bold text-ink shadow-sm hover:bg-canvas">
              <Settings size={19} aria-hidden="true"/><span className="hidden xl:inline">{settingsText[locale][0]}</span>
            </button>
            <button type="button" onClick={toggleLayout}
              aria-label={t(floating ? "clinic.dockControls" : "clinic.floatControls")}
              title={t(floating ? "clinic.dockControls" : "clinic.floatControls")}
              className="clinic-layout-toggle hidden sm:flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border-strong bg-surface text-ink shadow-sm hover:bg-canvas focus-visible:ring-2 focus-visible:ring-emerald-500">
              {floating ? <PanelBottom size={20} aria-hidden="true" /> : <Gamepad2 size={20} aria-hidden="true" />}
            </button>
            {isFullscreen && (
              <button
                type="button" onClick={toggleFullscreen}
                className="shrink-0 flex h-11 w-11 items-center justify-center rounded-lg border border-border-strong bg-surface shadow hover:bg-canvas active:bg-surface-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                aria-label={t("clinic.fullscreenExit")}
                title={t("clinic.fullscreenExitTitle")}
              >
                <Shrink className="h-5 w-5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className={isFullscreen ? "clinic-full-view relative" : "relative"}>
            <div
              ref={wrapperRef}
              data-granted={visit?.grant??''} data-card-rooms={assigned?.join(',')??''} data-room-permitted={allowed(front||selected.id)} data-clear={doorOpen?clearDoor:''} data-at={level.at} data-bench={bench||''} data-bench-room={chair?.code||''} data-resting={resting} data-bed={bedIndex||''} data-unlocked={ready===wingOpen?ready:''} data-zone={level.zone} data-floor={level.floor} data-near={level.near} data-checkpoint={reached?selectedId:''} data-guide={guide} data-room={selectedId} data-third={preferences.third} data-fov={preferences.fov}
              data-wheelchair={wheelchair} data-seated={seated||!!bench}
              data-look={mode === "walk" && locked ? "locked" : mode === "walk" && follow && !asset ? "follow" : "drag"}
              data-paused={ticketOpen || !!asset || settingsOpen || !!pendingDoor}
              data-sensitivity={preferences.sensitivity}
              data-invert={preferences.invert}
              data-steady={preferences.steady}
              data-minimap={preferences.minimap}
              tabIndex={0}
              role="group"
              aria-label={`${t("clinic.viewportAria")} ${mode === "walk" ? t("clinic.modeAriaWalk") : t("clinic.modeAriaOverview")}`}
              aria-describedby="clinic3d-kb-help clinic3d-scene-desc"
              className={`relative w-full touch-none select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-inset ${isFullscreen ? "min-h-[144px] flex-1" : "min-h-[clamp(320px,46dvh,440px)] max-h-[62vh] aspect-[1216/812] lg:aspect-auto lg:h-[clamp(420px,100dvh_-_350px,850px)] lg:max-h-none lg:min-h-[420px]"}`}
            >
              <p id="clinic3d-scene-desc" className="sr-only">
                {t("clinic.sceneDesc3d", { n: CLINIC_ROOMS.length })}
              </p>
              <SceneBoundary onError={handleSceneError}>
                <ClinicScene
                  onClear={onClear} allowed={allowed} wingOpen={wingOpen} wingReady={wingReady} onWing={onWing} onWardSeat={sitOutside} onItem={setItem} values={values} level={level} busyRooms={board.busyRooms}
                  calls={calls} lines={board.lines} boardState={boardState}
                  exterior={exterior && mode==='overview'} climate={climate(weather.data)} night={weather.data?.night??false} weather={weather.data?.kind??'clear'}
                  preferences={preferences} reached={reached} seated={seated} wheelchair={wheelchair} target={target} onTarget={setTarget}
                  onAsset={interact}
                  onDoor={visitDoor}
                  doorOpen={doorOpen}
                  preview={preview}
                  ref={sceneRef}
                  selectedId={selected.id}
                  matchIds={matchIds}
                  filtering={filtering}
                  route={activeRoute}
                  showRoute={showRoute}
                  mode={mode}
                  speed={speed}
                  reducedMotion={reducedMotion}
                  initialRoomId={initialRoomId}
                  longWaitLabel={t("clinic.longWait")}
                  locale={locale}
                  journeyWalkActive={journeyWalkActive}
                  wrapperRef={wrapperRef}
                  onSelectRoom={handleSceneSelect}
                  onModeChange={handleModeChange}
                  onZoomLimitChange={handleZoomLimits}
                  announce={announce}
                  onReady={handleSceneReady}
                  onError={handleSceneError}
                  onContextLost={handleContextLost}
                  onContextRestored={handleContextRestored}
                />
              </SceneBoundary>
              {chair && <button type="button" data-rise-in-view onClick={()=>setChair(undefined)} className="absolute left-1/2 top-3 z-20 min-h-11 -translate-x-1/2 rounded-xl bg-emerald-800 px-3 text-sm font-bold text-white shadow-lg">
                {chair.code} · 0{chair.number} · {walkWords[locale][6]}
              </button>}
              {mode==='walk' && !seated && !chair && level.near===0 && guide!=='walking' && <button type="button" data-call-panel className="absolute left-1/2 top-2 z-20 min-h-11 -translate-x-1/2 rounded-xl border border-white/60 bg-slate-950/95 px-3 text-xs font-bold text-white shadow-lg" onClick={()=>wrapperRef.current?.dispatchEvent(new CustomEvent('clinic-use-core',{detail:0}))}>↕ {chooseFloorLabel(locale)}</button>}
              {mode==='walk' && !seated && preferences.hints && sceneReady && !webglError && <span aria-hidden="true" className={'pointer-events-none absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 rounded-full border border-slate-900 shadow '+(target?'size-3 bg-teal-300':'size-1.5 bg-white')}/>}
              {webglError ? (
                <div role="alert" className="absolute inset-x-3 flex flex-col items-start gap-2 top-3 z-40 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-semibold text-red-900 shadow">
                  {t("clinic.webglError")}
                  <ClassicMapLink selectedId={selected.id} />
                </div>
              ) : graphicsInterrupted ? (
                <div role="status" aria-live="polite" className="absolute inset-x-3 flex flex-col items-start gap-2 top-3 z-40 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900 shadow">
                  {t("clinic.webglRecovering")}
                  <ClassicMapLink selectedId={selected.id} />
                </div>
              ) : !sceneReady ? (
                <div className="absolute inset-0 z-20 flex flex-col gap-3 items-center justify-center bg-[#dbeafe]" role="status">
                  <p className="rounded-full bg-white/90 px-4 py-2 text-sm font-bold text-slate-700 shadow">{t("clinic.loading3d")}</p>
                  <ClassicMapLink selectedId={selected.id} />
                </div>
              ) : null}
            </div>

            <div id="clinic3d-live" role="status" aria-live="polite" className="sr-only">
              {announcement}
            </div>
            <div className="clinic-controls flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border bg-surface px-2 py-1.5">
              {touchWalk && !seated && !chair && (
                <div className="clinic-pad grid w-full select-none grid-cols-[92px_minmax(92px,1fr)_56px] gap-1 sm:max-w-[272px]">
                  <div
                    aria-hidden="true"
                    data-joystick="" data-boost={boost} title={t("clinic.runHint")}
                    className="relative row-span-2 flex h-[92px] w-[92px] touch-none items-center justify-center rounded-full border border-white/70 bg-slate-950/75 text-white shadow-inner data-[boost=true]:ring-2 data-[boost=true]:ring-amber-400"
                    onPointerDown={(e) => {
                      if (stick.current !== null) return;
                      stick.current = e.pointerId;
                      e.currentTarget.setPointerCapture(e.pointerId);
                    }}
                    onPointerMove={(e) => {
                      if (stick.current !== e.pointerId || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
                      const r = e.currentTarget.getBoundingClientRect();
                      const dx = ((e.clientX - (r.left + r.width / 2)) / (r.width / 2));
                      const dy = ((e.clientY - (r.top + r.height / 2)) / (r.height / 2));
                      const len = Math.hypot(dx, dy);
                      const scale = len <= .12 ? 0 : Math.min(1, (len - .12) / .88) / len;
                      const nx = dx * scale, ny = dy * scale;
                      setBoost(previous => -dy >= (previous ? 1.05 : 1.25));
                      setJoy({ x: nx, y: ny });
                      sceneRef.current?.setTouchMove({ forward: -ny, strafe: nx });
                    }}
                    onPointerUp={(e) => { if (stick.current === e.pointerId) releaseStick(); }}
                    onPointerCancel={(e) => { if (stick.current === e.pointerId) releaseStick(); }}
                    onLostPointerCapture={(e) => { if (stick.current === e.pointerId) releaseStick(); }}
                  >
                    <ChevronsUp size={18} className="pointer-events-none absolute top-1 text-amber-300" />
                    <div className="pointer-events-none absolute inset-3 rounded-full border border-dashed border-white/40" />
                    <div data-boost={boost} className="pointer-events-none h-10 w-10 rounded-full border-2 border-white bg-emerald-600 shadow-md data-[boost=true]:bg-amber-400"
                      style={{ transform: `translate(${joy.x * 25}px, ${joy.y * 25}px)` }} />
                  </div>
                  <div className="row-span-2 flex flex-col items-center justify-center gap-1">
                    <span className="text-center text-xs font-bold text-ink-muted">{t("clinic.dragToWalk")}</span>
                    <div className="flex gap-1">{turnButtons}</div>
                  </div>
                  <button
                    type="button"
                    aria-label={t("clinic.holdForward")}
                    title={t("clinic.holdForward")}
                    className="flex h-11 min-w-11 touch-none items-center justify-center rounded-xl border border-border-strong bg-surface text-xl font-black text-ink active:bg-success-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                    onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); sceneRef.current?.setTouchMove({ forward: 1, strafe: joy.x }); }}
                    onPointerUp={() => sceneRef.current?.setTouchMove({ forward: 0, strafe: joy.x })}
                    onPointerCancel={() => sceneRef.current?.setTouchMove({ forward: 0, strafe: joy.x })}
                    onLostPointerCapture={() => sceneRef.current?.setTouchMove({ forward: 0, strafe: joy.x })}
                    onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); sceneRef.current?.setTouchMove({ forward: 1, strafe: joy.x }); } }}
                    onKeyUp={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); sceneRef.current?.setTouchMove({ forward: 0, strafe: joy.x }); } }}
                    onBlur={() => sceneRef.current?.setTouchMove({ forward: 0, strafe: joy.x })}
                    onContextMenu={(e) => e.preventDefault()}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    aria-label={t("clinic.holdBack")}
                    title={t("clinic.holdBack")}
                    className="flex h-11 min-w-11 touch-none items-center justify-center rounded-xl border border-border-strong bg-surface text-xl font-black text-ink active:bg-success-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                    onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); sceneRef.current?.setTouchMove({ forward: -1, strafe: joy.x }); }}
                    onPointerUp={() => sceneRef.current?.setTouchMove({ forward: 0, strafe: joy.x })}
                    onPointerCancel={() => sceneRef.current?.setTouchMove({ forward: 0, strafe: joy.x })}
                    onLostPointerCapture={() => sceneRef.current?.setTouchMove({ forward: 0, strafe: joy.x })}
                    onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); sceneRef.current?.setTouchMove({ forward: -1, strafe: joy.x }); } }}
                    onKeyUp={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); sceneRef.current?.setTouchMove({ forward: 0, strafe: joy.x }); } }}
                    onBlur={() => sceneRef.current?.setTouchMove({ forward: 0, strafe: joy.x })}
                    onContextMenu={(e) => e.preventDefault()}
                  >
                    ↓
                  </button>
                </div>
              )}
              {upstairs||mode==='walk'&&level.near>=0?<div role="img" aria-label={positionLabel} className="rounded-xl bg-slate-900 p-2 text-xs font-bold text-white">{positionLabel}</div>:<div role="img" title={`A: ${origin} · B: ${selected.code} · ${roomNameFor(selected, locale)}`} aria-label={t("clinic.pointsAria", { a: origin, b: `${selected.code} · ${roomNameFor(selected, locale)}` })} className="flex min-w-[min(100%,166px)] flex-1 items-center gap-2 wrap-anywhere text-sm font-bold text-ink">
                <span className="shrink-0 rounded-lg bg-slate-900 px-2 py-1 text-sm font-extrabold tracking-wide text-white">{selected.code}</span>
                <span className="min-w-0 truncate">{roomNameFor(selected, locale)}</span>
              </div>}
              <div className="clinic-tools ml-auto flex select-none gap-1">
                {!touchWalk && !seated && !chair && turnButtons}
                {mode === "walk" ? (
                  <button
                    type="button"
                    onClick={() => { setPreview(undefined); sceneRef.current?.respawnAtOrigin(); }}
                    className="flex h-11 min-w-11 touch-none items-center justify-center gap-1 rounded-xl border border-border-strong bg-surface px-2 text-[11px] font-extrabold text-slate-800 hover:bg-canvas active:bg-success-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                    aria-label={t("clinic.resetRouteLabel")}
                    title={t("clinic.resetRouteLabel")}
                  >
                    <Undo2 className="h-5 w-5" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            </div>
          </div>

          </div>
          {mode==='walk' && !seated && sceneReady && !graphicsInterrupted && !webglError && <Transit key={level.floor} targetRoom={wingTarget} {...level} view={wrapperRef} wheelchair={wheelchair} moving={guide==='walking'} reduced={reducedMotion||preferences.steady} disabled={!!asset||settingsOpen||resting}/>}
          {upstairs&&front&&guide!=='walking'&&<section className="grid gap-2 border-b border-border bg-surface p-3 text-sm text-ink">
            <div className="flex flex-wrap items-center gap-2"><strong className="mr-auto">{front} · {locale==='vi'?byCode(front)?.vi:byCode(front)?.en}</strong>
            {bench?<button type="button" data-rise-ward className="min-h-11 rounded-lg bg-emerald-700 px-4 text-white" onClick={()=>setChair(undefined)}>{walkWords[locale][6]}</button>:!wingOpen?<button type="button" data-ward-open className="min-h-11 rounded-xl bg-emerald-700 px-4 font-bold text-white" onClick={()=>openAt(front)}>{t('clinic.openDoor')}</button>:<button type="button" data-ward-enter aria-label={label[suite?3:2]} disabled={ready!==front||resting} className="min-h-11 rounded-xl bg-emerald-700 px-4 font-bold text-white disabled:opacity-60" onClick={()=>onWing(front)}>{ready!==front?label[4]:label[suite?3:2]}</button>}
            {!suite&&wingOpen&&<button type="button" className="min-h-11 px-2" onClick={()=>requestWing('')}>{t('clinic.closeDoor')}</button>}</div>
            {!suite&&!bench&&!wingOpen&&<div className="grid grid-cols-3 gap-1 sm:grid-cols-4 lg:grid-cols-7">{seats.map((_,i)=>i+1).map(n=><button key={n} type="button" data-ward-seat={n} className="flex min-h-11 min-w-0 flex-wrap items-center justify-center gap-1 rounded-xl border border-border-strong bg-canvas font-semibold" onClick={()=>sitOutside(front,n)}><Armchair size={17}/>{walkWords[locale][5]} · 0{n}</button>)}</div>}
            {suite&&allowed(front)&&<WardObjects key={front} code={front} items={itemsFor(suite)} active={item} setActive={setItem} values={values} toggle={toggleWardItem}/>}
          </section>}
          {!upstairs && mode==='walk' && sceneReady && !graphicsInterrupted && !webglError && <WalkActions
            view={wrapperRef} guide={guide} reached={reached} saved={saved} target={target} selected={selected} paused={ticketOpen || !!asset || settingsOpen}
            seated={seated} wheelchair={wheelchair} third={preferences.third} interact={interact}
            toggleThird={()=>setPreferences(old=>({...old,third:!old.third}))} toggleWheel={()=>setWheelchair(old=>!old)} />}
          {settingsOpen && <MapSettings initial={{...preferences, floating, gear, follow, locked}}
            close={() => setSettingsOpen(false)} save={savePreferences} />}
          {saveFailed && <p role="status" className="bg-surface p-2 text-sm text-ink">{settingsText[locale][11]}</p>}
          {asset && <AssetDialog boardState={board.failed ? "failed" : board.queues ? "ready" : "loading"} item={asset} lines={board.lines} bookingPath={bookingPath}
            seated={seated} wheelchair={wheelchair}
            canReach={target?.kind===asset.kind && target.cx===asset.cx && target.cz===asset.cz}
            toggleWheel={()=>{setAsset(null);setWheelchair(v=>!v);}}
            rest={()=>{
              flushSync(()=>setAsset(null));
              wrapperRef.current?.dispatchEvent(new CustomEvent('clinic-seat',{detail:asset}));
              wrapperRef.current?.focus({preventScroll:true});
            }}
            onClose={() => setAsset(null)}
            locate={id => { setAsset(null); clearFilters(); chooseSuggestion(id); }} />}
          <p id="clinic3d-kb-help" className="sr-only">
            {mode === "walk" && !isCoarse && (lockAction + " (L). " + look.join(" / ") + " (M). ")}
            {mode === "walk" ? t("clinic.kbHelpWalk") : t("clinic.kbHelpOverview")}
          </p>

          {!upstairs && !journeyWalkActive && !isForecourt(selected.id) && sceneReady && !webglError && (
            <div className="flex gap-1 border-t border-border bg-white p-1 text-xs font-bold sm:text-sm">
              {!allowed(selected.id)?<span role="status" data-access={access(selected.id)} className="flex flex-1 items-center px-2 text-slate-800">{denial(selected.id)}</span>:preview?.station!=='inside'&&(!doorOpen||clearDoor!==selected.id)?null:<button type="button" aria-label={t(preview?.station === "inside" ? "clinic.exitRoom" : "clinic.previewRoom", { code: selected.code })}
                className="flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1 rounded-lg bg-emerald-700 px-1 text-white hover:bg-emerald-800"
                onClick={() => visitDoor(selected.id, preview?.station === "inside")}>
                <DoorOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
                {preview?.station === "inside" ? t("clinic.exitRoom", { code: selected.code }) : t("clinic.inside")}
              </button>}
              {preview?.station !== "inside" && <button data-door-control type="button" className="min-h-11 min-w-0 flex-1 rounded-lg border border-border px-1 hover:bg-emerald-50"
                onClick={() => preview?.station === "outside" ? doorOpen ? setDoorOpen(false) : openAt(selected.id) : visitDoor(selected.id, true)}>
                {preview?.station === "outside" ? t(doorOpen ? "clinic.closeDoor" : "clinic.openDoor") : t("clinic.atDoor")}
              </button>}
              <button type="button" className="flex min-h-11 flex-1 items-center justify-center gap-1 rounded-lg border border-border px-1 text-emerald-800 hover:bg-emerald-50"
                onClick={() => { setShowRoute(true); handleModeChange("walk", "button"); }}>
                <Footprints className="h-4 w-4 shrink-0" aria-hidden="true" /> {t("clinic.startAtGate")}
              </button>
            </div>
          )}
          {!journeyWalkActive && isForecourt(selected.id) && sceneReady && !webglError && (
            <div role="group" aria-label={t("clinic.visitForecourt")} className="grid grid-cols-3 gap-1 border-t border-border bg-white p-1">
              {(["kiosk", "counter", "waiting"] as const).map(station => (
                <button key={station} type="button" aria-pressed={preview?.station === station}
                  className="min-h-11 rounded-lg border border-border px-1 text-xs font-bold text-slate-800 hover:bg-emerald-50 aria-pressed:bg-emerald-700 aria-pressed:text-white"
                  onClick={() => visitStation(station)}>
                  {t(station === "kiosk" ? "clinic.kioskView" : station === "counter" ? "clinic.counterView" : "clinic.waitingView")}
                </button>
              ))}
            </div>
          )}
          {!journeyWalkActive && sceneReady && !webglError && !graphicsInterrupted && !isFullscreen && <details className="border-t border-border bg-surface text-sm text-ink" data-interactions>
            <summary className="cursor-pointer px-4 py-3 font-bold">{stationNames[0]}</summary>
            <div className="grid grid-cols-2 gap-2 px-3 pb-3 sm:grid-cols-3">
              {([['ambulance',1,Ambulance],['locker',2,LockKeyhole],['chair',8,Armchair]] as const).map(([station,index,Icon])=><button type="button" key={station} data-station={station} disabled={guide==='walking'} aria-pressed={preview?.station===station}
                className="flex min-h-12 items-center gap-2 rounded-xl border border-border-strong p-2 text-left text-xs font-bold aria-pressed:bg-emerald-700 aria-pressed:text-white disabled:opacity-50"
                onClick={()=>visitStation(station)}><Icon size={18} className="shrink-0"/>{stationNames[index]}</button>)}
            </div>
          </details>}
          {preview && !("roomId" in preview) && ['counter','kiosk','waiting'].includes(preview.station) && (
            <div data-station-actions className="flex items-center justify-around gap-2 border-t border-border bg-white px-2 text-center text-sm font-bold">
              <MapTicketButton className="inline-flex min-h-11 items-center text-emerald-800 underline" />
              {!visit && <Link className="inline-flex min-h-11 items-center text-emerald-800 underline" href={bookingPath}>{t("landing.primaryCta")}</Link>}
              <Link className="inline-flex min-h-11 items-center text-blue-700 underline" href="/opds">{t("clinic.opdQueue")}</Link>
            </div>
          )}
          {stopIndex >= 0 && (
            <div className="flex items-center gap-2 border-t border-border bg-emerald-50 px-2 py-1 text-sm font-bold text-emerald-950">
              <button type="button" disabled={!previousStop} aria-label={t("clinic.pickerPrev")} onClick={() => previousStop && selectRoom(previousStop.id)} className="grid h-11 w-11 shrink-0 place-items-center rounded-lg border border-emerald-200 bg-white disabled:opacity-50"><ChevronLeft aria-hidden="true" /></button>
              <span className="min-w-0 flex-1" aria-live="polite">{stopIndex + 1}/{standardJourney.steps.length} · {selected.code}{route && ` · ${route.meters} m`}</span>
              <button type="button" className="min-h-11 rounded-lg bg-emerald-700 px-3 text-white" onClick={() => { if (nextStop) { setStepCursor(stopIndex+1); selectRoom(nextStop.roomId); } else { goHome(); wrapperRef.current?.focus({ preventScroll: true }); } }}>
                {nextStop ? `${t("clinic.pickerNext")} · ${roomById(nextStop.roomId)?.code}` : t("clinic.endTour")}
              </button>
            </div>
          )}
          <div
            className={stopIndex >= 0 ? "hidden" : "clinic-picker-bar flex items-center gap-1 border-t border-border bg-white px-2 py-2"}
            role="group"
            aria-label={t("clinic.pickerGroup")}
            aria-describedby="clinic-room-picker-hint"
            onKeyDown={handleRoomPickerKeyDown}
            onFocusCapture={guardFocusCapture}
            onPointerDownCapture={(e) => { guardWinRef.current = { x: window.scrollX, y: window.scrollY }; void e; }}
          >
            <label htmlFor="clinic-room-picker-select" className="sr-only">{t("clinic.pickerSelect")}</label>
            <button
              type="button"
              onClick={() => stepKeyboardRoom(-1)}
              disabled={!pickerList.length || (pickerList.length === 1 && kbRoomIndex === 0)}
              aria-label={t("clinic.pickerPrevAria", { code: kbPrevRoom.code, name: roomNameFor(kbPrevRoom, locale) })}
              title={t("clinic.pickerPrevTitle")}
              className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-full border border-border-strong bg-surface px-3 py-2 text-sm font-extrabold text-slate-800 shadow-sm hover:bg-canvas active:bg-surface-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2"
            >
              <ChevronLeft className="h-5 w-5 shrink-0" aria-hidden="true" />
            </button>
            <select
              id="clinic-room-picker-select"
              ref={roomSelectRef}
              value={selected.id}
              onChange={(e) => selectRoom(e.target.value)}
              aria-label={t("clinic.pickerCurrentAria", { code: selected.code, name: roomNameFor(selected, locale) })}
              className="min-h-11 min-w-0 flex-1 rounded-xl border border-border-strong bg-white px-2 text-sm font-semibold"
            >
              {kbRoomIndex < 0 && <option disabled value={selected.id}>{matches.length ? selected.code : t("clinic.listEmpty")}</option>}
              {roomGroups.map(([group, rooms]) => (
                <optgroup key={group} label={categoryLabelFor(group, locale)}>
                  {rooms.map(r => <option key={r.id} value={r.id}>{r.code} · {roomNameFor(r, locale)}</option>)}
                </optgroup>
              ))}
            </select>
            <button
              type="button"
              disabled={!pickerList.length || (pickerList.length === 1 && kbRoomIndex === 0)}
              onClick={() => stepKeyboardRoom(1)}
              aria-label={t("clinic.pickerNextAria", { code: kbNextRoom.code, name: roomNameFor(kbNextRoom, locale) })}
              title={t("clinic.pickerNextTitle")}
              className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-full border border-border-strong bg-surface px-3 py-2 text-sm font-extrabold text-slate-800 shadow-sm hover:bg-canvas active:bg-surface-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2"
            >
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={focusDestination}
              aria-label={t("clinic.pickerFlyAria", { code: selected.code, name: roomNameFor(selected, locale) })}
              title={t("clinic.pickerFlyTitle")}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-primary px-3.5 py-2 text-sm font-extrabold text-white shadow-sm hover:bg-primary-hover active:bg-emerald-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2"
            >
              <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" /> <span className="hidden xl:inline">{t("clinic.pickerCurrent")}</span>
            </button>
            <span id="clinic-room-picker-hint" className="sr-only">
              {t("clinic.pickerHint")}
            </span>
          </div>
          {!isFullscreen && (
            <div className="border-t border-border bg-white px-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-x-2">
                <button type="button" className="min-h-11 font-bold text-slate-700" aria-expanded={legendOpen} aria-controls="clinic-legend" onClick={() => setLegendOpen(!legendOpen)}>
                  {t("clinic.legendTitle")} <ChevronDown className="inline h-4 w-4" aria-hidden="true" />
                </button>
                <a href="#clinic-room-title" className="inline-flex min-h-11 items-center font-bold text-blue-700 underline">{t("clinic.viewDetails", { code: selected.code })}</a>
              </div>
              <div hidden={!legendOpen} id="clinic-legend" className="pb-3">
                <div className="flex flex-wrap gap-x-3 gap-y-2">
                  {(Object.keys(CAT_STYLE) as ClinicCategory[]).map((c) => (
                    <span key={c} className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs font-semibold text-slate-700">
                      <span className="inline-block h-3 w-3 rounded-sm border" style={{ background: CAT_STYLE[c].fill, borderColor: CAT_STYLE[c].stroke }} />
                      {categoryShortFor(c, locale)}
                    </span>
                  ))}
                  <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs font-semibold text-slate-700">
                    <span className="inline-block h-2.5 w-2.5 rounded-full bg-green-500" /> {t("clinic.openNow")}
                    <span className="ml-2 inline-block h-2.5 w-2.5 rounded-full bg-slate-500" /> {t("clinic.closed")}
                  </span>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Side panel */}
        <aside aria-label={t("clinic.detailPanelLabel")} className="flex min-h-0 min-w-0 flex-col gap-4">
          {/* Detail */}
          <section aria-labelledby="clinic-room-title" className="rounded-2xl border border-border bg-surface p-4 shadow-sm">
            <RoomIdentity room={selected} accent={CAT_STYLE[selected.category].solid} />
            <RoomBoard roomId={selected.id} board={board} />
            {route && (
              <details className="mt-4 rounded-xl border border-emerald-100 bg-emerald-50 p-3 text-sm text-emerald-950">
                <summary className="min-h-11 cursor-pointer font-bold">
                  <Navigation className="inline h-4 w-4 shrink-0" aria-hidden="true" />
                  {t("clinic.routeSummary", { origin: origin, code: selected.code, meters: route.meters, minutes: route.minutes })}
                </summary>
                <ol id="clinic-route-steps" tabIndex={0} aria-label={t("clinic.routeStepsAria", { from: origin, to: selected.code })} className="mt-2.5 max-h-48 list-decimal space-y-1.5 overflow-y-auto overscroll-contain pl-5 pr-1 text-[15px] leading-6 text-slate-700 [scrollbar-width:thin] marker:font-bold marker:text-success sm:max-h-none sm:overflow-visible">
                  {route.steps.map((s, i) => <li key={i}>{routeStepFor(s.replace(route.originLabel, origin), selected, locale)}</li>)}
                </ol>
              </details>
            )}
            <dl className="mt-4 grid grid-cols-2 gap-2.5 text-sm">
              <div className="rounded-xl bg-canvas px-3 py-2.5">
                <dt className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-ink-muted"><Stethoscope className="h-3.5 w-3.5" aria-hidden="true" /> {t("clinic.detailDoctor")}</dt>
                <dd className="mt-0.5 font-bold text-slate-800">{typeof schedule?.doctor === "string" && schedule.doctor.trim() ? schedule.doctor : selected.doctor === "—" ? roomFunctionFor(locale) : doctorLabelFor(selected.doctor, locale)}</dd>
              </div>
              <div className="rounded-xl bg-canvas px-3 py-2.5">
                <dt className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-ink-muted"><Clock3 className="h-3.5 w-3.5" aria-hidden="true" /> {t("clinic.detailHours")}</dt>
                <dd className="mt-0.5 font-bold text-slate-800">{typeof schedule?.timing === "string" && schedule.timing.trim() ? schedule.timing : textFor(selected.hours, locale)}{!selected.open ? <span className="block text-xs font-semibold text-ink-subtle">{t("clinic.detailOffHours")}</span> : null}</dd>
              </div>
            </dl>

            <RoomActions
              room={selected}
              view="3D"
              activeVisit={visit?.id}
              showRoute={showRoute && !preview}
              onToggleRoute={() => {
                if (preview) { handleModeChange("walk", "button"); setShowRoute(true); }
                else setShowRoute(v => !v);
              }}
              copied={linkCopied}
              onCopy={copyRoomLink}
              onSwitchMap={() => {
                if (urlTimerRef.current !== null) window.clearTimeout(urlTimerRef.current);
              }}
              onReception={() => selectRoom("p203")}
            />

            {/* R3 relations: journey / nearest / related. Clicking calls selectRoom() (fly + deep-link), main route origin unchanged. */}
            {roomJourney && (
              <section aria-label={t("clinic.journeySectionAria", { title: roomJourney.journey.title })} className="mt-4 rounded-xl border border-violet-200 bg-violet-50/70 p-3">
                <p className="text-xs font-bold uppercase tracking-wide text-violet-900">{t("clinic.journeyNextTitle")}</p>
                <p className="mt-1 text-sm font-bold leading-snug text-slate-800">
                  {roomJourney.journey.title}
                  <span className="block text-xs font-semibold text-ink-muted">{t("clinic.journeyProgress", { n: roomJourney.index + 1, total: roomJourney.journey.steps.length })} <span aria-current="step">{roomJourney.current.code} — {roomNameFor(roomJourney.current, locale)}</span></span>
                </p>
                {roomJourney.journey.description ? <p className="mt-1 text-xs leading-5 text-ink-muted">{roomJourney.journey.description}</p> : null}
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {roomJourney.prev ? (
                    <button type="button" onClick={() => selectRoom(roomJourney.prev!.id)} aria-label={t("clinic.journeyPrevAria", { title: roomJourney.journey.title, code: roomJourney.prev.code, name: roomNameFor(roomJourney.prev, locale) })} className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full border border-violet-300 bg-surface px-3 py-2 text-center text-sm font-extrabold leading-snug text-violet-900 shadow-sm hover:bg-violet-100 active:bg-violet-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-600 focus-visible:ring-offset-2">
                      {t("clinic.journeyPrevLabel")} <span className="min-w-0 truncate">{roomJourney.prev.code} — {roomNameFor(roomJourney.prev, locale)}</span>
                    </button>
                  ) : <span className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-white/60 px-3 py-2 text-center text-xs font-semibold text-ink-muted" aria-label={t("clinic.journeyFirstStepLabel")}>{t("clinic.journeyFirstStep")}</span>}
                  {roomJourney.next ? (
                    <button type="button" onClick={() => selectRoom(roomJourney.next!.id)} aria-label={t("clinic.journeyNextAria", { title: roomJourney.journey.title, code: roomJourney.next.code, name: roomNameFor(roomJourney.next, locale) })} className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full border border-violet-600 bg-violet-700 px-3 py-2 text-center text-sm font-extrabold leading-snug text-white shadow-sm hover:bg-violet-800 active:bg-violet-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-600 focus-visible:ring-offset-2">
                      {t("clinic.journeyNextLabel")} <span className="min-w-0 truncate">{roomJourney.next.code} — {roomNameFor(roomJourney.next, locale)}</span> →
                    </button>
                  ) : <span className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-white/60 px-3 py-2 text-center text-xs font-semibold text-ink-muted" aria-label={t("clinic.journeyLastStepLabel")}>{t("clinic.journeyLastStep")}</span>}
                </div>
              </section>
            )}

            {nearestRooms.length > 0 && (
              <section aria-label={t("clinic.nearestRoomsAria", { code: selected.code })} className="mt-3">
                <p className="text-xs font-bold uppercase tracking-wide text-ink-muted">{t("clinic.nearestRooms")}</p>
                <ul className="mt-1.5 space-y-1.5">
                  {nearestRooms.map(({ room, meters, minutes }) => (
                    <li key={room.id}>
                      <button type="button" onClick={() => selectRoom(room.id)} aria-label={t("clinic.viewNearestAria", { code: room.code, name: roomNameFor(room, locale), meters, minutes })} className="flex min-h-[44px] w-full items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-left shadow-sm hover:bg-canvas active:bg-surface-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2">
                        <span className="shrink-0 rounded bg-slate-900 px-1.5 py-0.5 text-[11px] font-extrabold text-white">{room.code}</span>
                        <span className="min-w-0 flex-1 truncate text-sm font-bold text-slate-800">{roomNameFor(room, locale)}</span>
                        <span className="shrink-0 text-xs font-semibold text-ink-muted">{t("clinic.walkDistance", { meters, minutes })}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {relatedRooms.length > 0 && (
              <section aria-label={t("clinic.relatedRoomsAria", { code: selected.code })} className="mt-3">
                <p className="text-xs font-bold uppercase tracking-wide text-ink-muted">{t("clinic.relatedRooms")}</p>
                <ul className="mt-1.5 space-y-1.5">
                  {relatedRooms.map(({ room, reasons }) => (
                    <li key={room.id}>
                      <button type="button" onClick={() => selectRoom(room.id)} aria-label={`${t("clinic.viewRelatedAria", { code: room.code, name: roomNameFor(room, locale) })}${reasons.length ? `: ${reasons.map((x) => reasonFor(x, locale)).join("; ")}` : ""}`} className="flex min-h-[44px] w-full items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-left shadow-sm hover:bg-canvas active:bg-surface-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2">
                        <span className="shrink-0 rounded bg-slate-900 px-1.5 py-0.5 text-[11px] font-extrabold text-white">{room.code}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-bold text-slate-800">{roomNameFor(room, locale)}</span>
                          {reasons.length ? <span className="block truncate text-xs font-medium text-ink-muted">{reasons.map((x) => reasonFor(x, locale)).join(" · ")}</span> : null}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}


          </section>

          {/* Room list */}
          <DirectoryButton />
          <RoomDirectory query={query} setQuery={setQuery} count={sortedMatches.length} filtering={filtering}
            clearFilters={clearFilters} listSort={listSort} setListSort={setListSort} openOnly={openOnly} setOpenOnly={setOpenOnly}
            categorySelect={<select aria-label={t("clinic.filterCategory")} value={category} onChange={e => setCategory(e.target.value as typeof category)}>
              <option value="all">{t("clinic.allCategories")}</option>
              {(Object.keys(CAT_STYLE) as ClinicCategory[]).map(c => <option key={c} value={c}>{categoryLongFor(c, locale)}</option>)}
            </select>}>
            <ul ref={roomListRef} onFocusCapture={guardFocusCapture} onPointerDownCapture={(e) => { guardWinRef.current = { x: window.scrollX, y: window.scrollY }; void e; }} className="grid min-h-24 flex-1 auto-rows-min grid-cols-1 content-start gap-px overflow-y-auto overscroll-contain bg-border sm:grid-cols-2 lg:grid-cols-3 [&>li]:bg-surface" aria-label={t("clinic.listCount", { n: sortedMatches.length })}>
              {sortedMatches.map((room) => (
                <RoomRow
                  key={room.id}
                  room={room}
                  isSel={room.id === selected.id}
                  onSelect={chooseDirectoryRoom}
                  selectedRowRef={selectedRowRef}
                />
              ))}
            </ul>
          </RoomDirectory>
        </aside>
      </div>

      <footer className="mx-auto max-w-[1500px] px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-1 text-xs leading-relaxed text-ink-muted">
        <p className="max-w-[55ch]">
          {t("clinic.footerNote")} <Link href="/opds" className="inline-flex min-h-[44px] items-center rounded-sm px-1 align-middle font-bold text-success hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500">{t("clinic.opdQueue")}</Link>.
        </p>
      </footer>
      </main>
      </MapTicketContext.Provider>
    </>
  );
}

function TurnButton({ direction, mode, sceneRef }: {
  direction: -1 | 1;
  mode: ClinicMode;
  sceneRef: RefObject<ClinicSceneHandle | null>;
}) {
  const { t } = useI18n();
  function stopTurning() {
    if (mode === "walk") sceneRef.current?.setTouchTurn(0);
  }

  const left = direction < 0;
  const Icon = left ? RotateCcw : RotateCw;
  const walk = mode === "walk";
  return (
    <button
      type="button"
      aria-label={walk ? t(left ? "clinic.turnLeftHold" : "clinic.turnRightHold") : t(left ? "clinic.orbitLeft" : "clinic.orbitRight")}
      title={walk ? t(left ? "clinic.turnLeftHoldTitle" : "clinic.turnRightHoldTitle") : t(left ? "clinic.turnLeftTitle" : "clinic.turnRightTitle")}
      className="flex h-11 w-11 touch-none items-center justify-center rounded-xl border border-border-strong bg-surface hover:bg-canvas active:bg-success-surface focus-visible:ring-2 focus-visible:ring-emerald-500"
      onClick={() => { if (!walk) sceneRef.current?.orbitStep(direction * 15); }}
      onPointerDown={e => {
        if (!walk) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        sceneRef.current?.setTouchTurn(direction);
      }}
      onPointerUp={stopTurning}
      onPointerCancel={stopTurning}
      onLostPointerCapture={stopTurning}
      onPointerLeave={stopTurning}
      onBlur={stopTurning}
      onContextMenu={e => e.preventDefault()}
      onKeyDown={e => {
        if (walk && (e.key === " " || e.key === "Enter")) {
          e.preventDefault();
          sceneRef.current?.setTouchTurn(direction);
        }
      }}
      onKeyUp={e => { if (e.key === " " || e.key === "Enter") stopTurning(); }}
    >
      <Icon className="h-5 w-5" aria-hidden="true" />
    </button>
  );
}
