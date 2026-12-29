"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState, type ForwardRefExoticComponent, type RefAttributes, type RefObject } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import SkipLink from "@/components/SkipLink";
import { useI18n } from "@/lib/i18n";
import {
  ArrowDownWideNarrow, ArrowLeft, Check, ChevronDown, ChevronLeft, ChevronRight, Clock3, DoorOpen, Eye, Footprints, Link2, MapPin, Maximize2, Minus, Navigation, Plus, RotateCcw, RotateCw,
  Route, Scan, Search, Shrink, Stethoscope, TriangleAlert, Users, X,
} from "lucide-react";
import {
  CLINIC_ROOMS,
  buildRoute, roomById, routeOriginLabel, searchRooms, getNearestRooms, getRelatedRooms, getRoomJourney, CLINIC_JOURNEYS, routeBetweenRooms, routeThroughRooms,
  type ClinicCategory, type ClinicRoom, type ClinicZone,
} from "@/lib/clinic2d-data";
import { LIST_SORTS, roomStatusText, sortLabel, sortRooms, waitTone, type ListSort } from "@/lib/clinic-shared";
import {
  categoryLabelFor, categoryLongFor, categoryShortFor, doctorLabelFor, floorLabelFor, isEnLocale, journeyChainFor,
  reasonFor, roomFunctionFor, roomNameAltFor, roomNameFor,
  routeOriginFor, routeStepFor, servicesFor, textFor, zoneLabelFor, zoneLongFor, zoneShortFor,
} from "@/lib/clinic2d-i18n";
import type { ClinicMode } from "./clinic3d/controls";
import type { ClinicSceneHandle, ClinicSceneProps, ModeRequestReason } from "./clinic3d/ClinicSceneR3F";

function SceneLoading() {
  const { t } = useI18n();
  return (
    // Visual placeholder only: the shell already renders a single role="status"
    // loading overlay, so this one must not announce the same text a second time.
    <div className="flex h-full w-full items-center justify-center bg-[#dbeafe]" aria-hidden="true">
      <p className="rounded-full bg-white/90 px-4 py-2 text-sm font-bold text-slate-700 shadow">{t("clinic.loading3d")}</p>
    </div>
  );
}

const ClinicScene = dynamic(() => import("./clinic3d/ClinicSceneR3F"), {
  ssr: false,
  loading: () => <SceneLoading />,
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
  const tone = waitTone(room.waitMins, room.queueNow);
  const statusText = roomStatusText(room, { simulationNote: true, t });
  // v125: name, zone, hours and doctor follow the active locale.
  const rName = roomNameFor(room, locale);
  const roomAriaLabel = !room.open
    ? `${room.code} — ${rName}, ${statusText}`
    : room.queueNow > 0
      ? (room.waitMins >= 20
          ? t("clinic.roomAriaBusy", { code: room.code, name: rName, status: statusText, n: room.queueNow, mins: room.waitMins })
          : t("clinic.roomAriaWait", { code: room.code, name: rName, status: statusText, n: room.queueNow, mins: room.waitMins }))
      : t("clinic.roomAriaNoQueue", { code: room.code, name: rName, status: statusText });
  return (
    <li>
      <button
        type="button" onClick={() => onSelect(room.id)}
        ref={isSel ? selectedRowRef : undefined}
        aria-current={isSel ? "true" : undefined}
        aria-label={roomAriaLabel}
        className={`flex min-h-[44px] w-full items-center gap-2.5 px-4 py-2.5 text-left transition motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${isSel ? "border-l-4 border-emerald-600 bg-emerald-50 pl-3" : "hover:bg-canvas active:bg-surface-muted"}`}
      >
        <span className="h-8 w-2 shrink-0 rounded-full" style={{ background: CAT_STYLE[room.category].stroke }} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="shrink-0 rounded bg-slate-900 px-1.5 py-0.5 text-[11px] font-extrabold text-white">{room.code}</span>
            <span
              className={`h-2.5 w-2.5 shrink-0 rounded-full ${room.open ? "bg-green-500" : "bg-slate-500"}`}
              aria-hidden="true"
            />
            <span title={rName} className="min-w-0 flex-1 truncate text-sm font-bold text-slate-800">{rName}</span>
            {isSel ? <span className="shrink-0 rounded-full bg-primary px-1.5 py-0.5 text-[11px] font-extrabold text-white">{t("clinic.viewing")}</span> : null}
          </span>
          <span title={`${zoneLabelFor(room.zone, locale)} · ${textFor(room.hours, locale)}`} className="block truncate text-xs text-ink-muted">
            {zoneLabelFor(room.zone, locale)} · {textFor(room.hours, locale)}
          </span>
          <span className={`block truncate text-xs font-semibold ${!room.open ? "text-ink-subtle" : tone === "busy" ? "text-red-700" : tone === "warn" ? "text-warning" : "text-ink-muted"}`}>
            {!room.open
              ? t("clinic.closed")
              : room.queueNow > 0
                ? t("clinic.waitCardLine", { n: room.queueNow, mins: room.waitMins })
                : t("clinic.noQueue")}
            {room.doctor !== "—" ? <span className="font-normal text-ink-subtle"> · {doctorLabelFor(room.doctor, locale)}</span> : null}
          </span>
        </span>
        {tone === "busy" && room.open ? <TriangleAlert className="h-4 w-4 shrink-0 text-red-600" aria-label={t("clinic.queueBusy")} role="img" /> : null}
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
  const [mode, setMode] = useState<ClinicMode>("overview");
  const [journeyWalkActive, setJourneyWalkActive] = useState(false);
  // v121: below sm the journey step strip is collapsed behind a disclosure so the
  // 3D canvas sits above the fold at 320x568 (nav was 142px, canvas top 438.1px).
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
  const [joy, setJoy] = useState({ x: 0, y: 0 });
  const sceneRef = useRef<ClinicSceneHandle | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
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
      if (room) setSelectedId(room.id);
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

  // Batch20: on narrow screens collapse the sticky header to one title row +
  // search (short placeholder, single-row hint hidden, chips scroll in one
  // row) so the map is not pushed half a screen down. Filtering behaviour,
  // counts, disabled states and 44px targets are unchanged; sm+ is untouched.
  // v121: the compact differences are plain `sm:` CSS now. They used to come
  // from a matchMedia effect that flipped `isCompact` AFTER hydration, so at
  // 320px the first paint was the desktop layout and the nav/CTA collapsed a
  // moment later - a 0.1353 layout shift (probe_v121_perf_motion). CSS is
  // decided before the first paint, so there is nothing left to shift.

  useEffect(() => {
    const rm = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onRm = () => setReducedMotion(rm.matches);
    onRm();
    rm.addEventListener("change", onRm);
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
  const matches = useMemo(
    () => searchRooms(query, zone, category).filter((r) => !openOnly || r.open),
    [query, zone, category, openOnly],
  );
  const sortedMatches = useMemo(() => sortRooms(matches, listSort), [matches, listSort]);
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
  // Keyboard room picker (lane25 / v96): the arrow keys step through the
  // filtered list when a filter is active, so the prev/next aria-labels must
  // use the SAME list. Previously they always used CLINIC_ROOMS, so a screen
  // reader announced a different room than the one actually selected.
  const pickerList = useMemo(() => (filtering ? sortedMatches : CLINIC_ROOMS), [filtering, sortedMatches]);
  const kbRoomIndex = pickerList.findIndex((r) => r.id === selected.id);
  const kbPrevRoom = pickerList.length === 0
    ? CLINIC_ROOMS[0]
    : kbRoomIndex >= 0
      ? pickerList[(kbRoomIndex - 1 + pickerList.length) % pickerList.length]
      : pickerList[pickerList.length - 1];
  const kbNextRoom = pickerList.length === 0
    ? CLINIC_ROOMS[0]
    : kbRoomIndex >= 0
      ? pickerList[(kbRoomIndex + 1) % pickerList.length]
      : pickerList[0];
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
  const standardJourney = CLINIC_JOURNEYS.find((j) => j.id === "kham-bhyt") ?? CLINIC_JOURNEYS[0];
  const baseRoute = useMemo(() => buildRoute(selected.id), [selected.id]);
  const activeRoute = useMemo(() => {
    if (!journeyWalkActive) return baseRoute;
    const ids = standardJourney.steps.map((st) => st.roomId);
    const idx = ids.indexOf(selected.id);
    if (idx > 0) return routeBetweenRooms(ids[idx - 1], selected.id) ?? baseRoute;
    return baseRoute;
  }, [journeyWalkActive, selected.id, baseRoute, standardJourney]);
  const route = showRoute ? activeRoute : null;
  // R3 relations (no extra state): recompute only when the selected room changes.
  // Selecting any entry below calls the existing selectRoom(), so the map flies
  // there and the main route stays entrance/east-bay -> newly selected room.
  const roomJourneyInfo = useMemo(() => getRoomJourney(selectedId), [selectedId]);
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
    const routeText = activeRoute ? ` ${t("clinic.announceRoute", { origin: routeOriginFor(activeRoute.originLabel, locale), code: r.code, meters: activeRoute.meters, minutes: activeRoute.minutes })}` : "";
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

  const selectRoom = useCallback((id: string, fly = true) => {
    void fly; // 3D: ClinicScene tự fly-to ở overview / aim ở journey-walk theo selectedId.
    // Giữ nguyên vị trí cuộn trang: click nút trong list khiến trình duyệt tự
    // cuộn trang để nút vào tầm nhìn (ảnh proof 08/09 canvas ngoài viewport).
    const winY = window.scrollY;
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
    if (next === "overview") setJourneyWalkActive(false);
    setMode(next);
    // Vào walk bằng nút/phím 2: CHỈ respawn khi đã ở walk (tránh đệ quy
    // handleModeChange -> respawnAtOrigin -> onModeChange đồng bộ). Lần vào
    // walk đầu từ overview do CameraRig setMode áp spawn sau render.
    if (next === "walk" && mode === "walk") sceneRef.current?.respawnAtOrigin();
    // QA 2.11/3.8: bấm nút bằng chuột giữ focus ở <button> nên wrapperFocused()
    // trong controls.ts = false và WASD/1/2 không ăn. Đưa focus về wrapper 3D
    // ngay trong handler (đồng bộ, trước re-render) để bàn phím đi bộ được liền.
    if (reason === "button" || reason === "key2") wrapperRef.current?.focus({ preventScroll: true });
  }, [mode]);

  const handleSceneSelect = useCallback((id: string) => {
    selectRoom(id);
  }, [selectRoom]);

  function startJourneyWalk() {
    const ids = standardJourney.steps.map((st) => st.roomId);
    const through = routeThroughRooms(ids);
    if (!through) { announce(t("clinic.journeyRouteError")); return; }
    setJourneyWalkActive(true);
    setSelectedId(ids[0]);
    setShowRoute(true);
    setMode("walk");
    // URL phải phản ánh phòng đầu hành trình như selectRoom() (nơi duy nhất
    // replaceState ?room= trước đây) — nếu không, deep-link sau khi bắt đầu
    // hành trình vẫn trỏ phòng cũ dù panel đang xem ids[0].
    const firstRoom = roomById(ids[0]);
    if (firstRoom) {
      const url = new URL(window.location.href);
      url.searchParams.set("room", firstRoom.id);
      window.history.replaceState(null, "", url.toString());
    }
    suppressModeAnnounceRef.current = true;
    if (selectedId !== ids[0]) suppressSelectedAnnounceRef.current = ids[0];
    wrapperRef.current?.focus({ preventScroll: true });
    announce(t("clinic.announceJourneyStart", { title: textFor(standardJourney.title, locale), n: ids.length, meters: through.totalMeters }));
  }

  function goHome() {
    setJourneyWalkActive(false);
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
    const list = pickerList;
    if (list.length === 0) return;
    const current = list.findIndex((r) => r.id === selected.id);
    const base = current >= 0 ? current : (delta > 0 ? -1 : 0);
    const next = list[(base + delta + list.length) % list.length];
    if (next) selectRoom(next.id); // flies + ?room= + live announce (selectedId effect)
  }
  function handleRoomPickerKeyDown(e: React.KeyboardEvent<HTMLElement>) {
    if (e.altKey || e.ctrlKey || e.metaKey) return; // never steal browser/OS chords
    const list = pickerList;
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

  // WebGL context loss is recoverable: hold a transient banner until the canvas
  // reports restoration. Stable identity keeps the scene's listener effect from
  // re-subscribing on unrelated shell renders.
  const handleContextLost = useCallback(() => setGraphicsInterrupted(true), []);
  const handleContextRestored = useCallback(() => setGraphicsInterrupted(false), []);
  const handleZoomLimits = useCallback((limits: { atMin: boolean; atMax: boolean }) => setZoomLimits(limits), []);
  const handleSceneReady = useCallback(() => setSceneReady(true), []);
  const handleSceneError = useCallback(() => setWebglError(true), []);


  return (
    <>
      <SkipLink />
      <main id="main" lang={locale} className="min-h-screen overflow-x-clip bg-[#eef3f8] text-ink">
      <a href="#clinic-room-list" className="skip-link inline-flex min-h-[44px] items-center rounded-full bg-primary px-4 py-2 text-sm font-bold text-white shadow focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2">{t("clinic.skipRoomList")}</a>
      <style>{`
        @keyframes dashmove { to { stroke-dashoffset: -38; } }
        .route-line { animation: dashmove 1.1s linear infinite; }
        @media (prefers-reduced-motion: reduce) {
          .route-line { animation: none !important; }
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
        /* v99: on short viewports (landscape phones, 200% zoom) the sticky
           header is taller than half the screen and covers the 3D map while
           scrolling, so keep it in flow and let the map scroll into view. */
        @media (max-height: 560px) {
          main > header { position: relative !important; top: auto !important; }
        }
        .svg-room:focus-visible {
          outline: 3px solid #059669;
          outline-offset: 2px;
        }
        @media (max-width: 639px) {
          html { scroll-padding-top: 12px; }
          .clinic-chip-row {
            -webkit-mask-image: linear-gradient(to right, #000 calc(100% - 24px), transparent);
            mask-image: linear-gradient(to right, #000 calc(100% - 24px), transparent);
            scroll-padding-left: 12px;
            scroll-padding-right: 12px;
            scroll-padding-block: 4px;
            padding-block: 4px;
            margin-block: -4px;
            overscroll-behavior-x: contain;
          }
          .clinic-chip-row:focus-within {
            -webkit-mask-image: none;
            mask-image: none;
          }
        }
      `}</style>

      {/* Header */}
      <header className="relative z-40 border-b border-border bg-white/95 shadow-[0_1px_0_0_rgba(15,23,42,0.04)] backdrop-blur sm:sticky sm:top-0">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-x-3 gap-y-0.5 px-3 pt-1 pb-0.5 sm:gap-y-1.5 sm:px-4 sm:py-3">
          <Link href="/" className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-canvas active:bg-surface-muted focus:outline-none focus-visible:ring-2 focus:ring-emerald-500">
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" /> {t("clinic.home")}
          </Link>
          <div className="flex min-w-0 items-center gap-2.5">
            {/* v108: below sm the 40px decorative badge forced the H1 onto its own line
                (title block 40px + row gap), pushing the 3D canvas down. The badge is
                aria-hidden decoration, so hiding it there costs no information and the
                title fits beside the Home link: canvas top 359.1 -> 313.1px. */}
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
          <div className="relative ml-auto w-full shrink-0 sm:w-72 lg:w-80">
            <label htmlFor="clinic-room-search" className="sr-only">{t("clinic.searchLabel")}</label>
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
            <input
              id="clinic-room-search"
              ref={searchRef}
              type="search" enterKeyHint="search" autoComplete="off" name="clinic-room-search"
              inputMode="search" spellCheck={false} maxLength={80}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && sortedMatches[0]) { e.preventDefault(); selectRoom(sortedMatches[0].id); } }}
              aria-describedby="clinic-room-result-count" placeholder={t("clinic.searchPlaceholder")}
              className={`w-full rounded-full border border-border-strong bg-surface py-2 pl-9 pr-12 sm:pr-[104px] min-h-[44px] text-base sm:text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 placeholder:text-ink-subtle`}
            />
            {query && (
              <button
                type="button" onClick={() => { setQuery(""); focusSearchAfterClear(); }}
                className={`absolute right-1 top-1/2 sm:right-12 flex h-[44px] w-[44px] -translate-y-1/2 items-center justify-center rounded-full text-ink-muted hover:text-slate-800 focus:outline-none focus-visible:ring-2 focus:ring-emerald-500`}
                aria-label={t("clinic.clearSearch")}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
            {!query && !filtering && (
              <kbd aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded border border-border-strong bg-canvas px-1.5 py-0.5 text-[11px] font-bold text-slate-700 sm:block" title={t("clinic.searchShortcutTitle")}>/</kbd>
            )}
            {filtering && (
              <button
                type="button" onClick={() => { clearFilters(); focusSearchAfterClear(); }}
                className={`absolute right-1 top-1/2 hidden -translate-y-1/2 sm:flex h-[44px] w-[44px] items-center justify-center rounded-full text-ink-muted hover:bg-surface-muted hover:text-slate-800 focus:outline-none focus-visible:ring-2 focus:ring-emerald-500`}
                aria-label={t("clinic.clearFilters")}
                title={t("clinic.clearFilters")}
              >
                <X className="h-4 w-4" aria-hidden="true" />
                
              </button>
            )}
          </div>
        </div>
        {/* Filters */}
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-x-2 gap-y-0.5 px-3 pb-1 sm:gap-y-1.5 sm:px-4 sm:pb-3">
          <div className="clinic-chip-row -mr-3 flex min-w-0 basis-full flex-nowrap items-center gap-x-2 gap-y-1.5 overflow-x-auto pr-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:contents sm:mr-0 sm:pr-0">
          <div role="group" aria-label={t("clinic.filterZone")} className="flex shrink-0 flex-nowrap items-center gap-1.5 sm:flex-wrap">
          <span aria-hidden="true" className="hidden text-[11px] font-bold uppercase tracking-wide text-ink-muted sm:inline">{t("clinic.zoneLabel")}</span>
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
          <div role="group" aria-label={t("clinic.filterCategory")} className="flex shrink-0 flex-nowrap items-center gap-1.5 sm:flex-wrap">
          <span aria-hidden="true" className="hidden text-[11px] font-bold uppercase tracking-wide text-ink-muted sm:inline">{t("clinic.categoryLabel")}</span>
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
          <div role="group" aria-label={t("clinic.filterOpen")} className="flex shrink-0 flex-nowrap items-center gap-1.5 sm:flex-wrap">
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
          <span className="block min-w-0 shrink-0 basis-full truncate text-[11px] font-semibold leading-snug text-ink-muted sm:hidden">{mode === "walk" ? t("clinic.dragToWalk") : t("clinic.hintTouchShort")}</span>
          <span className="hidden min-w-0 flex-1 basis-full text-xs font-semibold leading-snug text-ink-muted md:block lg:basis-auto">{mode === "walk" ? t("clinic.hintWalk") : t("clinic.hintOverview")}</span>
          {/* v106: match the 2D shell - one 44px row on mobile instead of a
              wrapped pill + zoom row (76px). flex-wrap + basis-32 + whitespace-nowrap
              pushed the count pill to its own full-width line. */}
          <div className="flex min-w-0 basis-full items-center gap-2 sm:contents">
          <span className="ml-auto min-w-0 flex-1 rounded-full bg-emerald-50 px-2 py-1 text-[11px] font-bold leading-snug text-emerald-900 ring-1 ring-emerald-200 sm:max-w-none sm:flex-none sm:truncate sm:px-2.5 sm:text-xs" id="clinic-room-result-count" role="status" aria-live="polite" title={filtering ? activeFilterSummary : undefined}>{t("clinic.resultsCount", { n: matches.length })}{filtering ? <span className="sr-only sm:not-sr-only"> · {activeFilterSummary}</span> : ""}</span>
          {/* zoom controls */}
          <div role="group" aria-label={t("clinic.zoomControls")} className="flex shrink-0 items-center gap-1.5 max-sm:ml-auto">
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
        </div>
      </header>

      <div className="mx-auto max-w-[1500px] px-3 pt-2 sm:px-4 sm:pt-4">
        <nav aria-label={t("clinic.journeyNavAria")} className="rounded-2xl border border-violet-200 bg-violet-50/70 p-2 sm:p-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button" onClick={() => setJourneyNavOpen((v) => !v)}
              aria-expanded={journeyNavOpen} aria-controls="clinic3d-journey-steps"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-violet-300 bg-surface px-3 py-2 text-xs font-bold uppercase tracking-wide text-violet-900 shadow-sm hover:bg-violet-100 active:bg-violet-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-600 focus-visible:ring-offset-2 sm:hidden"
            >
              <ChevronDown className={`h-4 w-4 shrink-0 ${journeyNavOpen ? (reducedMotion ? "rotate-180" : "rotate-180 transition-transform") : (reducedMotion ? "" : "transition-transform")}`} aria-hidden="true" />
              {t("clinic.journeyTitle")}
            </button>
            <p className="hidden text-xs font-bold uppercase tracking-wide text-violet-900 sm:block">{t("clinic.journeyTitle")}</p>
            <span className="hidden text-xs font-semibold text-ink-muted sm:inline">{journeyChainFor(locale)}</span>
            <button type="button" onClick={startJourneyWalk} aria-label={t("clinic.journeyCta")} className={`ml-auto inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-violet-700 py-2 text-sm font-extrabold text-white shadow-sm hover:bg-violet-800 active:bg-violet-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-600 focus-visible:ring-offset-2 w-11 px-0 sm:w-auto sm:px-4`}>
              <Footprints className="h-4 w-4 shrink-0" aria-hidden="true" /> <span className="sr-only sm:not-sr-only">{t("clinic.journeyCta")}</span>
            </button>
          </div>
          <ol id="clinic3d-journey-steps" className={`gap-1.5 overflow-x-auto overscroll-x-contain pb-1 ${journeyNavOpen ? "mt-2 flex" : "hidden sm:flex mt-2"}`} aria-label={t("clinic.journeyStepsAria", { title: textFor(standardJourney.title, locale) })}>
            {standardJourney.steps.map((step, i) => {
              const room = roomById(step.roomId);
              const isCurrent = step.roomId === selected.id;
              const stepAria = t("clinic.journeyStepAria", { n: i + 1, role: textFor(step.role, locale), code: room?.code ?? step.roomId, name: room ? roomNameFor(room, locale) : "" });
              return (
                <li key={`${step.roomId}-${i}`} className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => { selectRoom(step.roomId); setJourneyNavOpen(false); }}
                    aria-current={isCurrent ? "step" : undefined}
                    aria-label={`${stepAria}${step.note ? `. ${textFor(step.note, locale)}` : ""}`}
                    className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-extrabold shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-600 focus-visible:ring-offset-2 ${isCurrent ? "bg-violet-700 text-white" : "border border-violet-300 bg-surface text-violet-900 hover:bg-violet-100 active:bg-violet-200"}`}
                  >
                    <span aria-hidden="true" className="rounded-full bg-slate-900 px-1.5 py-0.5 text-[11px] font-extrabold text-white">{room?.code ?? step.roomId}</span>
                    <span className="max-w-[130px] truncate">{textFor(step.role, locale)}</span>
                  </button>
                  {i < standardJourney.steps.length - 1 ? <span aria-hidden="true" className="text-violet-500">→</span> : null}
                </li>
              );
            })}
          </ol>
        </nav>
      </div>

      <div className="mx-auto grid max-w-[1500px] grid-cols-1 gap-3 p-3 sm:gap-4 sm:p-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        {/* Map */}
        <section ref={mapSectionRef} aria-label={t("clinic.map3dLabel")} className={`relative min-w-0 overflow-hidden rounded-2xl border border-border-strong bg-[#dbeafe] shadow-sm lg:self-start ${isFullscreen ? "flex h-full min-h-0 flex-col" : ""}`}>
          {isFullscreen && (
            <button
              type="button" onClick={toggleFullscreen}
              className="absolute right-3 top-3 z-30 flex h-11 w-11 items-center justify-center rounded-lg border border-border-strong bg-surface shadow hover:bg-canvas active:bg-surface-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              aria-label={t("clinic.fullscreenExit")}
              title={t("clinic.fullscreenExitTitle")}
            >
              <Shrink className="h-5 w-5" aria-hidden="true" />
            </button>
          )}

          <div className={`relative ${isFullscreen ? "flex min-h-0 flex-1 flex-col" : ""}`}>
          <div className="absolute left-3 top-3 z-30 flex flex-wrap gap-1.5" role="group" aria-label={t("clinic.modeGroup")}>
            <button
              type="button"
              onClick={() => handleModeChange("overview", "button")}
              aria-pressed={mode === "overview"}
              aria-keyshortcuts="1"
              className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-extrabold shadow focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 ${mode === "overview" ? "bg-primary text-white" : "border border-border-strong bg-white/95 text-slate-800 hover:bg-canvas active:bg-surface-muted"}`}
            >
              <Eye className="h-4 w-4 shrink-0" aria-hidden="true" /> {t("clinic.modeOverview")}
            </button>
            <button
              type="button"
              onClick={() => handleModeChange("walk", mode === "walk" ? "key2" : "button")}
              aria-pressed={mode === "walk"}
              aria-keyshortcuts="2"
              className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-extrabold shadow focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 ${mode === "walk" ? "bg-primary text-white" : "border border-border-strong bg-white/95 text-slate-800 hover:bg-canvas active:bg-surface-muted"}`}
            >
              <Footprints className="h-4 w-4 shrink-0" aria-hidden="true" /> {t("clinic.modeWalk")}
            </button>
          </div>

          <div className="absolute right-3 top-16 z-30 flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => { if (mode === "overview") sceneRef.current?.orbitStep(-15); }}
              onPointerDown={(e) => { if (mode === "walk") { e.currentTarget.setPointerCapture(e.pointerId); sceneRef.current?.setTouchTurn(-1); } }}
              onPointerUp={() => { if (mode === "walk") sceneRef.current?.setTouchTurn(0); }}
              onPointerCancel={() => { if (mode === "walk") sceneRef.current?.setTouchTurn(0); }}
              onLostPointerCapture={() => { if (mode === "walk") sceneRef.current?.setTouchTurn(0); }}
              onPointerLeave={() => { if (mode === "walk") sceneRef.current?.setTouchTurn(0); }}
              onKeyDown={(e) => { if (mode === "walk" && (e.key === " " || e.key === "Enter")) { e.preventDefault(); sceneRef.current?.setTouchTurn(-1); } }}
              onKeyUp={(e) => { if (mode === "walk" && (e.key === " " || e.key === "Enter")) { e.preventDefault(); sceneRef.current?.setTouchTurn(0); } }}
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-border-strong bg-white/95 shadow hover:bg-canvas active:bg-surface-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              aria-label={mode === "walk" ? t("clinic.turnLeftHold") : t("clinic.orbitLeft")}
              title={mode === "walk" ? t("clinic.turnLeftHoldTitle") : t("clinic.turnLeftTitle")}
            >
              <RotateCcw className="h-5 w-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => { if (mode === "overview") sceneRef.current?.orbitStep(15); }}
              onPointerDown={(e) => { if (mode === "walk") { e.currentTarget.setPointerCapture(e.pointerId); sceneRef.current?.setTouchTurn(1); } }}
              onPointerUp={() => { if (mode === "walk") sceneRef.current?.setTouchTurn(0); }}
              onPointerCancel={() => { if (mode === "walk") sceneRef.current?.setTouchTurn(0); }}
              onLostPointerCapture={() => { if (mode === "walk") sceneRef.current?.setTouchTurn(0); }}
              onPointerLeave={() => { if (mode === "walk") sceneRef.current?.setTouchTurn(0); }}
              onKeyDown={(e) => { if (mode === "walk" && (e.key === " " || e.key === "Enter")) { e.preventDefault(); sceneRef.current?.setTouchTurn(1); } }}
              onKeyUp={(e) => { if (mode === "walk" && (e.key === " " || e.key === "Enter")) { e.preventDefault(); sceneRef.current?.setTouchTurn(0); } }}
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-border-strong bg-white/95 shadow hover:bg-canvas active:bg-surface-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              aria-label={mode === "walk" ? t("clinic.turnRightHold") : t("clinic.orbitRight")}
              title={mode === "walk" ? t("clinic.turnRightHoldTitle") : t("clinic.turnRightTitle")}
            >
              <RotateCw className="h-5 w-5" aria-hidden="true" />
            </button>
            {mode === "walk" ? (
              <button
                type="button"
                onClick={() => sceneRef.current?.respawnAtOrigin()}
                className="flex min-h-[44px] items-center justify-center gap-1 rounded-lg border border-border-strong bg-white/95 px-2 text-[11px] font-extrabold text-slate-800 shadow hover:bg-canvas active:bg-surface-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                aria-label={t("clinic.resetRouteLabel")}
                title={t("clinic.resetRouteLabel")}
              >
                <Footprints className="h-4 w-4 shrink-0" aria-hidden="true" /> {t("clinic.resetRouteText")}
              </button>
            ) : null}
          </div>

          <div
            ref={wrapperRef}
            tabIndex={0}
            role="group"
            aria-label={`${t("clinic.viewportAria")} ${mode === "walk" ? t("clinic.modeAriaWalk") : t("clinic.modeAriaOverview")}`}
            aria-describedby="clinic3d-kb-help clinic3d-scene-desc"
            className={`relative w-full touch-none select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-inset ${isFullscreen ? "min-h-0 flex-1" : "min-h-[320px] max-h-[62vh] aspect-[1216/812] lg:aspect-auto lg:h-[calc(100vh-240px)] lg:max-h-none lg:min-h-[420px]"}`}
          >
            <p id="clinic3d-scene-desc" className="sr-only">
              {t("clinic.sceneDesc3d", { n: CLINIC_ROOMS.length })}
            </p>
            <ClinicScene
              ref={sceneRef}
              selectedId={selected.id}
              matchIds={matchIds}
              filtering={filtering}
              route={route}
              showRoute={showRoute}
              mode={mode}
              reducedMotion={reducedMotion}
              initialRoomId={initialRoomId}
              longWaitLabel={t("clinic.longWait")}
              locale={locale}
              journeyWalkActive={journeyWalkActive}
              routeFromRoomId={journeyWalkActive ? (standardJourney.steps[Math.max(0, standardJourney.steps.findIndex((st) => st.roomId === selected.id) - 1)]?.roomId ?? null) : null}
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
            {webglError ? (
              <div role="alert" className="absolute inset-x-3 top-[68px] z-40 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-semibold text-red-900 shadow">
                {t("clinic.webglError")}
              </div>
            ) : graphicsInterrupted ? (
              <div role="status" aria-live="polite" className="absolute inset-x-3 top-[68px] z-40 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900 shadow">
                {t("clinic.webglRecovering")}
              </div>
            ) : !sceneReady ? (
              <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#dbeafe]" role="status">
                <p className="rounded-full bg-white/90 px-4 py-2 text-sm font-bold text-slate-700 shadow">{t("clinic.loading3d")}</p>
              </div>
            ) : null}
          <div role="img" title={`A: ${routeOriginFor(routeOriginLabel(selected), locale)} · B: ${selected.code} · ${roomNameFor(selected, locale)}`} aria-label={t("clinic.pointsAria", { a: routeOriginFor(routeOriginLabel(selected), locale), b: `${selected.code} · ${roomNameFor(selected, locale)}` })} className="absolute bottom-3 right-3 z-20 max-w-[calc(100%-1.5rem)] truncate rounded-full sm:max-w-[48%] bg-slate-900/85 px-3 py-1.5 text-xs font-bold text-white shadow">
            <span className="hidden sm:inline">A: {routeOriginFor(routeOriginLabel(selected), locale).charAt(0).toUpperCase() + routeOriginFor(routeOriginLabel(selected), locale).slice(1)} · </span>B: {selected.code} · {roomNameFor(selected, locale)}
          </div>
          <div id="clinic3d-live" role="status" aria-live="polite" className={`pointer-events-none absolute left-3 top-[64px] z-30 max-w-[calc(100%-160px)] truncate rounded-full bg-slate-900/85 px-3 py-1.5 text-xs font-bold text-white shadow transition-opacity duration-500 motion-reduce:transition-none ${announcement ? "opacity-100" : "opacity-0"}`}>
            {announcement}
          </div>
          {mode === "walk" && isCoarse ? (
            <>
              <button
                type="button"
                aria-label={t("clinic.holdForward")}
                title={t("clinic.holdForward")}
                className="absolute bottom-12 right-3 z-30 flex h-14 w-14 items-center justify-center rounded-full border border-border-strong bg-white/95 text-xl font-black text-slate-800 shadow focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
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
                className="absolute bottom-12 right-[76px] z-30 flex h-14 w-14 items-center justify-center rounded-full border border-border-strong bg-white/95 text-xl font-black text-slate-800 shadow focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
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
              <div className="absolute bottom-16 left-3 z-30 flex flex-col items-center gap-1" aria-hidden="true">
                <div className="flex h-28 w-28 items-center justify-center rounded-full border border-border-strong bg-white/70 shadow backdrop-blur-sm">
                  <div
                    className="h-12 w-12 rounded-full bg-emerald-700/85 shadow"
                    style={{ transform: `translate(${joy.x * 34}px, ${joy.y * 34}px)` }}
                  />
                </div>
                <span className="rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-bold text-slate-700">{t("clinic.dragToWalk")}</span>
              </div>
              <div
                aria-hidden="true"
                className="absolute bottom-16 left-3 z-40 h-28 w-28 touch-none rounded-full"
                onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); }}
                onPointerMove={(e) => {
                  const r = e.currentTarget.getBoundingClientRect();
                  const dx = ((e.clientX - (r.left + r.width / 2)) / (r.width / 2));
                  const dy = ((e.clientY - (r.top + r.height / 2)) / (r.height / 2));
                  const len = Math.hypot(dx, dy);
                  const cl = len > 1 ? 1 / len : 1;
                  const nx = Math.abs(dx * cl) < 0.15 ? 0 : dx * cl;
                  const ny = Math.abs(dy * cl) < 0.15 ? 0 : dy * cl;
                  setJoy({ x: nx, y: ny });
                  sceneRef.current?.setTouchMove({ forward: -ny, strafe: nx });
                }}
                onPointerUp={() => { setJoy({ x: 0, y: 0 }); sceneRef.current?.setTouchMove({ forward: 0, strafe: 0 }); }}
                onPointerCancel={() => { setJoy({ x: 0, y: 0 }); sceneRef.current?.setTouchMove({ forward: 0, strafe: 0 }); }}
                onLostPointerCapture={() => { setJoy({ x: 0, y: 0 }); sceneRef.current?.setTouchMove({ forward: 0, strafe: 0 }); }}
              />
            </>
          ) : null}
          </div>

          <div className={`m-3 rounded-xl border border-border-strong bg-white/95 px-3 py-2 shadow sm:absolute sm:bottom-3 sm:left-3 sm:m-0 sm:max-w-[44%] ${isFullscreen ? "max-sm:mx-3 max-sm:my-1.5 max-sm:overflow-hidden max-sm:px-2.5 max-sm:py-1.5" : ""}`}>
            <p className={`mb-1 text-[11px] font-extrabold uppercase tracking-wide text-ink-muted ${isFullscreen ? "max-sm:sr-only" : ""}`}>{t("clinic.legendTitle")}</p>
            <div className={`flex flex-wrap gap-x-3 gap-y-1 ${isFullscreen ? "max-sm:flex-nowrap max-sm:overflow-x-auto max-sm:pb-0.5 max-sm:[scrollbar-width:none] max-sm:[&::-webkit-scrollbar]:hidden" : ""}`}>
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

          <p id="clinic3d-kb-help" className="sr-only">
            {mode === "walk" ? t("clinic.kbHelpWalk") : t("clinic.kbHelpOverview")}
          </p>

          {/* Keyboard room picker (lane25): OUTSIDE the camera wrapper above, so
              wrapperFocused() in controls.ts is false while focus is here and
              WASD/QE/1/2/Home camera keys are untouched. In-flow duoi canvas
              nen khong che canvas tren mobile. */}
          <div
            className={`flex flex-wrap items-center gap-1.5 border-t border-border bg-white/95 px-3 py-2 ${isFullscreen ? "max-sm:py-1.5" : ""}`}
            role="group"
            aria-label={t("clinic.pickerGroup")}
            aria-describedby="clinic-room-picker-hint"
            onKeyDown={handleRoomPickerKeyDown}
            onFocusCapture={guardFocusCapture}
            onPointerDownCapture={(e) => { guardWinRef.current = { x: window.scrollX, y: window.scrollY }; void e; }}
          >
            <label htmlFor="clinic-room-picker-select" className={`text-xs font-extrabold uppercase tracking-wide text-ink-muted ${isFullscreen ? "max-sm:sr-only" : ""}`}>{t("clinic.pickerSelect")}</label>
            <button
              type="button"
              onClick={() => stepKeyboardRoom(-1)}
              aria-label={t("clinic.pickerPrevAria", { code: kbPrevRoom.code, name: roomNameFor(kbPrevRoom, locale) })}
              title={t("clinic.pickerPrevTitle")}
              className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-full border border-border-strong bg-surface px-3 py-2 text-sm font-extrabold text-slate-800 shadow-sm hover:bg-canvas active:bg-surface-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2"
            >
              <ChevronLeft className="h-5 w-5 shrink-0" aria-hidden="true" /> {t("clinic.pickerPrev")}
            </button>
            <select
              id="clinic-room-picker-select"
              ref={roomSelectRef}
              value={selected.id}
              onChange={(e) => selectRoom(e.target.value)}
              aria-label={t("clinic.pickerCurrentAria", { code: selected.code, name: roomNameFor(selected, locale) })}
              className={`min-h-[44px] max-w-full flex-1 rounded-full border border-border-strong bg-surface px-3 py-2 text-sm font-bold text-slate-800 shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 sm:flex-none sm:basis-auto ${isFullscreen ? "max-sm:basis-24 max-sm:min-w-[104px]" : "basis-48"}`}
            >
              {CLINIC_ROOMS.map((r) => (
                <option key={r.id} value={r.id}>{r.code} — {roomNameFor(r, locale)}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => stepKeyboardRoom(1)}
              aria-label={t("clinic.pickerNextAria", { code: kbNextRoom.code, name: roomNameFor(kbNextRoom, locale) })}
              title={t("clinic.pickerNextTitle")}
              className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-full border border-border-strong bg-surface px-3 py-2 text-sm font-extrabold text-slate-800 shadow-sm hover:bg-canvas active:bg-surface-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2"
            >
              {t("clinic.pickerNext")} <ChevronRight className="h-5 w-5 shrink-0" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => { sceneRef.current?.flyToRoom(selected.id); announce(t("clinic.announceViewing", { code: selected.code, name: roomNameFor(selected, locale) })); wrapperRef.current?.focus({ preventScroll: true }); }}
              aria-label={t("clinic.pickerFlyAria", { code: selected.code, name: roomNameFor(selected, locale) })}
              title={t("clinic.pickerFlyTitle")}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-primary px-3.5 py-2 text-sm font-extrabold text-white shadow-sm hover:bg-primary-hover active:bg-emerald-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2"
            >
              <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" /> {t("clinic.pickerCurrent")}
            </button>
            <span id="clinic-room-picker-hint" className={`w-full text-xs font-medium leading-snug text-ink-muted ${isFullscreen ? "max-sm:sr-only" : ""}`}>
              {t("clinic.pickerHint")}
            </span>
          </div>

        </section>

        {/* Side panel */}
        <aside aria-label={t("clinic.detailPanelLabel")} className="flex min-h-0 min-w-0 flex-col gap-4">
          {/* Detail */}
          <section aria-labelledby="clinic-room-title" className="rounded-2xl border border-border bg-surface p-4 shadow-sm">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white" style={{ background: CAT_STYLE[selected.category].solid }}>
                {selected.category === "capcuu" ? <Navigation className="h-5 w-5" aria-hidden="true" /> : <DoorOpen className="h-5 w-5" aria-hidden="true" />}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-md bg-slate-900 px-2 py-0.5 text-xs font-extrabold text-white">{selected.code}</span>
                  <span className={`rounded-md px-2 py-0.5 text-xs font-extrabold ${selected.open ? "bg-green-100 text-green-800" : "bg-slate-200 text-ink-muted"}`}>
                    {roomStatusText(selected, { simulationNote: true, t })}
                  </span>
                  {selected.open && waitTone(selected.waitMins, selected.queueNow) === "busy" ? <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-xs font-extrabold text-amber-900 ring-1 ring-amber-300"><TriangleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />{t("clinic.waitBusyBadge", { mins: selected.waitMins })}</span> : null}
                  <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-bold text-success">{zoneLabelFor(selected.zone, locale)}</span>
                </div>
                <h2 id="clinic-room-title" className="mt-1.5 text-2xl font-extrabold leading-snug">{roomNameFor(selected, locale)}</h2>
                <p className="text-sm text-ink-muted"><span lang={isEnLocale(locale) ? "vi" : "en"}>{roomNameAltFor(selected, locale)}</span> · {categoryLabelFor(selected.category, locale)}</p>
              </div>
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-2.5 text-sm">
              <div className="rounded-xl bg-canvas px-3 py-2.5">
                <dt className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-ink-muted"><Stethoscope className="h-3.5 w-3.5" aria-hidden="true" /> {t("clinic.detailDoctor")}</dt>
                <dd className="mt-0.5 font-bold text-slate-800">{selected.doctor === "—" ? roomFunctionFor(locale) : doctorLabelFor(selected.doctor, locale)}</dd>
              </div>
              <div className="rounded-xl bg-canvas px-3 py-2.5">
                <dt className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-ink-muted"><Clock3 className="h-3.5 w-3.5" aria-hidden="true" /> {t("clinic.detailHours")}</dt>
                <dd className="mt-0.5 font-bold text-slate-800">{textFor(selected.hours, locale)}{!selected.open ? <span className="block text-xs font-semibold text-ink-subtle">{t("clinic.detailOffHours")}</span> : null}</dd>
              </div>
              <div className="rounded-xl bg-canvas px-3 py-2.5">
                <dt className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-ink-muted"><Users className="h-3.5 w-3.5" aria-hidden="true" /> {t("clinic.waitingSim")}</dt>
                <dd className={`mt-0.5 font-bold ${waitTone(selected.waitMins, selected.queueNow) === "busy" ? "text-red-700" : waitTone(selected.waitMins, selected.queueNow) === "warn" ? "text-amber-700" : "text-slate-800"}`}>{selected.queueNow > 0 ? selected.waitMins >= 20
                        ? t("clinic.waitPanelLineBusy", { n: selected.queueNow, mins: selected.waitMins })
                        : t("clinic.waitPanelLine", { n: selected.queueNow, mins: selected.waitMins }) : t("clinic.noWaitingPerson")}</dd>
              </div>
              <div className="rounded-xl bg-canvas px-3 py-2.5">
                <dt className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-ink-muted"><MapPin className="h-3.5 w-3.5" aria-hidden="true" /> {t("clinic.detailLocation")}</dt>
                <dd className="mt-0.5 font-bold text-slate-800">{zoneLabelFor(selected.zone, locale)} · {floorLabelFor(locale)}</dd>
              </div>
            </dl>

            {!selected.open && (
              <div id="clinic-closed-note" className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-900" role="note">
                <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <p>{t("clinic.2dClosedNotice", { hours: textFor(selected.hours, locale) })}</p>
              </div>
            )}

            <div className="mt-3">
              <p className="text-xs font-bold uppercase tracking-wide text-ink-muted">{t("clinic.detailServices")}</p>
              <ul className="mt-1.5 flex flex-wrap gap-1.5">
                {servicesFor(selected.services, locale).map((s) => (
                  <li key={s} className="rounded-full border border-border bg-surface px-2.5 py-1 text-xs font-semibold text-slate-700">{s}</li>
                ))}
              </ul>
            </div>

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

            <div className="mt-4 grid grid-cols-2 gap-2">
              {selected.open ? (
                <Link href="/register" title={`${t("clinic.registerTitle")} ${selected.code} — ${roomNameFor(selected, locale)}`} className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full bg-primary px-3 py-2 text-center text-sm font-extrabold leading-snug text-white shadow hover:bg-primary-hover active:bg-emerald-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2">
                  {t("clinic.registerNow")}
                </Link>
              ) : (
                <Link href="/register" title={`${t("clinic.bookAheadTitle")} ${selected.code} — ${roomNameFor(selected, locale)}`} aria-describedby="clinic-closed-note" className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-2 text-center text-sm font-extrabold leading-snug text-amber-900 shadow-sm hover:bg-amber-100 active:bg-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2">
                  {t("clinic.bookAhead")}
                </Link>
              )}
              <button
                type="button" onClick={() => setShowRoute((v) => !v)}
                aria-pressed={showRoute}
                className={`inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full border px-3 py-2 text-center text-sm font-extrabold leading-snug shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 ${showRoute ? "border-slate-700 bg-slate-700 text-white" : "border-emerald-600 bg-surface text-emerald-800 hover:bg-emerald-50 active:bg-emerald-100"}`}
              >
                <Route className="h-4 w-4 shrink-0" aria-hidden="true" /> <span className="min-w-0">{showRoute ? t("clinic.hideRoute") : selected.category === "capcuu" ? t("clinic.routeFromAmbulance") : t("clinic.routeFromGate")}</span>
              </button>
              <Link href="/opds" className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full border border-border-strong bg-surface px-3 py-2 text-center text-sm font-extrabold leading-snug text-slate-700 hover:bg-canvas active:bg-surface-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2">
                {t("clinic.opdQueue")}
              </Link>
              <button
                type="button" onClick={copyRoomLink}
                title={t("clinic.copyLinkTitle", { code: selected.code, name: roomNameFor(selected, locale) })}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full border border-border-strong bg-surface px-3 py-2 text-center text-sm font-extrabold leading-snug text-slate-700 hover:bg-canvas active:bg-surface-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2"
              >
                {linkCopied ? <Check className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" /> : <Link2 className="h-4 w-4 shrink-0" aria-hidden="true" />} <span className="min-w-0">{linkCopied ? t("clinic.linkCopied") : t("clinic.copyLink")}</span>
              </button>
              <span role="status" aria-live="polite" className="sr-only">
                {linkCopied ? t("clinic.linkCopied") : ""}
              </span>
            </div>

            {route && (
              <div className="mt-4 rounded-xl border border-emerald-100 bg-emerald-50/70 p-3.5">
                <p className="flex items-center gap-2 text-sm font-extrabold leading-snug text-emerald-900">
                  <Navigation className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {t("clinic.routeSummary", { origin: routeOriginFor(route.originLabel, locale), code: selected.code, meters: route.meters, minutes: route.minutes })}
                </p>
                <ol id="clinic-route-steps" tabIndex={0} aria-label={t("clinic.routeStepsAria", { from: routeOriginFor(route.originLabel, locale), to: selected.code })} className="mt-2.5 max-h-48 list-decimal space-y-1.5 overflow-y-auto overscroll-contain pl-5 pr-1 text-[15px] leading-6 text-slate-700 [scrollbar-width:thin] marker:font-bold marker:text-success sm:max-h-none sm:overflow-visible">
                  {route.steps.map((s, i) => <li key={i}>{routeStepFor(s, selected, locale)}</li>)}
                </ol>
              </div>
            )}
          </section>

          {/* Room list */}
          <section id="clinic-room-list" tabIndex={-1} aria-label={t("clinic.roomListTitle")} className="flex min-h-0 flex-1 scroll-mt-4 flex-col rounded-2xl border border-border bg-surface shadow-sm sm:scroll-mt-0">
            <div className="border-b border-slate-100 px-4 py-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="min-w-0 truncate text-base font-extrabold uppercase tracking-wide text-ink-muted">
                  {t("clinic.listCount", { n: `${sortedMatches.length}${sortedMatches.length !== matches.length ? `/${matches.length}` : ""}` })}
                </h3>
                <div className="flex shrink-0 items-center gap-1.5">
                  
                  {filtering && (
                    <button
                      type="button" onClick={() => { clearFilters(); focusSearchAfterClear(); }}
                      className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-full bg-primary px-3.5 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-primary-hover active:bg-emerald-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2"
                    >
                      {t("clinic.viewAll")}
                    </button>
                  )}
                </div>
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1.5">
                <label htmlFor="clinic-room-sort" className="inline-flex items-center gap-1 text-xs font-bold text-ink-muted">
                  <ArrowDownWideNarrow className="h-3.5 w-3.5" aria-hidden="true" /> {t("clinic.listSort")}
                </label>
                <select
                  id="clinic-room-sort"
                  value={listSort}
                  onChange={(e) => setListSort(e.target.value as ListSort)}
                  className="min-h-[44px] rounded-full border border-border-strong bg-surface px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-canvas focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 text-[13px]"
                >
                  {LIST_SORTS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{sortLabel(opt.value, t)}</option>
                  ))}
                </select>
                <span className="text-xs text-ink-subtle">
                  {sortedMatches.length === 0
                    ? t("clinic.listEmpty")
                    : listSort === "relevance"
                      ? (filtering ? t("clinic.sortRelevance") : t("clinic.sortMapOrder"))
                      : t("clinic.sortStatus", { label: sortLabel(listSort, t) })}
                </span>
              </div>
              {(() => {
                const tone = waitTone(selected.waitMins, selected.queueNow);
                return (
                  <p className={`mt-2 flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${!selected.open ? "bg-surface-muted text-ink-muted" : tone === "busy" ? "bg-red-50 text-red-800" : tone === "warn" ? "bg-amber-50 text-amber-900" : "bg-emerald-50 text-emerald-900"}`}>
                    {tone === "busy" ? <TriangleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                    <span className="min-w-0 truncate">{selected.code} · {roomStatusText(selected, { simulationNote: true, t })}{selected.open && selected.queueNow > 0 ? ` ${t("clinic.waitInline", { mins: selected.waitMins })}` : ""}</span>
                  </p>
                );
              })()}
            </div>
            <ul ref={roomListRef} onFocusCapture={guardFocusCapture} onPointerDownCapture={(e) => { guardWinRef.current = { x: window.scrollX, y: window.scrollY }; void e; }} className="max-h-[340px] flex-1 divide-y divide-slate-100 overflow-y-auto overscroll-contain lg:max-h-none" aria-label={t("clinic.listCount", { n: sortedMatches.length })}>
              {sortedMatches.map((room) => (
                <RoomRow
                  key={room.id}
                  room={room}
                  isSel={room.id === selected.id}
                  onSelect={selectRoom}
                  selectedRowRef={selectedRowRef}
                />
              ))}
              {sortedMatches.length === 0 && (
                <li className="px-4 py-8 text-center text-sm font-semibold text-ink-muted">
                  {openOnly && matches.length > 0
                    ? t("clinic.emptyOpen")
                    : t("clinic.emptySearch")}
                  <button type="button" onClick={() => { clearFilters(); focusSearchAfterClear(); }} className="mx-auto mt-3 block rounded-full bg-primary px-4 py-2 min-h-[44px] text-sm font-bold text-white hover:bg-primary-hover active:bg-emerald-900 focus:outline-none focus-visible:ring-2 focus:ring-emerald-500">{t("clinic.showAllRooms")}</button>
                </li>
              )}
            </ul>
          </section>
        </aside>
      </div>

      <footer className="mx-auto max-w-[1500px] px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-1 text-xs leading-relaxed text-ink-muted">
        <p className="max-w-[55ch]">
          {t("clinic.footerNote")} <Link href="/opds" className="inline-flex min-h-[44px] items-center rounded-sm px-1 align-middle font-bold text-success hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500">{t("clinic.opdQueue")}</Link>.
        </p>
      </footer>
      </main>
    </>
  );
}
