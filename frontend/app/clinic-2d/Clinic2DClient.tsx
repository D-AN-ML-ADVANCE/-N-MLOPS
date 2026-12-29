"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import SkipLink from "@/components/SkipLink";
import { useI18n } from "@/lib/i18n";
import {
  ArrowDownWideNarrow, ArrowLeft, Check, Clock3, DoorOpen, Link2, MapPin, Maximize2, Minus, Navigation, Plus,
  Route, Scan, Search, Shrink, Stethoscope, TriangleAlert, Users, X,
} from "lucide-react";
import {
  CLINIC_ROOMS, ENTRANCE_POINT, FLOOR_H, FLOOR_W,
  buildRoute, roomById, routeOriginLabel, searchRooms, ROOM_FURNITURE,
  getNearestRooms, getRelatedRooms, getRoomJourney,
  type ClinicFurniture,
  type ClinicCategory, type ClinicZone,
} from "@/lib/clinic2d-data";
import { LIST_SORTS, roomStatusText, sortLabel, sortRooms, waitTone, type ListSort } from "@/lib/clinic-shared";
import {
  categoryLabelFor, categoryLongFor, categoryShortFor, doctorLabelFor, floorLabelFor, isEnLocale,
  mapCopyFor, reasonFor, roomFunctionFor, roomLabelLinesFor, roomNameAltFor, roomNameFor,
  routeOriginFor, routeStepFor, servicesFor, textFor, zoneLabelFor, zoneLongFor, zoneShortFor,
  type MapCopy,
} from "@/lib/clinic2d-i18n";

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

interface ViewBox { x: number; y: number; w: number; h: number }
const FULL_VIEW: ViewBox = { x: -8, y: -8, w: FLOOR_W + 16, h: FLOOR_H + 16 };
// Zoom limits used by clampView/zoomAt/pinch; named so zoom buttons can
// report (aria-disabled) when the view is truly at a limit.
const MIN_VIEW_W = 240;
const MAX_VIEW_W = FLOOR_W + 200;

function clampView(v: ViewBox): ViewBox {
  const w = Math.min(MAX_VIEW_W, Math.max(MIN_VIEW_W, v.w));
  const h = w * (FLOOR_H / FLOOR_W);
  // Size-aware clamp: at deep zoom the old fixed bounds (x<=1140, y<=816)
  // left up to 180 units of empty canvas on screen. Keep the viewport
  // inside floor +/- 40 margin; centre on an axis when it cannot fit.
  const axis = (pos: number, size: number, total: number) => {
    const lo = -40;
    const hi = total + 40 - size;
    return hi < lo ? (total - size) / 2 : Math.min(hi, Math.max(lo, pos));
  };
  return {
    w, h,
    x: axis(v.x, w, FLOOR_W),
    y: axis(v.y, h, FLOOR_H),
  };
}



// BN-1 (permission matrix §5): rooms that must not offer a generic
// "Đăng ký khám" deep-link. Non-registration rooms (training, insurance,
// waiting hall, entrance, pharmacy, records, sterile supply, on-call,
// info desk, canteen, call center) + restricted critical-care rooms where
// the patient does not self-register into ICU/theatre (p601/p602/p603/p605).
// ER/resuscitation (p604/p606) keep the CTA (priority=emergency route).
const NON_REGISTER_ROOM_IDS = new Set(["p106", "p204", "p303", "p404", "p405", "p702", "p703", "p705", "p004", "p005", "p006"]);
const RESTRICTED_ROOM_IDS = new Set(["p601", "p602", "p603", "p605"]);
function canRegisterOnline(room: { id: string; open: boolean }): boolean {
  return room.open && !NON_REGISTER_ROOM_IDS.has(room.id) && !RESTRICTED_ROOM_IDS.has(room.id);
}

function furnitureFor(room: { id: string; category: ClinicCategory }): ClinicFurniture {
  const custom = ROOM_FURNITURE[room.id];
  if (custom) return custom;
  switch (room.category) {
    case "capcuu": return "surgery";
    case "canlam": return "lab";
    case "daotao": return "classroom";
    case "dichvu": return "retail";
    case "hanhchinh": return "info";
    default: return "consult";
  }
}

function furnWindows(x: number, y: number, w: number) {
  return (
    <g>
      <rect x={x + 40} y={y + 1} width={w - 80} height={2.2} rx={1} fill="#475569" />
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          <rect x={x + 42 + i * ((w - 84) / 4)} y={y + 3.5} width={(w - 84) / 4 - 6} height={5} rx={1} fill="#bae6fd" stroke="#64748b" strokeWidth={0.8} opacity={0.9} />
          <path d={`M ${x + 42 + i * ((w - 84) / 4) + 2} ${y + 4.5} L ${x + 42 + i * ((w - 84) / 4) + ((w - 84) / 4 - 6) / 2} ${y + 4.5}`} stroke="#7dd3fc" strokeWidth={1} />
        </g>
      ))}
      <rect x={x + 40} y={y + 8.5} width={w - 80} height={1.8} rx={0.9} fill="#94a3b8" />
    </g>
  );
}

function furnPlant(px: number, py: number) {
  return (
    <g>
      <path d={`M ${px - 5} ${py + 4} L ${px + 5} ${py + 4} L ${px + 3.5} ${py - 3} L ${px - 3.5} ${py - 3} Z`} fill="#b45309" stroke="#334155" strokeWidth={0.9} />
      <circle cx={px - 3} cy={py - 6} r={3.4} fill="#22c55e" stroke="#15803d" strokeWidth={0.8} />
      <circle cx={px + 3} cy={py - 7} r={2.8} fill="#4ade80" stroke="#15803d" strokeWidth={0.8} />
      <circle cx={px} cy={py - 10} r={2.4} fill="#86efac" stroke="#15803d" strokeWidth={0.8} />
    </g>
  );
}

function furnClock(px: number, py: number) {
  return (
    <g>
      <circle cx={px} cy={py} r={7} fill="#fef9c3" stroke="#334155" strokeWidth={1} />
      <circle cx={px} cy={py} r={6} fill="#ffffff" stroke="#334155" strokeWidth={1} />
      <path d={`M ${px} ${py} L ${px} ${py - 4} M ${px} ${py} L ${px + 3} ${py + 1}`} stroke="#334155" strokeWidth={1} />
      <circle cx={px} cy={py} r={0.9} fill="#334155" />
      <path d={`M ${px - 8} ${py} L ${px - 6} ${py} M ${px + 6} ${py} L ${px + 8} ${py}`} stroke="#334155" strokeWidth={1} />
    </g>
  );
}

function furnMonitor(mx: number, my: number, mw: number, wave: boolean) {
  const mh = mw * 0.62;
  const pts = `${mx + 2} ${my + mh * 0.55}, ${mx + mw * 0.3} ${my + mh * 0.55}, ${mx + mw * 0.42} ${my + mh * 0.2}, ${mx + mw * 0.55} ${my + mh * 0.8}, ${mx + mw * 0.68} ${my + mh * 0.55}, ${mx + mw - 2} ${my + mh * 0.55}`;
  return (
    <g>
      <rect x={mx} y={my} width={mw} height={mh} rx={1.5} fill="#1e293b" stroke="#334155" strokeWidth={1} />
      <rect x={mx + 1.5} y={my + 1.5} width={mw - 3} height={mh - 3} fill="#0ea5e9" opacity={0.25} />
      {wave && <polyline points={pts} fill="none" stroke="#22c55e" strokeWidth={1.2} />}
      <path d={`M ${mx + mw / 2} ${my + mh} L ${mx + mw / 2} ${my + mh + 3} M ${mx + mw / 2 - 4} ${my + mh + 3} L ${mx + mw / 2 + 4} ${my + mh + 3}`} stroke="#334155" strokeWidth={1.2} />
    </g>
  );
}

function furnCabinet(px: number, py: number, cw: number, ch: number) {
  return (
    <g>
      <rect x={px} y={py} width={cw} height={ch} rx={1.5} fill="#f1f5f9" stroke="#475569" strokeWidth={1.1} />
      <rect x={px + 2} y={py + 1.5} width={cw - 4} height={2} rx={1} fill="#e0f2fe" />
      <path d={`M ${px + cw / 3} ${py + 2} L ${px + cw / 3} ${py + ch - 2} M ${px + (cw * 2) / 3} ${py + 2} L ${px + (cw * 2) / 3} ${py + ch - 2}`} stroke="#94a3b8" strokeWidth={1} />
      <rect x={px + cw / 3 - 6} y={py + ch / 2 - 2.5} width={8} height={5} rx={1} fill="#ffffff" stroke="#64748b" strokeWidth={0.8} />
      <rect x={px + (cw * 2) / 3 - 6} y={py + ch / 2 - 2.5} width={8} height={5} rx={1} fill="#ffffff" stroke="#64748b" strokeWidth={0.8} />
      <circle cx={px + cw / 3 - 2} cy={py + ch / 2} r={1.2} fill="#334155" />
      <circle cx={px + cw / 3 + 2} cy={py + ch / 2} r={1.2} fill="#334155" />
      <circle cx={px + (cw * 2) / 3 - 2} cy={py + ch / 2} r={1.2} fill="#334155" />
      <circle cx={px + (cw * 2) / 3 + 2} cy={py + ch / 2} r={1.2} fill="#334155" />
    </g>
  );
}

function extra6(x: number, y: number, w: number, h: number, kindStr: string) {
  if (kindStr === "bed") {
    const px = x + w - 54;
    const py = y + 36;
    return (
      <g>
        <rect x={px} y={py} width={17} height={12} rx={2} fill="#fef3c7" stroke="#d97706" strokeWidth={1} />
        <path d={`M ${px + 3} ${py + 9} L ${px + 8} ${py + 9} L ${px + 10} ${py + 5} L ${px + 12} ${py + 11} L ${px + 14} ${py + 9}`} fill="none" stroke="#d97706" strokeWidth={1.1} />
        <circle cx={px + 14} cy={py + 3} r={1.5} fill="#f59e0b" stroke="#92400e" strokeWidth={0.7} />
      </g>
    );
  }
  if (kindStr === "emergency") {
    const px = x + 42;
    const py = y + 40;
    return (
      <g>
        <rect x={px} y={py} width={18} height={11} rx={1.5} fill="#ffffff" stroke="#dc2626" strokeWidth={1} />
        <rect x={px + 7} y={py + 2} width={4} height={7} fill="#dc2626" />
        <rect x={px + 5} y={py + 3.5} width={8} height={4} fill="#dc2626" />
        <rect x={px + 2} y={py + 12} width={14} height={2.4} rx={1} fill="#fecaca" stroke="#dc2626" strokeWidth={0.7} />
      </g>
    );
  }
  if (kindStr === "surgery") {
    const px = x + 10;
    const py = y + 42;
    return (
      <g>
        <rect x={px} y={py} width={20} height={16} rx={2} fill="#f1f5f9" stroke="#94a3b8" strokeWidth={0.9} />
        <rect x={px + 2} y={py + 2.5} width={4} height={4} fill="#14b8a6" />
        <rect x={px + 8} y={py + 2.5} width={4} height={4} fill="#f472b6" />
        <rect x={px + 14} y={py + 2.5} width={4} height={4} fill="#38bdf8" />
        <path d={`M ${px + 3} ${py + 11} L ${px + 9} ${py + 11} M ${px + 3} ${py + 13.5} L ${px + 17} ${py + 13.5}`} stroke="#64748b" strokeWidth={1} />
      </g>
    );
  }
  if (kindStr === "lab") {
    const px = x + w - 34;
    const py = y + 38;
    return (
      <g>
        <rect x={px} y={py} width={22} height={14} rx={2} fill="#f8fafc" stroke="#64748b" strokeWidth={0.9} />
        <circle cx={px + 6} cy={py + 7} r={3} fill="#38bdf8" opacity={0.8} stroke="#0369a1" strokeWidth={0.6} />
        <rect x={px + 12} y={py + 3} width={7} height={8} rx={1} fill="#f0f9ff" stroke="#64748b" strokeWidth={0.7} />
        <path d={`M ${px + 13} ${py + 6} L ${px + 18} ${py + 6} M ${px + 13} ${py + 8.5} L ${px + 16} ${py + 8.5}`} stroke="#38bdf8" strokeWidth={0.9} />
      </g>
    );
  }
  if (kindStr === "imaging" || kindStr === "echo" || kindStr === "endo") {
    const px = x + w - 34;
    const py = y + 44;
    return (
      <g>
        <rect x={px} y={py} width={22} height={11} rx={1.5} fill="#334155" />
        <path d={`M ${px + 2} ${py + 5.5} L ${px + 8} ${py + 5.5} L ${px + 10} ${py + 2.5} L ${px + 12} ${py + 8.5} L ${px + 14} ${py + 5.5} L ${px + 20} ${py + 5.5}`} fill="none" stroke="#22c55e" strokeWidth={1.1} />
      </g>
    );
  }
  if (kindStr === "dental") {
    const px = x + 40;
    const py = y + 20;
    return (
      <g>
        <circle cx={px + 9} cy={py + 7} r={7} fill="#ffffff" stroke="#64748b" strokeWidth={1} />
        <circle cx={px + 9} cy={py + 7} r={2.2} fill="#38bdf8" />
        <path d={`M ${px + 9} ${py + 14} L ${px + 9} ${py + 18}`} stroke="#64748b" strokeWidth={1.4} />
      </g>
    );
  }
  if (kindStr === "pharmacy") {
    const px = x + 42;
    const py = y + 20;
    return (
      <g>
        {[0, 1, 2].map((i) => (
          <g key={i}>
            <rect x={px + i * 10} y={py + 4} width={7} height={11} rx={1.5} fill={["#f87171", "#38bdf8", "#facc15"][i]} opacity={0.9} stroke="#64748b" strokeWidth={0.7} />
            <rect x={px + i * 10 + 1.5} y={py + 1.5} width={4} height={3} rx={1} fill="#334155" />
          </g>
        ))}
      </g>
    );
  }
  if (kindStr === "consult") {
    const px = x + w - 36;
    const py = y + 44;
    return (
      <g>
        <rect x={px} y={py} width={6} height={14} rx={1.5} fill="#fbbf24" stroke="#92400e" strokeWidth={0.8} />
        <path d={`M ${px + 3} ${py} L ${px + 3} ${py - 5} L ${px + 9} ${py - 5}`} fill="none" stroke="#92400e" strokeWidth={1.1} />
        <circle cx={px + 9} cy={py - 5} r={1.6} fill="#fff7ed" stroke="#92400e" strokeWidth={0.8} />
        <rect x={px + 11} y={py + 3} width={9} height={6} rx={1} fill="#ffffff" stroke="#94a3b8" strokeWidth={0.8} />
      </g>
    );
  }
  if (kindStr === "waiting" || kindStr === "classroom") {
    const px = x + w - 32;
    const py = y + 40;
    return (
      <g>
        <rect x={px} y={py} width={20} height={13} rx={1.5} fill="#0f172a" />
        <rect x={px + 2} y={py + 2} width={16} height={2} fill="#facc15" />
        <rect x={px + 2} y={py + 5.5} width={16} height={2} fill="#4ade80" />
        <rect x={px + 2} y={py + 9} width={11} height={2} fill="#38bdf8" />
      </g>
    );
  }
  if (kindStr === "reception") {
    const px = x + w - 32;
    const py = y + 36;
    return (
      <g>
        <rect x={px} y={py} width={20} height={15} rx={1.5} fill="#e0f2fe" stroke="#0369a1" strokeWidth={1} />
        <path d={`M ${px + 3} ${py + 4} L ${px + 17} ${py + 4} M ${px + 3} ${py + 7.5} L ${px + 17} ${py + 7.5} M ${px + 3} ${py + 11} L ${px + 12} ${py + 11}`} stroke="#0369a1" strokeWidth={1.1} />
      </g>
    );
  }
  if (kindStr === "nutrition") {
    const px = x + 10;
    const py = y + 22;
    return (
      <g>
        <rect x={px} y={py + 10} width={26} height={5} rx={2} fill="#e2e8f0" stroke="#64748b" strokeWidth={0.9} />
        <circle cx={px + 7} cy={py + 8} r={4} fill="#ffffff" stroke="#64748b" strokeWidth={0.9} />
        <circle cx={px + 19} cy={py + 8} r={4} fill="#ffffff" stroke="#64748b" strokeWidth={0.9} />
        <path d={`M ${px + 4} ${py + 8} Q ${px + 7} ${py + 4} ${px + 10} ${py + 8} M ${px + 16} ${py + 8} Q ${px + 19} ${py + 4} ${px + 22} ${py + 8}`} fill="none" stroke="#f59e0b" strokeWidth={1.2} />
      </g>
    );
  }
  return null;
}

function extra5(x: number, y: number, w: number, h: number, kindStr: string) {
  if (kindStr === "bed") return (<g><circle cx={x + w - 20} cy={y + 44} r={2.2} fill="#4ade80" stroke="#166534" strokeWidth={0.9} /><rect x={x + w - 26} y={y + 48} width={12} height={5} rx={1} fill="#dcfce7" stroke="#94a3b8" strokeWidth={0.8} /></g>);
  if (kindStr === "emergency") return (<g><rect x={x + 26} y={y + 24} width={10} height={10} rx={1.5} fill="#ffffff" stroke="#dc2626" strokeWidth={1} /><rect x={x + 29.5} y={y + 26} width={3} height={6} fill="#dc2626" /><rect x={x + 27} y={y + 27.5} width={6} height={3} fill="#dc2626" /></g>);
  if (kindStr === "surgery") return (<g><rect x={x + w - 26} y={y + 24} width={4} height={4} fill="#14b8a6" /><rect x={x + w - 20} y={y + 24} width={4} height={4} fill="#f472b6" /><rect x={x + w - 26} y={y + 30} width={10} height={7} rx={1} fill="#f1f5f9" stroke="#94a3b8" strokeWidth={0.8} /></g>);
  if (kindStr === "lab") return (<g><rect x={x + w - 30} y={y + 24} width={9} height={9} rx={2} fill="#f8fafc" stroke="#64748b" strokeWidth={0.9} /><circle cx={x + w - 25.5} cy={y + 28.5} r={2.4} fill="#38bdf8" opacity={0.8} /></g>);
  if (kindStr === "imaging" || kindStr === "echo" || kindStr === "endo") return (<g><rect x={x + w - 30} y={y + 24} width={14} height={7} rx={1.5} fill="#334155" /><path d={`M ${x + w - 29} ${y + 27.5} L ${x + w - 23} ${y + 27.5} L ${x + w - 21} ${y + 25} L ${x + w - 19} ${y + 29} L ${x + w - 17} ${y + 27.5}`} fill="none" stroke="#22c55e" strokeWidth={1.1} /></g>);
  if (kindStr === "dental") return (<g><circle cx={x + w - 18} cy={y + 28} r={5} fill="#ffffff" stroke="#64748b" strokeWidth={1} /><circle cx={x + w - 18} cy={y + 28} r={1.6} fill="#38bdf8" /></g>);
  if (kindStr === "pharmacy") return (<g><rect x={x + w - 28} y={y + 24} width={14} height={5} rx={1} fill="#f87171" opacity={0.85} /><rect x={x + w - 28} y={y + 31} width={14} height={5} rx={1} fill="#38bdf8" opacity={0.85} /></g>);
  if (kindStr === "consult") return (<g><rect x={x + 8} y={y + 24} width={6} height={11} fill="#fbbf24" stroke="#92400e" strokeWidth={0.8} /><path d={`M ${x + 11} ${y + 24} L ${x + 11} ${y + 20} L ${x + 15} ${y + 20}`} fill="none" stroke="#92400e" strokeWidth={1.1} /><circle cx={x + 15} cy={y + 20} r={1.4} fill="#fff7ed" stroke="#92400e" strokeWidth={0.8} /></g>);
  if (kindStr === "waiting" || kindStr === "classroom") return (<g><rect x={x + w - 24} y={y + 24} width={14} height={9} rx={1.5} fill="#0f172a" /><rect x={x + w - 22} y={y + 26} width={10} height={1.6} fill="#facc15" /><rect x={x + w - 22} y={y + 29} width={10} height={1.6} fill="#4ade80" /></g>);
  if (kindStr === "reception") return (<g><rect x={x + w - 28} y={y + 24} width={16} height={11} rx={1.5} fill="#e0f2fe" stroke="#0369a1" strokeWidth={1} /><path d={`M ${x + w - 25} ${y + 27} L ${x + w - 15} ${y + 27} M ${x + w - 25} ${y + 30} L ${x + w - 18} ${y + 30}`} stroke="#0369a1" strokeWidth={1.1} /></g>);
  if (kindStr === "nutrition") return (<g>{furnScale(x + w - 32, y + 48)}</g>);
  return null;
}

function furnAnesthesia(px: number, py: number) {
  return (
    <g>
      <rect x={px} y={py} width={18} height={20} rx={2} fill="#f1f5f9" stroke="#334155" strokeWidth={1.1} />
      <rect x={px + 2} y={py + 2} width={14} height={6} rx={1} fill="#0f172a" />
      <path d={`M ${px + 3} ${py + 5} L ${px + 7} ${py + 5} L ${px + 9} ${py + 3} L ${px + 11} ${py + 7} L ${px + 15} ${py + 5}`} fill="none" stroke="#22c55e" strokeWidth={1} />
      <circle cx={px + 5} cy={py + 13} r={2} fill="#38bdf8" opacity={0.85} />
      <circle cx={px + 13} cy={py + 13} r={2} fill="#facc15" opacity={0.85} />
      <path d={`M ${px + 18} ${py + 6} Q ${px + 24} ${py + 4} ${px + 25} ${py - 3}`} fill="none" stroke="#64748b" strokeWidth={1.4} />
      <rect x={px + 4} y={py + 20} width={3} height={4} fill="#475569" />
      <rect x={px + 11} y={py + 20} width={3} height={4} fill="#475569" />
    </g>
  );
}

function furnVentilator(px: number, py: number) {
  return (
    <g>
      <rect x={px} y={py} width={20} height={16} rx={2} fill="#f8fafc" stroke="#334155" strokeWidth={1.1} />
      <rect x={px + 2} y={py + 2} width={16} height={7} rx={1} fill="#0f172a" />
      <path d={`M ${px + 3} ${py + 5.5} L ${px + 8} ${py + 5.5} L ${px + 10} ${py + 3} L ${px + 12} ${py + 8} L ${px + 17} ${py + 5.5}`} fill="none" stroke="#38bdf8" strokeWidth={1} />
      <circle cx={px + 5} cy={py + 13} r={1.5} fill="#22c55e" />
      <circle cx={px + 10} cy={py + 13} r={1.5} fill="#facc15" />
      <circle cx={px + 15} cy={py + 13} r={1.5} fill="#f87171" />
      <path d={`M ${px + 20} ${py + 4} Q ${px + 26} ${py + 2} ${px + 27} ${py - 4}`} fill="none" stroke="#64748b" strokeWidth={1.4} />
      <path d={`M ${px + 4} ${py + 16} L ${px + 4} ${py + 21} M ${px + 16} ${py + 16} L ${px + 16} ${py + 21}`} stroke="#475569" strokeWidth={1.6} />
    </g>
  );
}

function furnDialysis(px: number, py: number) {
  return (
    <g>
      <rect x={px} y={py} width={20} height={22} rx={2} fill="#fef2f2" stroke="#991b1b" strokeWidth={1.1} />
      <circle cx={px + 10} cy={py + 8} r={5} fill="#ffffff" stroke="#64748b" strokeWidth={1} />
      <path d={`M ${px + 5.5} ${py + 8} A 4.5 4.5 0 0 1 ${px + 14.5} ${py + 8}`} fill="none" stroke="#dc2626" strokeWidth={1.5} />
      <path d={`M ${px + 5.5} ${py + 8} A 4.5 4.5 0 0 1 ${px + 14.5} ${py + 8}`} fill="none" stroke="#991b1b" strokeWidth={1.5} strokeDasharray="3 2" transform={`rotate(180 ${px + 10} ${py + 8})`} />
      <rect x={px + 3} y={py + 16} width={14} height={3} rx={1} fill="#dc2626" opacity={0.8} />
      <rect x={px + 3} y={py + 20} width={4} height={3} fill="#475569" />
      <rect x={px + 13} y={py + 20} width={4} height={3} fill="#475569" />
    </g>
  );
}

function furnBiohazard(px: number, py: number) {
  return (
    <g>
      <rect x={px} y={py} width={18} height={20} rx={2} fill="#fef9c3" stroke="#a16207" strokeWidth={1.1} />
      <path d={`M ${px + 9} ${py + 4} L ${px + 9} ${py + 11} M ${px + 9} ${py + 11} L ${px + 4} ${py + 15} M ${px + 9} ${py + 11} L ${px + 14} ${py + 15}`} stroke="#713f12" strokeWidth={1.6} />
      <circle cx={px + 9} cy={py + 11} r={1.7} fill="#713f12" />
      <circle cx={px + 4} cy={py + 15} r={1.5} fill="#facc15" stroke="#713f12" strokeWidth={0.7} />
      <circle cx={px + 14} cy={py + 15} r={1.5} fill="#facc15" stroke="#713f12" strokeWidth={0.7} />
      <rect x={px + 3} y={py + 17} width={12} height={1.6} rx={0.8} fill="#713f12" opacity={0.7} />
    </g>
  );
}

function furnOxygen(px: number, py: number) {
  return (
    <g>
      <rect x={px} y={py} width={18} height={24} rx={3} fill="#ecfdf5" stroke="#065f46" strokeWidth={1.1} />
      <rect x={px + 8} y={py - 3} width={2} height={4} fill="#065f46" />
      <circle cx={px + 9} cy={py - 4} r={2.2} fill="#ffffff" stroke="#065f46" strokeWidth={1} />
      <path d={`M ${px + 4} ${py + 7} Q ${px + 9} ${py + 3} ${px + 14} ${py + 7} Q ${px + 9} ${py + 11} ${px + 4} ${py + 7} Z`} fill="none" stroke="#059669" strokeWidth={1.3} />
      <path d={`M ${px + 9} ${py + 6} L ${px + 9} ${py + 14} M ${px + 5} ${py + 10} L ${px + 13} ${py + 10}`} stroke="#059669" strokeWidth={1.3} />
      <rect x={px + 3} y={py + 17} width={12} height={3} rx={1.5} fill="#059669" opacity={0.65} />
    </g>
  );
}

function furnVent(px: number, py: number) {
  return (
    <g>
      <rect x={px} y={py} width={26} height={17} rx={2} fill="#1e293b" stroke="#334155" strokeWidth={1} />
      <rect x={px + 2} y={py + 2} width={22} height={9} fill="#0ea5e9" opacity={0.3} />
      <polyline points={`${px + 3},${py + 7} ${px + 9},${py + 7} ${px + 12},${py + 3} ${px + 15},${py + 10} ${px + 18},${py + 7} ${px + 23},${py + 7}`} fill="none" stroke="#22c55e" strokeWidth={1.2} />
      <circle cx={px + 5} cy={py + 14} r={1.6} fill="#f87171" />
      <circle cx={px + 10} cy={py + 14} r={1.6} fill="#facc15" />
      <circle cx={px + 15} cy={py + 14} r={1.6} fill="#4ade80" />
      <rect x={px + 20} y={py + 13} width={4} height={2.5} fill="#94a3b8" />
      <path d={`M ${px + 13} ${py + 17} L ${px + 13} ${py + 21} M ${px + 9} ${py + 21} L ${px + 17} ${py + 21}`} stroke="#334155" strokeWidth={1.4} />
      <path d={`M ${px + 26} ${py + 6} Q ${px + 33} ${py + 4} ${px + 34} ${py - 3}`} fill="none" stroke="#38bdf8" strokeWidth={1.6} />
      <path d={`M ${px + 26} ${py + 6} Q ${px + 31} ${py + 5} ${px + 33} ${py + 2} Q ${px + 35} ${py - 1} ${px + 34} ${py - 3}`} fill="none" stroke="#38bdf8" strokeWidth={1.6} />
      <path d={`M ${px + 28} ${py + 8} Q ${px + 32} ${py + 7} ${px + 33} ${py + 3}`} fill="none" stroke="#7dd3fc" strokeWidth={1} strokeDasharray="2 1.5" />
    </g>
  );
}


function furnTrolley(px: number, py: number) {
  return (
    <g>
      <rect x={px} y={py} width={24} height={20} rx={2} fill="#f1f5f9" stroke="#334155" strokeWidth={1.2} />
      <path d={`M ${px + 2} ${py + 7} L ${px + 22} ${py + 7} M ${px + 2} ${py + 14} L ${px + 22} ${py + 14}`} stroke="#94a3b8" strokeWidth={1.2} />
      <rect x={px + 3} y={py + 2} width={7} height={3} rx={1} fill="#ef4444" />
      <rect x={px + 12} y={py + 9} width={7} height={3} rx={1} fill="#0284c7" />
      <rect x={px + 16} y={py + 16} width={5} height={2} rx={1} fill="#334155" />
      <circle cx={px + 4} cy={py + 23} r={2.4} fill="#334155" />
      <circle cx={px + 20} cy={py + 23} r={2.4} fill="#334155" />
      <path d={`M ${px} ${py + 3} L ${px - 4} ${py - 1}`} stroke="#64748b" strokeWidth={1.8} />
    </g>
  );
}

function furnWheelchair(px: number, py: number) {
  return (
    <g>
      <circle cx={px + 2} cy={py - 4} r={2} fill="#334155" />
      <path d={`M ${px + 1} ${py - 1} L ${px + 5} ${py + 5} L ${px + 13} ${py + 5} L ${px + 18} ${py + 10}`} fill="none" stroke="#334155" strokeWidth={1.8} />
      <path d={`M ${px + 5} ${py + 5} L ${px + 10} ${py + 12}`} stroke="#64748b" strokeWidth={1.6} />
      <circle cx={px + 7} cy={py + 11} r={5.5} fill="none" stroke="#334155" strokeWidth={1.6} />
      <circle cx={px + 17} cy={py + 13} r={2.4} fill="none" stroke="#334155" strokeWidth={1.4} />
      <path d={`M ${px + 13} ${py + 5} L ${px + 15} ${py + 1}`} stroke="#334155" strokeWidth={1.6} />
    </g>
  );
}

function furnScale(px: number, py: number) {
  return (
    <g>
      <rect x={px} y={py} width={20} height={4} rx={1} fill="#64748b" stroke="#334155" strokeWidth={1} />
      <rect x={px + 1} y={py + 1.2} width={18} height={1.6} rx={0.8} fill="#facc15" opacity={0.9} />
      <rect x={px + 8} y={py - 15} width={4} height={15} fill="#94a3b8" stroke="#334155" strokeWidth={0.9} />
      <circle cx={px + 10} cy={py - 16} r={4.5} fill="#ffffff" stroke="#334155" strokeWidth={1} />
      <circle cx={px + 10} cy={py - 16} r={4.5} fill="none" stroke="#38bdf8" strokeWidth={0.8} />
      <path d={`M ${px + 10} ${py - 16} L ${px + 13} ${py - 18} M ${px + 10} ${py - 16} L ${px + 8} ${py - 13}`} stroke="#334155" strokeWidth={1} />
    </g>
  );
}

function furnFridge(px: number, py: number) {
  return (
    <g>
      <rect x={px} y={py} width={19} height={26} rx={2} fill="#e0f2fe" stroke="#0369a1" strokeWidth={1.2} />
      <path d={`M ${px + 2} ${py + 9} L ${px + 17} ${py + 9} M ${px + 2} ${py + 18} L ${px + 17} ${py + 18}`} stroke="#38bdf8" strokeWidth={1.2} />
      <rect x={px + 15} y={py + 4} width={2} height={7} rx={1} fill="#0369a1" />
      <circle cx={px + 6} cy={py + 13} r={1.4} fill="#0284c7" />
      <circle cx={px + 10} cy={py + 22} r={1.4} fill="#0284c7" />
      <rect x={px + 3} y={py + 20} width={7} height={4} rx={1} fill="#ffffff" stroke="#38bdf8" strokeWidth={0.8} />
      <path d={`M ${px + 5} ${py + 2} L ${px + 14} ${py + 2}`} stroke="#7dd3fc" strokeWidth={1.4} />
    </g>
  );
}

function furnCentrifuge(px: number, py: number) {
  return (
    <g>
      <rect x={px} y={py} width={24} height={15} rx={2} fill="#f1f5f9" stroke="#334155" strokeWidth={1.2} />
      <circle cx={px + 12} cy={py + 7} r={5} fill="#ffffff" stroke="#64748b" strokeWidth={1.1} />
      {[0, 1, 2, 3].map((i) => (
        <circle key={i} cx={px + 12 + 3 * Math.cos(i * Math.PI / 2 + 0.4)} cy={py + 7 + 3 * Math.sin(i * Math.PI / 2 + 0.4)} r={1.3} fill="#38bdf8" />
      ))}
      <rect x={px + 3} y={py + 11} width={6} height={2.5} rx={1} fill="#334155" />
      <circle cx={px + 20} cy={py + 12} r={1.8} fill="#22c55e" stroke="#166534" strokeWidth={0.8} />
    </g>
  );
}

function furnSink(px: number, py: number) {
  return (
    <g>
      <rect x={px} y={py} width={26} height={12} rx={3} fill="#e2e8f0" stroke="#334155" strokeWidth={1.2} />
      <rect x={px + 3} y={py + 2} width={20} height={8} rx={2} fill="#bae6fd" opacity={0.7} />
      <ellipse cx={px + 13} cy={py + 6} rx={7} ry={2.6} fill="#7dd3fc" opacity={0.55} />
      <path d={`M ${px + 13} ${py} L ${px + 13} ${py - 6} L ${px + 19} ${py - 6} L ${px + 19} ${py - 3}`} fill="none" stroke="#64748b" strokeWidth={1.8} />
      <circle cx={px + 4} cy={py - 2} r={2} fill="#ffffff" stroke="#334155" strokeWidth={0.9} />
      <path d={`M ${px + 19} ${py - 2} L ${px + 19} ${py + 2} M ${px + 17} ${py} L ${px + 21} ${py}`} stroke="#38bdf8" strokeWidth={1.4} />
      <rect x={px + 2} y={py + 12} width={4} height={6} fill="#475569" />
      <rect x={px + 20} y={py + 12} width={4} height={6} fill="#475569" />
    </g>
  );
}

function furnDoor(room: { zone: string; rect: { x: number; y: number; w: number; h: number } }) {
  const { x, y, w, h } = room.rect;
  if (room.zone === "west") {
    return (
      <g>
        <rect x={x + w - 3} y={y + h / 2 - 9} width={3} height={18} fill="#ffffff" stroke="#64748b" strokeWidth={0.8} />
        <path d={`M ${x + w - 3} ${y + h / 2 + 9} A 18 18 0 0 1 ${x + w - 21} ${y + h / 2 - 9}`} fill="none" stroke="#94a3b8" strokeWidth={1} strokeDasharray="3 2" />
      </g>
    );
  }
  if (room.zone === "east") {
    return (
      <g>
        <rect x={x} y={y + h / 2 - 9} width={3} height={18} fill="#ffffff" stroke="#64748b" strokeWidth={0.8} />
        <path d={`M ${x + 3} ${y + h / 2 - 9} A 18 18 0 0 1 ${x + 21} ${y + h / 2 + 9}`} fill="none" stroke="#94a3b8" strokeWidth={1} strokeDasharray="3 2" />
      </g>
    );
  }
  return (
    <g>
      <rect x={x + w / 2 - 9} y={y + h - 3} width={18} height={3} fill="#ffffff" stroke="#64748b" strokeWidth={0.8} />
      <path d={`M ${x + w / 2 - 9} ${y + h - 3} A 18 18 0 0 1 ${x + w / 2 + 9} ${y + h - 21}`} fill="none" stroke="#94a3b8" strokeWidth={1} strokeDasharray="3 2" />
    </g>
  );
}

/** Detailed furniture shapes drawn inside each room cell (aria-hidden, pointer-events none).
 *  memo: `room` is a stable CLINIC_ROOMS entry, so selection/focus/search renders
 *  skip reconciling all ~2.3k furniture SVG nodes inside the 48 room cells. */
const RoomFurniture = memo(function RoomFurniture({ room }: { room: (typeof CLINIC_ROOMS)[number] }) {
  const kind = furnitureFor(room);
  const { x, y, w, h } = room.rect;
  const cx = x + w / 2;
  const dark = "#334155";
  const mid = "#64748b";
  const light = "#ffffff";
  const accent = "#0ea5e9";
  const chair = (jx: number, jy: number, key: string) => (
    <g key={key}>
      <rect x={jx - 5} y={jy - 4} width={10} height={8} rx={2} fill={light} stroke={mid} strokeWidth={1.2} />
      <rect x={jx - 5} y={jy - 9} width={10} height={4} rx={1.5} fill={light} stroke={mid} strokeWidth={1} />
    </g>
  );
  let body: ReactNode = null;
  if (kind === "consult" || kind === "office" || kind === "info") {
    body = (
      <g>
        {furnWindows(x, y, w)}
        {furnCabinet(x + 8, y + 20, 34, 13)}
        <rect x={x + 8} y={y + h - 26} width={w * 0.46} height={11} rx={2} fill={light} stroke={dark} strokeWidth={1.4} />
        {furnMonitor(x + 13, y + h - 43, 18, false)}
        <rect x={x + 34} y={y + h - 23} width={9} height={6} rx={1} fill="#ffffff" stroke={mid} strokeWidth={0.9} />
        <rect x={x + 45} y={y + h - 20} width={8} height={5} rx={1} fill="#e0f2fe" stroke={mid} strokeWidth={0.9} />
        <circle cx={x + 17} cy={y + h - 20} r={2.6} fill={accent} />
        {chair(cx + w * 0.33, y + h - 19, "c1")}
        {furnPlant(x + 8 + w * 0.46 - 5, y + h - 24)}
        {furnClock(x + w - 15, y + 31)}
        {furnDoor(room)}
      </g>
    );
  } else if (kind === "bed" || kind === "emergency" || kind === "rehab" || kind === "obgyn" || kind === "ortho" || kind === "oncall") {
    body = (
      <g>
        <rect x={x + 10} y={y + h - 28} width={w - 44} height={14} rx={3} fill={light} stroke={dark} strokeWidth={1.4} />
        <rect x={x + 7} y={y + h - 34} width={5} height={22} rx={2} fill="#e2e8f0" stroke={dark} strokeWidth={1.2} />
        <rect x={x + 15} y={y + h - 25} width={15} height={9} rx={2} fill={accent} opacity={0.55} />
        <rect x={x + 33} y={y + h - 25} width={w - 72} height={9} rx={2} fill="#38bdf8" opacity={0.35} stroke={mid} strokeWidth={0.8} />
        <circle cx={x + 14} cy={y + h - 12} r={1.6} fill={dark} />
        <circle cx={x + w - 36} cy={y + h - 12} r={1.6} fill={dark} />
        <rect x={x + w - 26} y={y + h - 26} width={16} height={16} rx={2} fill="#f1f5f9" stroke={dark} strokeWidth={1.2} />
        <path d={`M ${x + w - 24} ${y + h - 20} L ${x + w - 12} ${y + h - 20}`} stroke={mid} strokeWidth={1} />
        {kind !== "oncall" && (
          <g>
            <path d={`M ${x + w - 32} ${y + h - 44} L ${x + w - 32} ${y + h - 24}`} stroke={mid} strokeWidth={1.6} />
            <rect x={x + w - 36} y={y + h - 48} width={8} height={9} rx={2} fill="#e0f2fe" stroke={mid} strokeWidth={1} />
            <path d={`M ${x + w - 32} ${y + h - 39} Q ${x + w - 38} ${y + h - 30} ${x + w - 42} ${y + h - 26}`} fill="none" stroke="#38bdf8" strokeWidth={1.2} />
          </g>
        )}
        {kind === "bed" && furnMonitor(x + 8, y + 20, 22, true)}
        {kind === "emergency" && (
          <g>
            <rect x={x + 8} y={y + 20} width={13} height={13} rx={1.5} fill="#ffffff" stroke="#dc2626" strokeWidth={1} />
            <rect x={x + 12.5} y={y + 22.5} width={4} height={8} fill="#dc2626" />
            <rect x={x + 10.5} y={y + 24.5} width={8} height={4} fill="#dc2626" />
          </g>
        )}
        {kind === "obgyn" && (
          <g>
            <path d={`M ${x + 12} ${y + 19} L ${x + w - 12} ${y + 19}`} stroke={mid} strokeWidth={1.2} strokeDasharray="4 3" />
            <rect x={x + w - 32} y={y + 20} width={18} height={26} rx={2} fill="#fda4af" opacity={0.5} stroke="#e11d48" strokeWidth={1} />
            <path d={`M ${x + w - 27} ${y + 21} L ${x + w - 27} ${y + 45} M ${x + w - 22} ${y + 21} L ${x + w - 22} ${y + 45} M ${x + w - 17} ${y + 21} L ${x + w - 17} ${y + 45}`} stroke="#e11d48" strokeWidth={0.8} opacity={0.7} />
          </g>
        )}
        {kind === "rehab" && (
          <g>
            <circle cx={x + w - 18} cy={y + h - 21} r={7} fill={accent} opacity={0.45} stroke={accent} strokeWidth={1.2} />
            <rect x={x + 12} y={y + h - 16} width={w * 0.4} height={5} rx={2} fill="#fbbf24" opacity={0.65} />
            <path d={`M ${x + w - 46} ${y + h - 40} L ${x + w - 14} ${y + h - 40} M ${x + w - 46} ${y + h - 35} L ${x + w - 14} ${y + h - 35}`} stroke={dark} strokeWidth={1.6} />
          </g>
        )}
        {kind === "oncall" && (
          <g>
            <rect x={x + w - 26} y={y + h - 40} width={16} height={9} rx={1.5} fill={light} stroke={dark} strokeWidth={1.1} />
            <circle cx={x + w - 20} cy={y + h - 34} r={2.4} fill="#fde047" stroke="#a16207" strokeWidth={0.9} />
          </g>
        )}
        {furnDoor(room)}
      </g>
    );
  } else if (kind === "surgery") {
    body = (
      <g>
        <rect x={x + 6} y={y + 18} width={w - 12} height={h - 38} rx={3} fill="none" stroke="#14b8a6" strokeWidth={1.1} strokeDasharray="4 3" opacity={0.75} />
        <rect x={cx - 24} y={y + h - 28} width={48} height={12} rx={3} fill={light} stroke={dark} strokeWidth={1.4} />
        <rect x={cx - 19} y={y + h - 25} width={30} height={6} rx={2} fill="#e2e8f0" stroke={mid} strokeWidth={0.8} />
        <rect x={cx - 8} y={y + 15} width={16} height={4} rx={2} fill={dark} />
        <path d={`M ${cx} ${y + 19} L ${cx} ${y + 33}`} stroke={dark} strokeWidth={2} />
        <polygon points={`${cx - 15},${y + 47} ${cx + 15},${y + 47} ${cx + 6},${y + h - 30} ${cx - 6},${y + h - 30}`} fill="#fde047" opacity={0.35} stroke="#a16207" strokeWidth={0.9} />
        <ellipse cx={cx} cy={y + 47} rx={15} ry={4} fill="#fef9c3" stroke="#a16207" strokeWidth={1} />
        <rect x={x + 8} y={y + h - 30} width={17} height={18} rx={2} fill="#f1f5f9" stroke={dark} strokeWidth={1.2} />
        <rect x={x + 11} y={y + h - 27} width={11} height={6} rx={1} fill={accent} opacity={0.7} />
        <circle cx={x + 14} cy={y + h - 17} r={2.2} fill="none" stroke={mid} strokeWidth={1} />
        <circle cx={x + 20} cy={y + h - 17} r={2.2} fill="none" stroke={mid} strokeWidth={1} />
        {furnMonitor(x + w - 30, y + 20, 20, true)}
        <rect x={x + w - 30} y={y + h - 24} width={20} height={5} rx={1.5} fill={light} stroke={mid} strokeWidth={1} />
        <path d={`M ${x + w - 27} ${y + h - 21} L ${x + w - 14} ${y + h - 21}`} stroke={dark} strokeWidth={1.2} />
        <circle cx={cx - 36} cy={y + h - 15} r={4} fill={light} stroke={mid} strokeWidth={1.1} />
        <circle cx={cx + 36} cy={y + h - 15} r={4} fill={light} stroke={mid} strokeWidth={1.1} />
        {furnDoor(room)}
      </g>
    );
  } else if (kind === "lab" || kind === "bloodbank" || kind === "sterile" || kind === "vaccination" || kind === "blood") {
    const tubeFills = ["#38bdf8", "#f472b6", "#facc15", "#4ade80"];
    body = (
      <g>
        {furnWindows(x, y, w)}
        <rect x={x + 8} y={y + h - 26} width={w - 48} height={11} rx={2} fill={light} stroke={dark} strokeWidth={1.4} />
        {[0, 1, 2, 3].map((i) => (
          <g key={i}>
            <rect x={x + 13 + i * 12} y={y + h - 33} width={5} height={8} rx={1.5} fill={tubeFills[i]} opacity={0.85} stroke={mid} strokeWidth={0.7} />
            <rect x={x + 13 + i * 12} y={y + h - 35} width={5} height={2.5} fill={dark} />
          </g>
        ))}
        {kind === "lab" && (
          <g>
            <rect x={x + w - 50} y={y + h - 24} width={13} height={3} rx={1.5} fill={dark} />
            <path d={`M ${x + w - 44} ${y + h - 24} L ${x + w - 40} ${y + h - 36}`} stroke={dark} strokeWidth={2} />
            <circle cx={x + w - 39} cy={y + h - 37} r={3.4} fill="#e0f2fe" stroke={dark} strokeWidth={1.1} />
            <rect x={x + w - 52} y={y + h - 29} width={11} height={3} rx={1} fill={mid} />
          </g>
        )}
        {kind === "bloodbank" && (
          <g>
            <circle cx={x + w - 42} cy={y + h - 31} r={6.5} fill="#ffffff" stroke={dark} strokeWidth={1.2} />
            <circle cx={x + w - 42} cy={y + h - 31} r={2.2} fill={accent} />
            <circle cx={x + w - 47} cy={y + h - 27} r={1.3} fill="#f472b6" />
            <circle cx={x + w - 37} cy={y + h - 27} r={1.3} fill="#38bdf8" />
          </g>
        )}
        {(kind === "lab" || kind === "sterile") && (
          <g>
            <rect x={x + 60} y={y + h - 24} width={18} height={6} rx={1.5} fill="#bae6fd" stroke={mid} strokeWidth={0.9} />
            <path d={`M ${x + 69} ${y + h - 24} L ${x + 69} ${y + h - 29} L ${x + 73} ${y + h - 29}`} fill="none" stroke={dark} strokeWidth={1.3} />
          </g>
        )}
        <rect x={x + w - 25} y={y + h - 42} width={17} height={29} rx={2} fill={light} stroke={dark} strokeWidth={1.3} />
        <path d={`M ${x + w - 13} ${y + h - 38} L ${x + w - 13} ${y + h - 28}`} stroke={mid} strokeWidth={1.4} />
        <rect x={x + w - 22} y={y + h - 40} width={6} height={4} fill={accent} opacity={0.8} />
        {kind === "sterile" && <circle cx={x + w - 16.5} cy={y + h - 22} r={4} fill="none" stroke={mid} strokeWidth={1.2} />}
        <rect x={x + 8} y={y + h - 14} width={10} height={8} rx={1.5} fill="#ef4444" stroke="#991b1b" strokeWidth={1} />
        <rect x={x + 7} y={y + h - 16} width={12} height={3} rx={1} fill="#991b1b" />
        {kind === "blood" && [0, 1, 2].map((i) => chair(x + w - 62 + i * 16, y + h - 36, "b" + i))}
        {furnDoor(room)}
      </g>
    );
  } else if (kind === "imaging" || kind === "echo" || kind === "endo" || kind === "eye" || kind === "ent") {
    body = (
      <g>
        {furnWindows(x, y, w)}
        <rect x={x + 8} y={y + h - 28} width={w * 0.45} height={13} rx={3} fill={light} stroke={dark} strokeWidth={1.4} />
        <rect x={x + 12} y={y + h - 25} width={13} height={8} rx={2} fill={accent} opacity={0.5} />
        {kind === "imaging" && (
          <g>
            <path d={`M ${x + w - 38} ${y + h - 13} A 21 21 0 0 1 ${x + w - 14} ${y + h - 13}`} fill="none" stroke={dark} strokeWidth={3} />
            <path d={`M ${x + w - 34} ${y + h - 13} A 16 16 0 0 1 ${x + w - 18} ${y + h - 13}`} fill="none" stroke={accent} strokeWidth={1.4} />
          </g>
        )}
        {kind === "echo" && <rect x={x + 12} y={y + h - 12} width={30} height={5} rx={1} fill={dark} opacity={0.75} />}
        {kind === "endo" && (
          <g>
            <rect x={x + w - 26} y={y + h - 42} width={17} height={29} rx={2} fill="#f1f5f9" stroke={dark} strokeWidth={1.2} />
            <rect x={x + w - 22} y={y + h - 39} width={9} height={7} fill={accent} opacity={0.7} />
            <circle cx={x + w - 18} cy={y + h - 27} r={2.4} fill="none" stroke={mid} strokeWidth={1} />
            <circle cx={x + w - 18} cy={y + h - 27} r={5} fill="none" stroke={mid} strokeWidth={1} strokeDasharray="3 2" />
          </g>
        )}
        {furnMonitor(x + w - 32, y + 8, 16, kind !== "ent")}
        {kind === "eye" && (
          <g>
            <rect x={x + 8} y={y + 21} width={17} height={25} rx={1.5} fill="#ffffff" stroke={mid} strokeWidth={1} />
            {[0, 1, 2, 3, 4].map((i) => (
              <rect key={i} x={x + 11 + i} y={y + 25 + i * 4} width={11 - i * 1.6} height={1.6} fill={dark} />
            ))}
          </g>
        )}
        {kind === "ent" && (
          <g>
            <path d={`M ${x + w - 16} ${y + h - 28} L ${x + w - 24} ${y + h - 40}`} stroke={dark} strokeWidth={1.8} />
            <ellipse cx={x + w - 26} cy={y + h - 41} rx={6} ry={3} fill="#fde047" stroke="#a16207" strokeWidth={1} transform={`rotate(-25 ${x + w - 26} ${y + h - 41})`} />
          </g>
        )}
        {furnDoor(room)}
      </g>
    );
  } else if (kind === "dental") {
    body = (
      <g>
        {furnWindows(x, y, w)}
        {furnCabinet(x + 8, y + 20, 30, 12)}
        <polygon points={`${cx - 20},${y + h - 28} ${cx - 31},${y + h - 45} ${cx - 22},${y + h - 47} ${cx - 11},${y + h - 30}`} fill={light} stroke={dark} strokeWidth={1.3} />
        <rect x={cx - 20} y={y + h - 28} width={42} height={13} rx={4} fill={light} stroke={dark} strokeWidth={1.4} />
        <rect x={cx - 33} y={y + h - 48} width={11} height={6} rx={2.5} fill="#e0f2fe" stroke={dark} strokeWidth={1} />
        <path d={`M ${cx + 24} ${y + h - 44} L ${cx + 34} ${y + h - 42}`} stroke={dark} strokeWidth={1.8} />
        <ellipse cx={cx + 36} cy={y + h - 41} rx={7} ry={3.4} fill="#fde047" stroke="#a16207" strokeWidth={1} transform={`rotate(18 ${cx + 36} ${y + h - 41})`} />
        <rect x={x + 8} y={y + h - 24} width={19} height={10} rx={2} fill="#f1f5f9" stroke={dark} strokeWidth={1.1} />
        <circle cx={x + 13} cy={y + h - 19} r={1.7} fill="#ef4444" />
        <circle cx={x + 18} cy={y + h - 19} r={1.7} fill="#0284c7" />
        <circle cx={cx + 38} cy={y + h - 18} r={5} fill={light} stroke={mid} strokeWidth={1.1} />
        <path d={`M ${cx + 38} ${y + h - 18} L ${cx + 38} ${y + h - 13}`} stroke={mid} strokeWidth={1.6} />
        {furnDoor(room)}
      </g>
    );
  } else if (kind === "pharmacy" || kind === "retail" || kind === "archive") {
    const bottleFills = ["#f59e0b", "#38bdf8", "#f472b6", "#4ade80", "#a78bfa", "#fb923c"];
    body = (
      <g>
        <rect x={x + 8} y={y + h - 42} width={w - 16} height={9} rx={1.5} fill={light} stroke={dark} strokeWidth={1.3} />
        <rect x={x + 8} y={y + h - 29} width={w - 16} height={9} rx={1.5} fill={light} stroke={mid} strokeWidth={1.3} />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <rect key={"t" + i} x={x + 12 + i * ((w - 28) / 6)} y={y + h - 48} width={7} height={6} rx={1} fill={bottleFills[i]} opacity={0.85} stroke={mid} strokeWidth={0.6} />
        ))}
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <rect key={"b" + i} x={x + 15 + i * ((w - 28) / 6)} y={y + h - 35} width={7} height={6} rx={1} fill={bottleFills[(i + 3) % 6]} opacity={0.85} stroke={mid} strokeWidth={0.6} />
        ))}
        <rect x={x + 8} y={y + h - 16} width={w - 16} height={10} rx={2} fill="#e2e8f0" stroke={dark} strokeWidth={1.3} />
        <rect x={x + w - 28} y={y + h - 21} width={12} height={6} rx={1} fill={dark} />
        <rect x={x + w - 26} y={y + h - 20} width={8} height={3} fill={accent} opacity={0.8} />
        {furnDoor(room)}
      </g>
    );
  } else if (kind === "waiting" || kind === "classroom") {
    body = (
      <g>
        {[0, 1, 2, 3].map((i) => chair(x + 20 + i * 24, y + h - 38, "w1-" + i))}
        {[0, 1, 2, 3].map((i) => chair(x + 20 + i * 24, y + h - 21, "w2-" + i))}
        <rect x={x + w - 34} y={y + 20} width={24} height={15} rx={2} fill={dark} />
        <rect x={x + w - 31} y={y + 23} width={18} height={2} fill="#ffffff" opacity={0.85} />
        <rect x={x + w - 31} y={y + 27} width={13} height={2} fill="#ffffff" opacity={0.65} />
        <rect x={x + w - 31} y={y + 31} width={15} height={2} fill="#ffffff" opacity={0.45} />
        {kind === "waiting" && (
          <g>
            <rect x={x + 8} y={y + 21} width={10} height={16} rx={2} fill="#e0f2fe" stroke={mid} strokeWidth={1} />
            <circle cx={x + 13} cy={y + 19} r={4} fill="#bae6fd" stroke={mid} strokeWidth={1} />
          </g>
        )}
        {kind === "classroom" && (
          <g>
            <rect x={x + 8} y={y + 20} width={36} height={17} rx={1.5} fill="#334155" stroke={dark} strokeWidth={1} />
            <rect x={x + 12} y={y + 24} width={28} height={2} fill="#ffffff" opacity={0.8} />
            <rect x={x + 12} y={y + 28} width={20} height={2} fill="#ffffff" opacity={0.55} />
            <rect x={x + 12} y={y + 32} width={24} height={2} fill="#ffffff" opacity={0.35} />
          </g>
        )}
        {furnPlant(x + w - 12, y + h - 13)}
        {furnDoor(room)}
      </g>
    );
  } else if (kind === "reception") {
    body = (
      <g>
        {furnWindows(x, y, w)}
        <rect x={x + w / 2 - 15} y={y + 19} width={30} height={8} rx={2} fill="#0284c7" opacity={0.85} />
        <rect x={x + w / 2 - 11} y={y + 22} width={22} height={2} fill="#ffffff" opacity={0.9} />
        <path d={`M ${x + 18} ${y + h - 15} L ${x + 18} ${y + h - 30} L ${x + w - 18} ${y + h - 30} L ${x + w - 18} ${y + h - 15} Z`} fill={light} stroke={dark} strokeWidth={1.4} />
        <rect x={x + 18} y={y + h - 40} width={12} height={11} rx={1.5} fill={light} stroke={dark} strokeWidth={1.2} />
        {furnMonitor(cx - 9, y + h - 42, 17, false)}
        {chair(cx - 20, y + h - 22, "r1")}
        {chair(cx + 20, y + h - 22, "r2")}
        <path d={`M ${x + 24} ${y + h - 11} Q ${x + w / 2} ${y + h - 5} ${x + w - 24} ${y + h - 11}`} fill="none" stroke="#b91c1c" strokeWidth={1.6} />
        <circle cx={x + 24} cy={y + h - 11} r={2.6} fill={dark} />
        <circle cx={x + w / 2} cy={y + h - 8} r={2.6} fill={dark} />
        <circle cx={x + w - 24} cy={y + h - 11} r={2.6} fill={dark} />
        {furnPlant(x + w - 12, y + h - 20)}
        {furnDoor(room)}
      </g>
    );
  } else if (kind === "infusion") {
    const step = (w - 36) / 3;
    body = (
      <g>
        <path d={`M ${x + 10} ${y + 19} L ${x + w - 10} ${y + 19}`} stroke={mid} strokeWidth={1.1} strokeDasharray="4 3" />
        {[0, 1, 2].map((i) => (
          <g key={i}>
            <rect x={x + 14 + i * step} y={y + h - 26} width={24} height={11} rx={3} fill={light} stroke={dark} strokeWidth={1.3} />
            <rect x={x + 11 + i * step} y={y + h - 38} width={8} height={14} rx={3} fill={light} stroke={dark} strokeWidth={1.2} />
            <rect x={x + 38 + i * step} y={y + h - 22} width={8} height={7} rx={2} fill="#e2e8f0" stroke={mid} strokeWidth={1} />
            <path d={`M ${x + 42 + i * step} ${y + h - 38} L ${x + 42 + i * step} ${y + h - 16}`} stroke={mid} strokeWidth={1.5} />
            <rect x={x + 39 + i * step} y={y + h - 42} width={6} height={8} rx={1.5} fill="#e0f2fe" stroke={mid} strokeWidth={0.9} />
            <path d={`M ${x + 42 + i * step} ${y + h - 34} Q ${x + 34 + i * step} ${y + h - 26} ${x + 26 + i * step} ${y + h - 21}`} fill="none" stroke="#38bdf8" strokeWidth={1.1} />
          </g>
        ))}
        {furnDoor(room)}
      </g>
    );
  } else if (kind === "psych" || kind === "nutrition") {
    body = (
      <g>
        <ellipse cx={cx} cy={y + h - 20} rx={w / 2 - 14} ry={11} fill="#0ea5e9" opacity={0.12} stroke="#0ea5e9" strokeWidth={1} strokeDasharray="5 3" />
        <rect x={x + 14} y={y + h - 38} width={27} height={10} rx={5} fill={light} stroke={dark} strokeWidth={1.3} />
        <rect x={x + 14} y={y + h - 30} width={27} height={16} rx={4} fill={light} stroke={dark} strokeWidth={1.3} />
        <rect x={x + w - 41} y={y + h - 38} width={27} height={10} rx={5} fill={light} stroke={dark} strokeWidth={1.3} />
        <rect x={x + w - 41} y={y + h - 30} width={27} height={16} rx={4} fill={light} stroke={dark} strokeWidth={1.3} />
        <rect x={cx - 10} y={y + h - 27} width={20} height={11} rx={2} fill="#e2e8f0" stroke={mid} strokeWidth={1.2} />
        <path d={`M ${cx} ${y + h - 27} L ${cx} ${y + h - 37}`} stroke={dark} strokeWidth={1.5} />
        <polygon points={`${cx - 6},${y + h - 44} ${cx + 6},${y + h - 44} ${cx + 4},${y + h - 37} ${cx - 4},${y + h - 37}`} fill="#fde047" stroke="#a16207" strokeWidth={1} />
        <circle cx={cx} cy={y + h - 40} r={7} fill="#fde047" opacity={0.22} />
        {kind === "nutrition" && (
          <g>
            <rect x={x + 10} y={y + h - 14} width={18} height={8} rx={2} fill={dark} />
            <rect x={x + 13} y={y + h - 12} width={12} height={3} fill={accent} opacity={0.85} />
            <rect x={x + w - 30} y={y + 20} width={20} height={24} rx={1.5} fill="#ffffff" stroke={mid} strokeWidth={1} />
            <path d={`M ${x + w - 26} ${y + 27} L ${x + w - 14} ${y + 27} M ${x + w - 26} ${y + 32} L ${x + w - 14} ${y + 32} M ${x + w - 26} ${y + 37} L ${x + w - 17} ${y + 37}`} stroke={dark} strokeWidth={1.2} />
          </g>
        )}
        {kind === "psych" && furnPlant(x + w - 13, y + h - 24)}
        {furnDoor(room)}
      </g>
    );
  } else if (kind === "cafe") {
    body = (
      <g>
        <rect x={x + 8} y={y + 20} width={w - 34} height={9} rx={1.5} fill="#e2e8f0" stroke={dark} strokeWidth={1.2} />
        {[0, 1, 2].map((i) => (
          <circle key={i} cx={x + 20 + i * 18} cy={y + 24} r={2.4} fill="#ffffff" stroke="#b91c1c" strokeWidth={1} />
        ))}
        <rect x={x + w - 28} y={y + 20} width={20} height={15} rx={1.5} fill={dark} />
        <rect x={x + w - 24} y={y + 24} width={12} height={2} fill="#ffffff" opacity={0.85} />
        <rect x={x + w - 24} y={y + 28} width={9} height={2} fill="#ffffff" opacity={0.55} />
        {[0, 1, 2].map((i) => (
          <g key={i}>
            <circle cx={x + 30 + i * ((w - 60) / 2)} cy={y + h - 27} r={8} fill={light} stroke={dark} strokeWidth={1.2} />
            <circle cx={x + 30 + i * ((w - 60) / 2)} cy={y + h - 27} r={2} fill="#f472b6" />
            {chair(x + 30 + i * ((w - 60) / 2), y + h - 14, "ca" + i)}
          </g>
        ))}
        {furnDoor(room)}
      </g>
    );
  } else if (kind === "kids") {
    body = (
      <g>
        <ellipse cx={cx} cy={y + h - 21} rx={44} ry={12} fill="#fde68a" opacity={0.5} />
        <rect x={x + 12} y={y + h - 30} width={30} height={11} rx={2} fill={light} stroke={dark} strokeWidth={1.2} />
        <rect x={x + 17} y={y + h - 16} width={8} height={8} rx={1.5} fill="#fbcfe8" stroke={mid} strokeWidth={1} />
        <rect x={x + 31} y={y + h - 16} width={8} height={8} rx={1.5} fill="#bae6fd" stroke={mid} strokeWidth={1} />
        <circle cx={x + w - 17} cy={y + h - 18} r={8} fill="#fbbf24" stroke="#b45309" strokeWidth={1.1} />
        <path d={`M ${x + w - 24} ${y + h - 21} Q ${x + w - 17} ${y + h - 25} ${x + w - 10} ${y + h - 21}`} fill="none" stroke="#b45309" strokeWidth={1.2} />
        <rect x={x + w - 48} y={y + h - 26} width={9} height={9} rx={1.5} fill="#f87171" stroke="#991b1b" strokeWidth={0.9} />
        <rect x={x + w - 38} y={y + h - 26} width={9} height={9} rx={1.5} fill="#38bdf8" stroke="#075985" strokeWidth={0.9} />
        <rect x={x + w - 43} y={y + h - 35} width={9} height={9} rx={1.5} fill="#4ade80" stroke="#166534" strokeWidth={0.9} />
        <rect x={x + 8} y={y + 20} width={22} height={26} rx={1.5} fill="#f1f5f9" stroke={mid} strokeWidth={1} />
        <rect x={x + 11} y={y + 24} width={4} height={12} fill="#f87171" />
        <rect x={x + 16} y={y + 24} width={4} height={12} fill="#38bdf8" />
        <rect x={x + 21} y={y + 24} width={4} height={12} fill="#4ade80" />
        <rect x={x + 11} y={y + 38} width={14} height={2} fill={mid} />
        {furnDoor(room)}
      </g>
    );
  } else {
    body = (
      <g>
        {kind === "atm" && (
          <g>
            <rect x={x + 10} y={y + 20} width={21} height={30} rx={2} fill="#1e293b" stroke={dark} strokeWidth={1.2} />
            <rect x={x + 14} y={y + 24} width={13} height={9} rx={1} fill={accent} opacity={0.85} />
            <rect x={x + 14} y={y + 36} width={13} height={6} rx={1} fill="#334155" />
            <circle cx={x + 17} cy={y + 39} r={1.2} fill="#fde047" />
            <circle cx={x + 21} cy={y + 39} r={1.2} fill="#fde047" />
            <circle cx={x + 25} cy={y + 39} r={1.2} fill="#fde047" />
          </g>
        )}
        {kind === "locker" && furnCabinet(x + 10, y + 20, w - 20, 32)}
        {kind === "phoneshop" && (
          <g>
            <rect x={x + w - 30} y={y + 20} width={20} height={26} rx={1.5} fill="#e0f2fe" stroke={mid} strokeWidth={1} />
            <circle cx={x + w - 20} cy={y + 30} r={5} fill="#ffffff" stroke={accent} strokeWidth={1.2} />
            <rect x={x + w - 24} y={y + 39} width={8} height={2.5} fill={dark} />
          </g>
        )}
        <rect x={x + 8} y={y + h - 26} width={w - 16} height={11} rx={2} fill={light} stroke={dark} strokeWidth={1.3} />
        {[0, 1, 2].map((i) => chair(x + 24 + i * 30, y + h - 35, "o" + i))}
        {furnDoor(room)}
      </g>
    );
  }
  const extra: ReactNode = (() => {
    if (kind === "bed") return (<g>{furnVent(x + w - 38, y + 38)}{furnVentilator(x + 8, y + 38)}{furnDialysis(x + w - 24, y + 18)}</g>);
    if (kind === "emergency") return (<g>{furnVent(x + w - 38, y + 20)}{furnTrolley(x + 8, y + 40)}{furnAnesthesia(x + w - 28, y + 42)}{furnOxygen(x + 8, y + 20)}</g>);
    if (kind === "surgery") return (<g>{furnSink(x + 8, y + 20)}{furnTrolley(x + w - 32, y + 52)}{furnAnesthesia(x + w - 28, y + 36)}</g>);
    if (kind === "lab") return (<g>{furnCentrifuge(x + 8, y + 20)}{furnBiohazard(x + w - 26, y + 20)}</g>);
    if (kind === "bloodbank") return (<g>{furnCentrifuge(x + 8, y + 20)}{furnSink(x + w - 36, y + 20)}</g>);
    if (kind === "sterile") return (<g>{furnSink(x + w - 36, y + 20)}{furnBiohazard(x + 8, y + 20)}</g>);
    if (kind === "imaging") return (<g><g opacity={0.75}><path d={`M ${x + w / 2 - 6} ${y + 14} L ${x + w / 2} ${y + 19} L ${x + w / 2 + 6} ${y + 14}`} fill="none" stroke={mid} strokeWidth={1.2} /><rect x={x + w / 2 - 6} y={y + 19} width={12} height={6} rx={2} fill="#ffffff" stroke={dark} strokeWidth={1.1} /><path d={`M ${x + w / 2 - 6} ${y + 21.5} L ${x + w / 2 + 6} ${y + 21.5} M ${x + w / 2 - 6} ${y + 23.5} L ${x + w / 2 + 2} ${y + 23.5}`} stroke={mid} strokeWidth={1} /></g></g>);
    if (kind === "echo") return (<g><g><rect x={x + 48} y={y + 19} width={20} height={6} rx={1.5} fill="#ffffff" stroke={mid} strokeWidth={1} /><rect x={x + 52} y={y + 15} width={4} height={5} rx={1} fill="#38bdf8" /><rect x={x + 59} y={y + 15} width={4} height={5} rx={1} fill="#f472b6" /></g></g>);
    if (kind === "endo") return (<g><g opacity={0.75}><rect x={x + 48} y={y + 12} width={20} height={6} rx={1.5} fill="#ffffff" stroke={mid} strokeWidth={1} /><rect x={x + 52} y={y + 12} width={4} height={5} rx={1} fill="#38bdf8" /><rect x={x + 59} y={y + 12} width={4} height={5} rx={1} fill="#f472b6" /></g></g>);
    if (kind === "dental") return (<g>{furnSink(x + w - 36, y + 20)}<g><rect x={x + 48} y={y + 18} width={22} height={8} rx={2} fill="#f1f5f9" stroke={dark} strokeWidth={1.1} /><circle cx={x + 55} cy={y + 22} r={2} fill="#22c55e" /><circle cx={x + 63} cy={y + 22} r={2} fill="#38bdf8" /><path d={`M ${x + 51} ${y + 24} L ${x + 67} ${y + 24}`} stroke={mid} strokeWidth={1} /></g></g>);
    if (kind === "pharmacy") return (<g>{furnFridge(x + 8, y + 18)}<g><rect x={x + 38} y={y + 19} width={w - 48} height={7} rx={1.5} fill="#ffffff" stroke={dark} strokeWidth={1.1} />{[0, 1, 2, 3, 4].map((i) => (<rect key={i} x={x + 42 + i * ((w - 56) / 5)} y={y + 13} width={6} height={6} rx={1} fill={["#f87171", "#38bdf8", "#facc15", "#4ade80", "#f472b6"][i]} opacity={0.9} stroke={mid} strokeWidth={0.6} />))}</g></g>);
    if (kind === "consult") return (<g>{furnScale(x + 8, y + 40)}<g><rect x={x + 52} y={y + 18} width={30} height={6} rx={3} fill="#ffffff" stroke={dark} strokeWidth={1.2} /><rect x={x + 55} y={y + 20} width={10} height={3} rx={1.5} fill={accent} opacity={0.55} /><path d={`M ${x + 56} ${y + 24} L ${x + 56} ${y + 27} M ${x + 78} ${y + 24} L ${x + 78} ${y + 27}`} stroke={mid} strokeWidth={1.2} /></g></g>);
    if (kind === "waiting" || kind === "reception") return (<g>{furnWheelchair(x + 8, y + 20)}</g>);
    if (kind === "cafe") return (<g>{furnFridge(x + w - 32, y + 20)}</g>);
    if (kind === "ortho") return (<g>{furnWheelchair(x + w - 28, y + 20)}<g><path d={`M ${x + 10} ${y + 18} L ${x + 13} ${y + 27} M ${x + 17} ${y + 18} L ${x + 20} ${y + 27} M ${x + 9} ${y + 21} L ${x + 14} ${y + 20} M ${x + 16} ${y + 21} L ${x + 21} ${y + 20}`} fill="none" stroke={mid} strokeWidth={1.4} /></g></g>);
    if (kind === "rehab") return (<g>{furnWheelchair(x + w - 28, y + 20)}<g><rect x={x + 10} y={y + 27} width={24} height={4} rx={2} fill="#e2e8f0" stroke={dark} strokeWidth={1} /><rect x={x + 14} y={y + 31} width={16} height={3} rx={1} fill={accent} opacity={0.5} /><circle cx={x + 22} cy={y + 26} r={3.5} fill="#f87171" opacity={0.65} stroke={mid} strokeWidth={0.8} /></g></g>);
    if (kind === "infusion") return (<g>{furnTrolley(x + 8, y + 20)}{furnOxygen(x + w - 24, y + 20)}</g>);
    if (kind === "vaccination") return (<g>{furnFridge(x + 8, y + 18)}<g><rect x={x + 38} y={y + 21} width={34} height={7} rx={1.5} fill="#ffffff" stroke={dark} strokeWidth={1.1} />{[0, 1, 2].map((i) => (<g key={i}><rect x={x + 43 + i * 11} y={y + 16} width={6} height={6} rx={1.5} fill="#bae6fd" stroke={mid} strokeWidth={0.7} /><rect x={x + 43 + i * 11} y={y + 14} width={6} height={2.5} fill={dark} /></g>))}</g></g>);
    if (kind === "blood") return (<g><g><rect x={x + 10} y={y + 20} width={28} height={10} rx={2} fill="#fef2f2" stroke={dark} strokeWidth={1.1} />{[0, 1, 2].map((i) => (<rect key={i} x={x + 14 + i * 9} y={y + 22} width={6} height={6} rx={2} fill="#dc2626" opacity={0.85} />))}<path d={`M ${x + 14} ${y + 30} L ${x + 34} ${y + 30}`} stroke={mid} strokeWidth={1} /></g></g>);
    if (kind === "eye") return (<g><g><rect x={x + 38} y={y + 23} width={28} height={7} rx={1.5} fill="#ffffff" stroke={mid} strokeWidth={1} /><circle cx={x + 45} cy={y + 20} r={2} fill="#334155" /><rect x={x + 52} y={y + 18} width={10} height={4} rx={1} fill="#fde047" stroke="#a16207" strokeWidth={0.8} /></g></g>);
    if (kind === "ent") return (<g><g><rect x={x + 8} y={y + 18} width={22} height={7} rx={1.5} fill="#f1f5f9" stroke={dark} strokeWidth={1.1} /><path d={`M ${x + 12} ${y + 25} L ${x + 12} ${y + 28} M ${x + 26} ${y + 25} L ${x + 26} ${y + 28} M ${x + 10} ${y + 21} L ${x + 28} ${y + 21}`} stroke={mid} strokeWidth={1.2} /></g></g>);
    if (kind === "obgyn") return (<g>{furnScale(x + 10, y + 44)}<g><rect x={x + 42} y={y + 19} width={26} height={7} rx={1.5} fill="#ffffff" stroke={mid} strokeWidth={1} /><rect x={x + 48} y={y + 15} width={5} height={5} fill="#fda4af" /><rect x={x + 57} y={y + 15} width={5} height={5} fill="#bae6fd" /></g></g>);
    if (kind === "oncall") return (<g><g><path d={`M ${x + 18} ${y + 28} L ${x + 18} ${y + 21} L ${x + 26} ${y + 19}`} fill="none" stroke={dark} strokeWidth={1.2} /><path d={`M ${x + 12} ${y + 20} L ${x + 30} ${y + 20} L ${x + 31} ${y + 24} L ${x + 11} ${y + 24} Z`} fill="#fde047" stroke="#a16207" strokeWidth={0.9} /><rect x={x + 38} y={y + 21} width={20} height={7} rx={1.5} fill="#ffffff" stroke={mid} strokeWidth={1} /><rect x={x + 43} y={y + 24} width={10} height={3} rx={1} fill={dark} /></g></g>);
    if (kind === "psych") return (<g><g><rect x={x + 12} y={y + 25} width={18} height={4} rx={1.5} fill="#e2e8f0" stroke={dark} strokeWidth={1.1} /><rect x={x + 16} y={y + 20} width={10} height={5} rx={1} fill="#ffffff" stroke={mid} strokeWidth={0.9} /><path d={`M ${x + 18} ${y + 22} L ${x + 24} ${y + 22}`} stroke={accent} strokeWidth={1.4} /></g></g>);
    if (kind === "nutrition") return (<g><g><path d={`M ${x + 42} ${y + 27} L ${x + 42} ${y + 21} L ${x + 49} ${y + 21} L ${x + 49} ${y + 27} Z`} fill="#e0f2fe" stroke={dark} strokeWidth={1} /><path d={`M ${x + 43.5} ${y + 24} L ${x + 47.5} ${y + 24}`} stroke={accent} strokeWidth={1.4} /></g></g>);
    if (kind === "kids") return (<g><g>{[0, 1, 2, 3].map((i) => (<circle key={i} cx={x + 52 + i * 11} cy={y + 21} r={4.5} fill={["#f87171", "#38bdf8", "#facc15", "#4ade80"][i]} opacity={0.8} stroke={mid} strokeWidth={0.8} />))}<path d={`M ${x + 47} ${y + 26} L ${x + 92} ${y + 26}`} stroke={mid} strokeWidth={1.2} /></g></g>);
    if (kind === "retail") return (<g><g><rect x={x + 10} y={y + 18} width={28} height={8} rx={2} fill="#f1f5f9" stroke={dark} strokeWidth={1.1} /><path d={`M ${x + 52} ${y + 28} L ${x + 56} ${y + 18} L ${x + 66} ${y + 18} L ${x + 70} ${y + 28} Z`} fill="#ffffff" stroke={mid} strokeWidth={1} /><path d={`M ${x + 57} ${y + 18} A 4 4 0 0 1 ${x + 65} ${y + 18}`} fill="none" stroke={dark} strokeWidth={1.2} /></g></g>);
    if (kind === "archive") return (<g><g><rect x={x + 10} y={y + 22} width={16} height={7} rx={1} fill="#e2e8f0" stroke={dark} strokeWidth={1} /><rect x={x + 14} y={y + 15} width={16} height={7} rx={1} fill="#f1f5f9" stroke={dark} strokeWidth={1} /><rect x={x + 32} y={y + 21} width={14} height={8} rx={1} fill="#e2e8f0" stroke={mid} strokeWidth={1} /><path d={`M ${x + 14} ${y + 18} L ${x + 30} ${y + 18} M ${x + 32} ${y + 25} L ${x + 46} ${y + 25}`} stroke={mid} strokeWidth={1} /></g></g>);
    if (kind === "office") return (<g><g><rect x={x + 52} y={y + 19} width={24} height={6} rx={1.5} fill="#f1f5f9" stroke={dark} strokeWidth={1.1} /><rect x={x + 58} y={y + 15} width={12} height={5} rx={1} fill="#ffffff" stroke={mid} strokeWidth={0.8} /><circle cx={x + 72} cy={y + 22} r={1.4} fill="#22c55e" /></g></g>);
    if (kind === "info") return (<g><g><rect x={x + w - 34} y={y + 18} width={24} height={10} rx={1.5} fill="#ffffff" stroke={mid} strokeWidth={1.1} /><path d={`M ${x + w - 29} ${y + 21} L ${x + w - 29} ${y + 26} M ${x + w - 22} ${y + 19} L ${x + w - 22} ${y + 26} M ${x + w - 15} ${y + 21} L ${x + w - 15} ${y + 26}`} stroke={accent} strokeWidth={1.4} /></g></g>);
    if (kind === "atm") return (<g>{furnPlant(x + w - 14, y + 32)}<g><rect x={x + w - 38} y={y + 22} width={3} height={16} fill={mid} /><rect x={x + w - 44} y={y + 18} width={15} height={9} rx={1.5} fill="#ffffff" stroke={dark} strokeWidth={1} /><path d={`M ${x + w - 41} ${y + 22} L ${x + w - 32} ${y + 22}`} stroke={accent} strokeWidth={1.6} /></g></g>);
    if (kind === "phoneshop") return (<g><g><rect x={x + 10} y={y + 20} width={28} height={8} rx={2} fill="#f1f5f9" stroke={dark} strokeWidth={1.1} /><rect x={x + 16} y={y + 15} width={6} height={6} rx={1} fill="#334155" /><rect x={x + 27} y={y + 15} width={6} height={6} rx={1} fill="#0ea5e9" opacity={0.8} /></g></g>);
    if (kind === "classroom") return (<g><g><path d={`M ${x + 62} ${y + 28} L ${x + 62} ${y + 21}`} stroke={dark} strokeWidth={1.4} /><circle cx={x + 62} cy={y + 19} r={4.5} fill="#bae6fd" stroke={dark} strokeWidth={1} /><path d={`M ${x + 58} ${y + 19} A 4.5 4.5 0 0 1 ${x + 66} ${y + 19} M ${x + 62} ${y + 15} L ${x + 62} ${y + 23}`} fill="none" stroke={accent} strokeWidth={0.9} /></g></g>);
    { const e5 = extra5(x, y, w, h, kind); const e6 = extra6(x, y, w, h, kind); return (e5 || e6) ? (<g>{e5}{e6}</g>) : null; }
  })();
  return <g aria-hidden="true" pointerEvents="none">{body}{extra}</g>;
});
const PROP_LIGHTS = [
  // SE light moved south-east of the east-exit lane (was 1120,792 whose glow
  // sat on the egress path); head now at x1196..1206 y826..842, clear of the
  // "Loi thoat hiem Dong" label (anchor end x1170, baseline 838, top ~826).
  { x: 245, y: 792 }, { x: 460, y: 792 }, { x: 880, y: 792 }, { x: 1190, y: 840 },
] as const;

// Static floor-plan backdrop (ground, corridors, zone labels, entrance, ER bay,
// exits, lifts and outdoor props). Hoisted to a module constant so React reuses
// the exact same element references across every selection/focus/search render
// and can bail out of reconciling these ~470 decorative SVG nodes.
/**
 * v125: the map copy is localized, so the hoisted constant became a factory
 * keyed by locale. Both dictionaries are built at most once per page and the
 * element tree is reused for every selection/focus/search render, which keeps
 * the v97 "static backdrop, ~470 decorative nodes not reconciled" property.
 * The Vietnamese branch renders byte-identical text to the pre-v125 hardcoded
 * strings so the v96/v97 source gates keep matching.
 */
function mapBackdropFor(copy: MapCopy) {
  return (
  <>
            {/* ground */}
            <rect x={-300} y={-200} width={1800} height={1260} fill="#cbd8e4" />
            <rect x={10} y={40} width={1180} height={756} rx={14} fill="#f4f7fb" stroke="#475569" strokeWidth={5} />
            {/* zone tints */}
            <rect x={10} y={40} width={215} height={756} fill="#fef9c3" opacity={0.45} />
            <rect x={1012} y={40} width={178} height={756} fill="#fee2e2" opacity={0.35} />
            {/* corridors */}
            {([164, 290, 416, 542, 668, 794].map((y) => (
              <g key={y}>
                <rect x={225} y={y} width={787} height={22} fill="#ffffff" opacity={0.85} />
                <line x1={235} y1={y + 11} x2={1002} y2={y + 11} stroke="#cbd5e1" strokeWidth={2} strokeDasharray="10 8" />
              </g>
            )))}
            <rect x={225} y={40} width={34} height={756} fill="#ffffff" opacity={0.7} />
            <rect x={1004} y={40} width={26} height={756} fill="#ffffff" opacity={0.7} />

            {/* zone labels */}
            <text x={117} y={58} textAnchor="middle" fontSize={15} fontWeight={800} fill="#713f12" stroke="#ffffff" strokeWidth={4} paintOrder="stroke">{copy.zoneWest}</text>
            <text x={632} y={58} textAnchor="middle" fontSize={15} fontWeight={800} fill="#1e293b" stroke="#ffffff" strokeWidth={4} paintOrder="stroke">{copy.zoneMain}</text>
            <text x={1040} y={58} textAnchor="middle" fontSize={15} fontWeight={800} fill="#7f1d1d" stroke="#ffffff" strokeWidth={4} paintOrder="stroke">{copy.zoneEast}</text>

            {/* entrance steps + road */}
            <rect x={560} y={796} width={275} height={40} fill="#94a3b8" />
            <rect x={560} y={796} width={275} height={40} fill="none" stroke="#64748b" strokeWidth={2} />
            {[0, 1].map((i) => (<rect key={i} x={648 - i * 14} y={836 + i * 6} width={100 + i * 28} height={5} fill="#e2e8f0" stroke="#94a3b8" strokeWidth={1} />))}
            <text x={697} y={810} textAnchor="middle" fontSize={15} fontWeight={800} fill="#0f172a" stroke="#f8fafc" strokeWidth={3.5} paintOrder="stroke" strokeLinejoin="round">{copy.gate}</text>
            <text x={697} y={834} textAnchor="middle" fontSize={15} fontWeight={700} fill="#1e293b" stroke="#f8fafc" strokeWidth={3} paintOrder="stroke" strokeLinejoin="round">{copy.parking}</text>
            {/* ER bay: the label lives in the 34-unit gap between P604
                (y438-530) and P605 (y564-656). At y458-532 the room cell
                painted over it and its text collided with P604's "Cấp cứu
                (ER)" label (bbox overlap 0.22-0.25, probe v95/v96). Keep
                both lines below the P604 focus-ring edge (y539) and above
                P605 so the bay stays readable and out of the room cells. */}
            <rect x={1012} y={531} width={178} height={32} rx={6} fill="#fecaca" opacity={0.8} />
            {/* Direct SVG labels must stay >=13px (audit gate v86), so both bay
                lines use 13px inside the 34-unit P604/P605 gap. The second line
                says "(Đông)" instead of "phía Đông" and is capped to 168 units
                (Chromium 390px hints would render the old 27-char copy ~204
                units wide, past x1190); y 548/559.5 keeps both bboxes inside
                y530-564 and off P604/P605 text. */}
            <text x={1101} y={548} textAnchor="middle" fontSize={13} fontWeight={800} fill="#991b1b" stroke="#fee2e2" strokeWidth={3} paintOrder="stroke" strokeLinejoin="round">{copy.bay1}</text>
            <text x={1101} y={559.5} textAnchor="middle" fontSize={13} fontWeight={700} fill="#7f1d1d" stroke="#fee2e2" strokeWidth={2.5} paintOrder="stroke" strokeLinejoin="round" textLength={168} lengthAdjust="spacingAndGlyphs">{copy.bay2}</text>
            {/* compass + exits */}
            <g aria-hidden="true" transform="translate(1154 84)">
              <circle r={22} fill="#ffffff" stroke="#64748b" strokeWidth={2} />
              <path d="M0 -16 L5 4 L0 0 L-5 4 Z" fill="#dc2626" />
              <text y={-26} textAnchor="middle" fontSize={12} fontWeight={800} fill="#334155">{copy.compass}</text>
            </g>
            <text x={16} y={802} fontSize={15} fontWeight={800} fill="#1e293b" stroke="#ffffff" strokeWidth={5} paintOrder="stroke">{copy.exitWest}</text>
            <text x={1170} y={838} textAnchor="end" fontSize={15} fontWeight={800} fill="#1e293b" stroke="#ffffff" strokeWidth={5} paintOrder="stroke">{copy.exitEast}</text>
            {/* Centre the 20-unit lift markers in their 22-unit corridors. */}
            {[{ x: 620, y: 301 }, { x: 620, y: 553 }, { x: 620, y: 679 }].map((p, i) => (
              <g key={i} aria-hidden="true" transform={`translate(${p.x} ${p.y})`}>
                <rect x={-29} y={-10} width={58} height={20} rx={4} fill="#334155" />
                <text textAnchor="middle" dy={3.8} fontSize={11} fontWeight={800} fill="#ffffff">{copy.lift}</text>
              </g>
            ))}

            {/* outdoor props v3: detailed parking, trees, lamps, benches, planters, signage */}
            <g aria-hidden="true" pointerEvents="none">
              <rect x={18} y={48} width={1164} height={740} rx={10} fill="none" stroke="#94a3b8" strokeWidth={1.5} strokeDasharray="12 6" opacity={0.55} />
              <g>
                <rect x={548} y={788} width={298} height={9} rx={4} fill="#334155" opacity={0.92} />
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <circle key={i} cx={562 + i * 56} cy={800} r={3.2} fill="#475569" />
                ))}
                <rect x={566} y={797} width={262} height={4} fill="#f8fafc" opacity={0.85} />
              </g>
              <g>
                {[0, 1, 2, 3, 4].map((i) => (
                  <rect key={i} x={640 + i * 24} y={842} width={13} height={12} rx={1} fill="#ffffff" opacity={0.9} />
                ))}
              </g>
              <g>
                <rect x={290} y={804} width={240} height={36} rx={6} fill="#94a3b8" opacity={0.85} />
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <rect key={i} x={338 + i * 37} y={808} width={2} height={28} fill="#f1f5f9" opacity={0.8} />
                ))}
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <g key={i} transform={`translate(${312 + i * 37} 820)`}>
                    <rect x={-9} y={-5} width={18} height={9} rx={4} fill="#334155" />
                    <rect x={-4} y={-8} width={9} height={5} rx={2} fill="#64748b" />
                    <circle cx={-8} cy={5} r={3} fill="#0f172a" />
                    <circle cx={8} cy={5} r={3} fill="#0f172a" />
                    <path d="M 6 -7 L 9 -2" stroke="#0f172a" strokeWidth={1.6} />
                  </g>
                ))}
                <text x={410} y={800} textAnchor="middle" fontSize={15} fontWeight={700} fill="#334155">{copy.motorbikeParking}</text>
              </g>
              <g>
                <rect x={852} y={812} width={136} height={32} rx={6} fill="#cbd5e1" opacity={0.9} />
                {[0, 1].map((i) => (
                  <rect key={i} x={898 + i * 44} y={816} width={2} height={24} fill="#f8fafc" opacity={0.85} />
                ))}
                {[0, 1, 2].map((i) => (
                  <g key={i} transform={`translate(${876 + i * 44} 828)`}>
                    <rect x={-16} y={-9} width={32} height={18} rx={5} fill="#64748b" stroke="#334155" strokeWidth={1} />
                    <rect x={-9} y={-6} width={16} height={12} rx={3} fill="#cbd5e1" />
                    <rect x={-6} y={-6} width={12} height={4} fill="#7dd3fc" opacity={0.85} />
                    <rect x={-15} y={-11} width={6} height={3} rx={1} fill="#0f172a" />
                    <rect x={9} y={-11} width={6} height={3} rx={1} fill="#0f172a" />
                    <rect x={-15} y={8} width={6} height={3} rx={1} fill="#0f172a" />
                    <rect x={9} y={8} width={6} height={3} rx={1} fill="#0f172a" />
                  </g>
                ))}
                <text x={920} y={808} textAnchor="middle" fontSize={15} fontWeight={700} fill="#1e293b" stroke="#cbd5e1" strokeWidth={3} paintOrder="stroke" strokeLinejoin="round">{copy.carParking}</text>
              </g>
              {[{ x: 250, y: 822 }, { x: 838, y: 798 }].map((t, i) => (
                <g key={i} transform={`translate(${t.x} ${t.y})`}>
                  <rect x={-14} y={-2} width={28} height={18} rx={3} fill="#dcfce7" stroke="#16a34a" strokeWidth={1.2} opacity={0.85} />
                  <rect x={-2} y={2} width={4} height={9} fill="#92400e" />
                  <circle cx={-6} cy={-5} r={9} fill="#4ade80" stroke="#15803d" strokeWidth={1.4} />
                  <circle cx={6} cy={-6} r={10} fill="#22c55e" stroke="#15803d" strokeWidth={1.4} />
                  <circle cx={0} cy={-12} r={9} fill="#4ade80" stroke="#15803d" strokeWidth={1.4} />
                  <circle cx={-3} cy={-13} r={3} fill="#bbf7d0" />
                </g>
              ))}
              {PROP_LIGHTS.map((lp, i) => (
                <g key={i} transform={`translate(${lp.x} ${lp.y})`}>
                  <rect x={-1.5} y={-13} width={3} height={13} fill="#475569" />
                  <path d="M 0 -13 Q 7 -15 10 -11" fill="none" stroke="#475569" strokeWidth={2} />
                  <rect x={6} y={-14} width={10} height={4} rx={2} fill="#facc15" stroke="#a16207" strokeWidth={1} />
                  <circle cx={11} cy={-10} r={8} fill="#fde047" opacity={0.25} />
                </g>
              ))}
              {[{ x: 375, y: 848 }, { x: 1142, y: 804 }].map((b, i) => (
                <g key={i} transform={`translate(${b.x} ${b.y})`}>
                  <rect x={-18} y={-7} width={36} height={3} rx={1.5} fill="#b45309" />
                  <rect x={-18} y={-2} width={36} height={3} rx={1.5} fill="#92400e" />
                  <rect x={-18} y={3} width={36} height={3} rx={1.5} fill="#b45309" />
                  <rect x={-14} y={6} width={4} height={5} fill="#57534e" />
                  <rect x={10} y={6} width={4} height={5} fill="#57534e" />
                  <rect x={22} y={-6} width={10} height={14} rx={2} fill="#65a30d" />
                  <rect x={21} y={-8} width={12} height={3} rx={1.5} fill="#3f6212" />
                </g>
              ))}
              <g transform="translate(460 812)">
                <rect x={0} y={0} width={96} height={18} rx={3} fill="#94a3b8" opacity={0.85} />
                {[0, 1, 2].map((i) => (
                  <path key={i} d={`M ${10 + i * 28} 16 A 9 9 0 0 1 ${28 + i * 28} 16`} fill="none" stroke="#334155" strokeWidth={2.2} />
                ))}
                {[0, 1].map((i) => (
                  <circle key={i} cx={30 + i * 34} cy={23} r={6} fill="none" stroke="#334155" strokeWidth={1.8} />
                ))}
              </g>
              <g>
                <rect x={36} y={842} width={210} height={12} rx={6} fill="#86efac" stroke="#16a34a" strokeWidth={1.4} />
                {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
                  <circle key={i} cx={50 + i * 26} cy={848} r={2.2} fill={i % 3 === 0 ? "#f472b6" : i % 3 === 1 ? "#fde047" : "#ffffff"} stroke="#15803d" strokeWidth={0.6} />
                ))}
                <rect x={852} y={848} width={136} height={8} rx={4} fill="#86efac" stroke="#16a34a" strokeWidth={1.2} />
                {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
                  <circle key={i} cx={866 + i * 16} cy={852} r={2.2} fill={i % 3 === 0 ? "#ffffff" : i % 3 === 1 ? "#f472b6" : "#fde047"} stroke="#15803d" strokeWidth={0.6} />
                ))}
              </g>
              <g transform="translate(862 814)">
                <rect x={-1.5} y={-16} width={3} height={26} fill="#475569" />
                <polygon points="0,-17 27,-13 0,-9" fill="#0284c7" stroke="#075985" strokeWidth={1} />
                <polygon points="0,-7 -25,-3 0,1" fill="#059669" stroke="#064e3b" strokeWidth={1} />
                <circle cy={-18} r={2.6} fill="#334155" />
              </g>
              <g>
                {[{ x: 1050, y: 552 }, { x: 1100, y: 556 }, { x: 1150, y: 552 }].map((cn, i) => (
                  <g key={i} transform={`translate(${cn.x} ${cn.y})`}>
                    <polygon points="0,-11 6,7 -6,7" fill="#ea580c" stroke="#9a3412" strokeWidth={1} />
                    <rect x={-3.2} y={-2} width={6.4} height={3} fill="#ffffff" />
                    <rect x={-7} y={7} width={14} height={2.5} rx={1} fill="#9a3412" />
                  </g>
                ))}
                <rect x={1096} y={470} width={10} height={36} fill="#ef4444" opacity={0.85} />
                <rect x={1088} y={483} width={26} height={10} fill="#ef4444" opacity={0.85} />
              </g>
              <g transform="translate(238 810)">
                <rect x={-22} y={4} width={4} height={12} fill="#57534e" />
                <rect x={18} y={4} width={4} height={12} fill="#57534e" />
                <rect x={-27} y={-20} width={54} height={26} rx={3} fill="#059669" stroke="#065f46" strokeWidth={1.2} />
                <rect x={-31} y={-25} width={62} height={5} rx={2.5} fill="#334155" />
                <rect x={-21} y={-15} width={16} height={16} fill="#ffffff" opacity={0.92} />
                <rect x={-18} y={-11} width={10} height={2} fill="#64748b" />
                <rect x={-18} y={-7} width={10} height={2} fill="#94a3b8" />
                <rect x={-18} y={-3} width={7} height={2} fill="#94a3b8" />
                <rect x={0} y={-15} width={20} height={3} fill="#bfdbfe" />
                <rect x={0} y={-10} width={20} height={3} fill="#bfdbfe" opacity={0.75} />
                <rect x={0} y={-5} width={14} height={3} fill="#bfdbfe" opacity={0.55} />
              </g>
              <g transform="translate(1178 800)">
                <rect x={-1.5} y={-12} width={3} height={12} fill="#475569" />
                <g transform="rotate(16)">
                  <rect x={0} y={-17} width={13} height={6} rx={2} fill="#0f172a" />
                  <circle cx={11} cy={-14} r={1.8} fill="#38bdf8" />
                </g>
              </g>
              <g transform="translate(1086 600)">
                <rect x={-46} y={-16} width={92} height={32} rx={7} fill="#f8fafc" stroke="#334155" strokeWidth={1.4} />
                <rect x={26} y={-13} width={18} height={26} rx={5} fill="#ffffff" stroke="#334155" strokeWidth={1.2} />
                <rect x={29} y={-30} width={15} height={18} rx={4} fill="#ffffff" stroke="#334155" strokeWidth={1.2} />
                <rect x={31} y={-27} width={11} height={8} rx={2} fill="#7dd3fc" />
                <rect x={-30} y={-12} width={40} height={10} rx={2} fill="#bae6fd" opacity={0.9} />
                <rect x={-38} y={-4} width={14} height={6} fill="#dc2626" />
                <rect x={-33} y={-9} width={4} height={16} fill="#dc2626" />
                <circle cx={-28} cy={17} r={7} fill="#0f172a" />
                <circle cx={-12} cy={17} r={7} fill="#0f172a" />
                <circle cx={20} cy={17} r={7} fill="#0f172a" />
                <circle cx={-28} cy={17} r={3} fill="#e2e8f0" />
                <circle cx={-12} cy={17} r={3} fill="#e2e8f0" />
                <circle cx={20} cy={17} r={3} fill="#e2e8f0" />
                <circle cx={36} cy={-4} r={3} fill="#facc15" stroke="#a16207" strokeWidth={0.8} />
                <rect x={-42} y={-13} width={3} height={7} fill="#38bdf8" />
                <rect x={-42} y={-2} width={3} height={7} fill="#38bdf8" />
              </g>
              <g>
                <rect x={1016} y={620} width={168} height={14} fill="#334155" opacity={0.75} />
                <rect x={1022} y={625} width={156} height={4} fill="#ffffff" opacity={0.85} />
                <path d="M 1026 627 L 1036 627 L 1032 624 L 1032 630 Z" fill="#ffffff" opacity={0.9} />
                <path d="M 1164 627 L 1174 627 L 1170 624 L 1170 630 Z" fill="#ffffff" opacity={0.9} />
                <rect x={600} y={856} width={90} height={6} rx={3} fill="#059669" opacity={0.9} />
                <polygon points="690,856 700,859 690,862" fill="#059669" />
              </g>
              <g>
                {[1032, 1070, 1108, 1146].map((bx, i) => (
                  <g key={i} transform={`translate(${bx} 640)`}>
                    <rect x={-1.5} y={-11} width={3} height={11} fill="#475569" />
                    <rect x={-4} y={-17} width={8} height={7} rx={1} fill={i % 2 === 0 ? "#facc15" : "#f8fafc"} stroke="#475569" strokeWidth={0.9} />
                    <rect x={-4} y={-14.5} width={8} height={2} fill={i % 2 === 0 ? "#334155" : "#facc15"} />
                  </g>
                ))}
                <g transform="translate(545 822)">
                  <rect x={-1.5} y={-13} width={3} height={13} fill="#475569" />
                  <rect x={-11} y={-27} width={22} height={15} rx={2} fill="#059669" stroke="#065f46" strokeWidth={1} />
                  <text textAnchor="middle" dy={1} fontSize={11} fontWeight={800} fill="#ffffff">P</text>
                </g>
                <g transform="translate(1180 250)">
                  <rect x={-1.5} y={-14} width={3} height={14} fill="#475569" />
                  <rect x={-1.5} y={-20} width={20} height={6} fill="#dc2626" />
                  <rect x={-1.5} y={-14} width={20} height={6} fill="#f8fafc" stroke="#94a3b8" strokeWidth={0.6} />
                  <rect x={-22} y={-20} width={3} height={12} fill="#075985" />
                </g>
                <g transform="translate(36 768)">
                  <rect x={-1.5} y={-10} width={3} height={10} fill="#475569" />
                  <ellipse cx={0} cy={-13} rx={6} ry={4} fill="#0f172a" />
                  <circle cx={4} cy={-13} r={2.2} fill="#38bdf8" />
                  <path d="M 5 -11 L 12 -7" stroke="#64748b" strokeWidth={1.4} />
                </g>
                <g>
                  <rect x={28} y={620} width={12} height={16} rx={2} fill="#0284c7" />
                  <rect x={25} y={616} width={18} height={5} rx={1.5} fill="#075985" />
                  <rect x={1144} y={620} width={12} height={16} rx={2} fill="#16a34a" />
                  <rect x={1141} y={616} width={18} height={5} rx={1.5} fill="#14532d" />
                  <rect x={1144} y={700} width={12} height={16} rx={2} fill="#eab308" />
                  <rect x={1141} y={696} width={18} height={5} rx={1.5} fill="#713f12" />
                </g>
                <g transform="translate(572 806)">
                  <path d="M 0 0 L 18 0 L 24 10 L 6 10 Z" fill="#94a3b8" />
                  <path d="M 18 0 L 24 10 L 30 0" fill="none" stroke="#64748b" strokeWidth={1.4} />
                  <rect x={-2} y={9} width={3} height={4} fill="#64748b" />
                  <rect x={21} y={9} width={3} height={4} fill="#64748b" />
                </g>
              </g>
            </g>

                        <g aria-hidden="true" pointerEvents="none">
              <g>
                <rect x={548} y={806} width={18} height={10} rx={2} fill="#475569" />
                <rect x={552} y={802} width={10} height={5} rx={1} fill="#f1f5f9" stroke="#64748b" strokeWidth={0.8} />
                <rect x={828} y={806} width={18} height={10} rx={2} fill="#475569" />
                <rect x={832} y={802} width={10} height={5} rx={1} fill="#f1f5f9" stroke="#64748b" strokeWidth={0.8} />
              </g>
              <g>
                <ellipse cx={250} cy={806} rx={22} ry={6} fill="#14532d" opacity={0.18} />
                <ellipse cx={838} cy={782} rx={22} ry={6} fill="#14532d" opacity={0.18} />
              </g>
              <g transform="translate(312 812)">
                <path d="M -8 -3 A 8 7 0 0 1 8 -3 L 6 3 L -6 3 Z" fill="#f8fafc" stroke="#334155" strokeWidth={1} />
                <rect x={-8} y={-1} width={16} height={2} fill="#0284c7" />
                <rect x={-2} y={2} width={4} height={2.4} rx={1} fill="#334155" />
              </g>
              <g transform="translate(976 828)">
                <rect x={-12} y={-6} width={24} height={9} rx={1.5} fill="#f8fafc" stroke="#334155" strokeWidth={1} />
                <circle cx={-7} cy={0} r={1.6} fill="#0f172a" />
                <circle cx={-1} cy={0} r={1.6} fill="#0f172a" />
                <circle cx={5} cy={0} r={1.6} fill="#0f172a" />
                <circle cx={10} cy={0} r={1.6} fill="#0f172a" />
                <path d="M -12 -2 L -16 -5" stroke="#334155" strokeWidth={1.2} />
              </g>
              <g transform="translate(700 806)">
                <rect x={-1} y={-4} width={2} height={20} fill="#64748b" />
                <rect x={-1} y={-9} width={8} height={5} rx={1} fill="#ffffff" stroke="#64748b" strokeWidth={0.8} />
                <circle cx={10} cy={-6} r={1.6} fill="#f87171" />
                <path d="M 2 -7 L 9 -7" stroke="#dc2626" strokeWidth={1.2} />
              </g>
              <g>
                <rect x={14} y={700} width={220} height={20} rx={3} fill="none" stroke="#94a3b8" strokeWidth={3} opacity={0.6} />
                <rect x={14} y={700} width={16} height={20} fill="#64748b" opacity={0.8} />
                <rect x={218} y={700} width={16} height={20} fill="#64748b" opacity={0.8} />
              </g>
            </g>

<g aria-hidden="true" pointerEvents="none">
              <g transform="translate(697 856)">
                {[0, 1, 2, 3].map((i) => (
                  <rect key={i} x={-36 + i * 18} y={-3} width={11} height={6} rx={1} fill="#f8fafc" opacity={0.92} />
                ))}
                <rect x={-44} y={-9} width={88} height={2} rx={1} fill="#475569" opacity={0.7} />
              </g>
              <g transform="translate(390 836)">
                <rect x={-1} y={-11} width={2} height={11} fill="#475569" />
                <rect x={-9} y={-18} width={18} height={8} rx={2} fill="#f8fafc" stroke="#64748b" strokeWidth={0.9} />
              </g>
              <g transform="translate(760 856)">
                <rect x={-16} y={-8} width={32} height={12} rx={3} fill="#0284c7" stroke="#075985" strokeWidth={1.1} />
                <circle cx={-11} cy={4} r={3} fill="#0f172a" />
                <circle cx={11} cy={4} r={3} fill="#0f172a" />
                <circle cx={-11} cy={4} r={1.2} fill="#e2e8f0" />
                <circle cx={11} cy={4} r={1.2} fill="#e2e8f0" />
                <circle cx={13} cy={-10} r={2.4} fill="#facc15" stroke="#a16207" strokeWidth={0.8} />
              </g>
              <g transform="translate(560 850)">
                <rect x={-84} y={-2} width={168} height={5} rx={2} fill="#64748b" opacity={0.75} />
                {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
                  <rect key={i} x={-80 + i * 20} y={1} width={10} height={3} fill="#94a3b8" opacity={0.9} />
                ))}
              </g>
              <g transform="translate(1010 640)">
                <rect x={-1.5} y={-19} width={3} height={15} fill="#475569" />
                <rect x={0} y={-23} width={16} height={5} fill="#dc2626" />
                <rect x={0} y={-18} width={16} height={5} fill="#f8fafc" stroke="#94a3b8" strokeWidth={0.6} />
                <rect x={0} y={-13} width={16} height={5} fill="#dc2626" />
              </g>
              <g transform="translate(410 806)">
                <rect x={-34} y={-7} width={68} height={14} rx={3} fill="#e2e8f0" stroke="#94a3b8" strokeWidth={1} />
                <path d="M -30 -4 L 30 -4 M -30 0 L 30 0 M -30 4 L 30 4" stroke="#cbd5e1" strokeWidth={1.4} />
                <rect x={-34} y={5} width={68} height={3} fill="#94a3b8" opacity={0.8} />
              </g>
              <g transform="translate(216 726)">
                <rect x={-22} y={-2} width={44} height={5} rx={2.5} fill="#334155" />
                <rect x={-20} y={3} width={40} height={3} rx={1.5} fill="#64748b" />
                <rect x={-18} y={6} width={4} height={10} fill="#475569" />
                <rect x={14} y={6} width={4} height={10} fill="#475569" />
                <circle cx={-22} cy={9} r={2.4} fill="#0f172a" /><circle cx={22} cy={9} r={2.4} fill="#0f172a" />
                <path d="M -24 -2 L -32 -7" stroke="#64748b" strokeWidth={1.6} />
              </g>
              <g transform="translate(1012 500)">
                <rect x={-14} y={-6} width={9} height={14} rx={2} fill="#334155" />
                <rect x={4} y={-6} width={9} height={14} rx={2} fill="#ffffff" stroke="#334155" strokeWidth={1} />
                <rect x={-16} y={8} width={30} height={4} rx={2} fill="#64748b" />
                <path d="M -12 -10 L -12 -6 M -8 -10 L -8 -6" stroke="#94a3b8" strokeWidth={1.4} />
              </g>
              <g>
                {[0, 1, 2, 3].map((i) => (<rect key={i} x={1024 + i * 36} y={506} width={18} height={3} rx={1.5} fill="#ffffff" opacity={0.85} />))}
              </g>
              <g transform="translate(36 560)">
                <rect x={-1.5} y={-9} width={3} height={9} fill="#475569" />
                <ellipse cx={0} cy={-12} rx={6} ry={4} fill="#0f172a" />
                <circle cx={4} cy={-12} r={2.2} fill="#38bdf8" />
                <path d="M 5 -10 L 12 -6" stroke="#64748b" strokeWidth={1.4} />
              </g>
              <g transform="translate(1058 430)">
                <rect x={-1.5} y={-10} width={3} height={10} fill="#475569" />
                <rect x={-9} y={-18} width={18} height={9} rx={2} fill="#f8fafc" stroke="#64748b" strokeWidth={0.9} />
                <path d="M 0 -9 L 0 -4" stroke="#64748b" strokeWidth={1.2} />
              </g>
            </g>
  </>
  );
}

export default function Clinic2DClient() {
  const { t, locale } = useI18n();
  const [selectedId, setSelectedId] = useState<string>("p404");
  const [query, setQuery] = useState("");
  const [zone, setZone] = useState<ClinicZone | "all">("all");
  const [category, setCategory] = useState<ClinicCategory | "all">("all");
  const [openOnly, setOpenOnly] = useState(false);
  const [showRoute, setShowRoute] = useState(true);
  const [view, setView] = useState<ViewBox>(FULL_VIEW);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);
  const [listSort, setListSort] = useState<ListSort>("relevance");
  const selectedRowRef = useRef<HTMLButtonElement>(null);
  const detailTitleRef = useRef<HTMLHeadingElement>(null);
  const pendingDetailFocus = useRef(false);
  const listItemRefs = useRef<Map<string, HTMLButtonElement | null>>(new Map());
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isCompact, setIsCompact] = useState(false);

  const svgRef = useRef<SVGSVGElement>(null);
  const mapSectionRef = useRef<HTMLElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const dragRef = useRef<{ sx: number; sy: number; vx: number; vy: number; moved: boolean } | null>(null);

  // v102: keep scroll-padding-top in sync with the real sticky header height.
  // The old CSS hard-coded 220px (<=639px) and 0px (sm+), but the header is
  // 225-366px tall at 640-1280, so the skip link / anchor / focus scrolling
  // parked the room-list heading and first rows UNDER the sticky header.
  // When the header is not sticky (short viewports, max-height:560px rule)
  // only a small breathing gap is left.
  useEffect(() => {
    const el = headerRef.current;
    if (!el || typeof window === "undefined") return;
    const apply = () => {
      const pos = window.getComputedStyle(el).position;
      const sticky = pos === "sticky" || pos === "fixed";
      const h = sticky ? Math.ceil(el.getBoundingClientRect().height) : 0;
      document.documentElement.style.scrollPaddingTop = `${h + 8}px`;
    };
    apply();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(apply) : null;
    ro?.observe(el);
    window.addEventListener("resize", apply);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", apply);
      document.documentElement.style.scrollPaddingTop = "";
    };
  }, []);

  // v125: filter state is in the URL (?q= ?zone= ?category= ?open=) so a
  // filtered view is shareable and Back steps through filter changes. ?room=
  // stays on replaceState (selection is not a history step, that is v87).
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
    // ?room=: fly to the room. A deep link wins over the default P404 view.
    const p = params.get("room");
    const room = p ? roomById(p) : undefined;
    if (room) {
      setSelectedId(room.id);
      const w = 560;
      const h = w * (FLOOR_H / FLOOR_W);
      setView(clampView({
        x: room.rect.x + room.rect.w / 2 - w / 2,
        y: room.rect.y + room.rect.h / 2 - h / 2,
        w,
        h,
      }));
    }
  }, []);

  // Mirror the filter state into the URL. Chips are discrete so they push a
  // history entry (Back returns to the previous filter); typing is continuous,
  // so a keystroke only replaces the current entry after a short idle and never
  // pays for a history entry per character (v97 gate: typing sync update must
  // stay under 20 ms average). The very first write is always a replaceState.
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

  // Back/Forward: rebuild the filter state from the URL the browser restored.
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
  // v102: when fullscreen ends (Exit button, Esc, browser UI) the focused
  // control can be removed with the fullscreen shell, dropping focus to
  // <body>. Put it back on the map frame instead.
  useEffect(() => {
    const onFsChange = () => {
      const fs = Boolean(document.fullscreenElement);
      setIsFullscreen(fs);
      if (!fs) {
        requestAnimationFrame(() => {
          const active = document.activeElement;
          if (!active || active === document.body) svgRef.current?.focus({ preventScroll: true });
        });
      }
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  // "/" or Ctrl/Cmd+K jumps to the search box (unless typing in a field).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // v102: keep keyboard focus inside the fullscreen map section. Without a
      // trap, Tab past the last control lands on <body> (the rest of the page
      // is hidden behind the fullscreen element), so keyboard users lose their
      // place. Cycle between the first and last visible focusable control.
      // Runs before the typing guard; browser/OS chords are never intercepted.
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
      const target = e.target as HTMLElement | null;
      const typing = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable);
      if (typing) return;
      if (e.key === "/" || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k")) {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Batch20: on narrow screens collapse the sticky header to one title row +
  // search (short placeholder, single-row hint hidden, chips scroll in one
  // row) so the map is not pushed half a screen down. Filtering behaviour,
  // counts, disabled states and 44px targets are unchanged; sm+ is untouched.
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    const onChange = () => setIsCompact(mq.matches);
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // v125: the map copy and the catalog tables follow the active locale. The
  // backdrop is built once per locale and then reused, so the v97 property
  // (no reconciliation of ~470 decorative nodes per render) still holds.
  const mapBackdrop = useMemo(() => mapBackdropFor(mapCopyFor(locale)), [locale]);

  const selected = roomById(selectedId) ?? CLINIC_ROOMS[0];
  // Base matches before the open-only filter: the empty state needs it to
  // tell "no room matches the text/zone/category" from "matches exist but
  // are all closed", and the open chip count must predict what tapping it
  // shows under the current query/zone/category (not the global open count).
  // v104 perf: one scored query pass serves the list AND both chip-count groups.
  // searchRooms(query, "all", "all") ranks every room by the same score the
  // scoped call would produce (zone/category only filter afterwards), so the
  // three previous searchRooms() calls per keystroke collapse into one.
  const queryMatches = useMemo(() => searchRooms(query, "all", "all"), [query]);
  const baseMatches = useMemo(
    () => queryMatches.filter((r) => (zone === "all" || r.zone === zone) && (category === "all" || r.category === category)),
    [queryMatches, zone, category],
  );
  const matches = useMemo(() => baseMatches.filter((r) => !openOnly || r.open), [baseMatches, openOnly]);
  const openFilteredCount = useMemo(() => baseMatches.filter((r) => r.open).length, [baseMatches]);
  const sortedMatches = useMemo(() => sortRooms(matches, listSort), [matches, listSort]);
  const matchIds = useMemo(() => new Set(matches.map((r) => r.id)), [matches]);
  const filtering = query.trim() !== "" || zone !== "all" || category !== "all" || openOnly;
  // Live counts on each chip: respect the other filter + the query, so a
  // count always predicts what tapping that chip will show.
  const zoneCounts = useMemo(() => {
    const base = queryMatches.filter((r) => (category === "all" || r.category === category) && (!openOnly || r.open));
    return {
      all: base.length,
      west: base.filter((r) => r.zone === "west").length,
      main: base.filter((r) => r.zone === "main").length,
      east: base.filter((r) => r.zone === "east").length,
    } as const;
  }, [queryMatches, category, openOnly]);
  const categoryCounts = useMemo(() => {
    const base = queryMatches.filter((r) => (zone === "all" || r.zone === zone) && (!openOnly || r.open));
    return {
      all: base.length,
      kham: base.filter((r) => r.category === "kham").length,
      canlam: base.filter((r) => r.category === "canlam").length,
      capcuu: base.filter((r) => r.category === "capcuu").length,
      dichvu: base.filter((r) => r.category === "dichvu").length,
      hanhchinh: base.filter((r) => r.category === "hanhchinh").length,
      daotao: base.filter((r) => r.category === "daotao").length,
    } as const;
  }, [queryMatches, zone, openOnly]);
  const clearFilters = () => {
    setQuery(""); setZone("all"); setCategory("all"); setOpenOnly(false);
    // v102: the control that triggered the clear (empty-state "View all",
    // list-header "View all", header clear-filters X) unmounts on the next
    // render, which dropped keyboard focus to <body>. Keep users anchored on
    // the search field; the result-count live region announces the reset.
    searchRef.current?.focus();
  };
  const activeFilterSummary = [
    query.trim() ? t("clinic.filterQuery", { q: query.trim() }) : null,
    zone !== "all" ? `${t("clinic.zoneLabel")} ${zoneLabelFor(zone, locale)}` : null,
    category !== "all" ? `${t("clinic.categoryLabel")} ${categoryLabelFor(category, locale)}` : null,
    openOnly ? t("clinic.onlyOpen") : null,
  ].filter(Boolean).join(" · ");
  // ("/" and Ctrl/Cmd+K focus-search handled by the effect above.)
  const route = useMemo(() => (showRoute ? buildRoute(selected.id) : null), [selected.id, showRoute]);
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

  // Keep the selected row visible in the list when selection comes from the
  // map, keyboard, a deep link or a filter change (not only from list clicks).
  // Signature guard: React StrictMode re-runs mount effects, so a boolean
  // "first run" ref flipped on run 1 made run 2 call scrollIntoView on load
  // and scroll the whole page ~2665px down to P404. Remember the last
  // selection/matches signature so the duplicated first run is a no-op.
  const prevListSigRef = useRef<string | null>(null);
  const firstListEffect = useRef(true);
  useEffect(() => {
    const sig = `${selectedId}|${sortedMatches.map((r) => r.id).join(",")}`;
    if (prevListSigRef.current === sig) return;
    prevListSigRef.current = sig;
    if (firstListEffect.current) { firstListEffect.current = false; return; }
    selectedRowRef.current?.scrollIntoView({ block: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [selectedId, sortedMatches]);
  // Controls inside the detail panel (journey / nearest / related / reception
  // note) are re-rendered for the newly selected room, so the button that was
  // clicked disappears and focus would fall back to <body>. Move focus to the
  // room heading when selection comes from one of those controls.
  useEffect(() => {
    if (!pendingDetailFocus.current) return;
    pendingDetailFocus.current = false;
    detailTitleRef.current?.focus();
  }, [selectedId]);
  const openCount = CLINIC_ROOMS.filter((r) => r.open).length;

  // Mouse-wheel zoom (non-passive so the page does not scroll while zooming the map).
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) return; // keep the browser pinch-zoom shortcut working
      e.preventDefault();
      const pt = svgPoint(svg, e.clientX, e.clientY);
      setView((v) => zoomAt(v, pt.x, pt.y, e.deltaY < 0 ? 0.82 : 1.22));
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
  }, []);

  function svgPoint(svg: SVGSVGElement, cx: number, cy: number) {
    const r = svg.getBoundingClientRect();
    const vb = svg.viewBox.baseVal;
    // preserveAspectRatio defaults to "meet": the viewBox is centred with
    // letterbox bars, so map client px through the rendered (scaled,
    // centred) rect, not the element rect. The old proportional mapping
    // mis-anchored wheel/pinch zoom everywhere off-centre.
    const scale = Math.min(r.width / Math.max(vb.width, 1), r.height / Math.max(vb.height, 1));
    const ox = (r.width - vb.width * scale) / 2;
    const oy = (r.height - vb.height * scale) / 2;
    return {
      x: vb.x + (cx - r.left - ox) / Math.max(scale, 1e-6),
      y: vb.y + (cy - r.top - oy) / Math.max(scale, 1e-6),
    };
  }

  function vbScale(svg: SVGSVGElement): number {
    const r = svg.getBoundingClientRect();
    const vb = svg.viewBox.baseVal;
    const s = Math.min(r.width / Math.max(vb.width, 1), r.height / Math.max(vb.height, 1));
    return 1 / Math.max(s, 1e-6);
  }

  function zoomAt(v: ViewBox, px: number, py: number, factor: number): ViewBox {
    const w = Math.min(MAX_VIEW_W, Math.max(MIN_VIEW_W, v.w * factor));
    const h = w * (FLOOR_H / FLOOR_W);
    const rx = (px - v.x) / v.w;
    const ry = (py - v.y) / v.h;
    return clampView({ x: px - rx * w, y: py - ry * h, w, h });
  }

  function centerOn(x: number, y: number, w = 560) {
    const h = w * (FLOOR_H / FLOOR_W);
    setView(clampView({ x: x - w / 2, y: y - h / 2, w, h }));
  }

  function selectRoom(id: string, fly = true, moveFocus = false) {
    setSelectedId(id);
    setShowRoute(true);
    setLinkCopied(false);
    if (moveFocus) pendingDetailFocus.current = true;
    const room = roomById(id);
    if (room) {
      // Keep ?room= in sync so the current selection is shareable/bookmarkable.
      const url = new URL(window.location.href);
      url.searchParams.set("room", room.id);
      window.history.replaceState(null, "", url.toString());
    }
    if (room && fly) centerOn(room.rect.x + room.rect.w / 2, room.rect.y + room.rect.h / 2);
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
    const done = () => setLinkCopied(true);
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(done, () => fallbackCopy(text, done));
    } else {
      fallbackCopy(text, done);
    }
  }


  function toggleFullscreen() {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      mapSectionRef.current?.requestFullscreen?.()
        .then(() => svgRef.current?.focus({ preventScroll: true }))
        .catch(() => {});
    }
  }

  function zoomCentered(factor: number) {
    setView((v) => zoomAt(v, v.x + v.w / 2, v.y + v.h / 2, factor));
  }

  function panBy(dx: number, dy: number) {
    setView((v) => clampView({ ...v, x: v.x + dx, y: v.y + dy }));
  }

  // Keyboard pan/zoom for the map (zoom buttons + room list remain the alternative path).
  const handleSvgKeyDown = (e: React.KeyboardEvent<SVGSVGElement>) => {
    // f/Home/Enter bubble up from a focused room cell; only act when the svg
    // itself has focus so Tabbing through rooms never triggers them.
    // Guard map shortcuts that bubble up from a focused room cell. Arrows and
    // zoom keys are included so panning/zooming does not fire while a room
    // <g role=button> is focused. "0" is guarded too, so resetting the view is
    // only a map-focus shortcut (consistent with Home below).
    if ((e.key === "f" || e.key === "F" || e.key === "Home" || e.key === "Enter" ||
      e.key === "0" ||
      e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "ArrowUp" || e.key === "ArrowDown" ||
      e.key === "+" || e.key === "=" || e.key === "-" || e.key === "_") && (e.target as Element).tagName !== "svg") return;
    const stepX = view.w * 0.15;
    const stepY = view.h * 0.15;
    switch (e.key) {
      case "ArrowLeft": e.preventDefault(); panBy(-stepX, 0); break;
      case "ArrowRight": e.preventDefault(); panBy(stepX, 0); break;
      case "ArrowUp": e.preventDefault(); panBy(0, -stepY); break;
      case "ArrowDown": e.preventDefault(); panBy(0, stepY); break;
      case "+": case "=": e.preventDefault(); zoomCentered(0.75); break;
      case "-": case "_": e.preventDefault(); zoomCentered(1.33); break;
      case "0": case "Home": e.preventDefault(); setView(FULL_VIEW); break;
      case "f": case "F": e.preventDefault(); toggleFullscreen(); break;
      // v87: aria-label + clinic.hint2d promise "Enter selects a room when the
      // map is focused". Same convention as Enter in the search field: pick the
      // first matching room (no-op when nothing matches).
      case "Enter": if (sortedMatches[0]) { e.preventDefault(); selectRoom(sortedMatches[0].id); } break;
      default: break;
    }
  };

  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartRef = useRef<{ dist: number; view: ViewBox; cx: number; cy: number } | null>(null);
  // Last touch tap (client px + time) for double-tap zoom; null after a zoom/pinch.
  const lastTapRef = useRef<{ t: number; x: number; y: number } | null>(null);
  const lastTouchZoomRef = useRef(0);

  // Mouse double-click zoom into the clicked point (0.6 = one step in,
  // same anchoring as wheel zoomAt). Room clicks already fired on the two
  // preceding clicks (selectRoom without fly), so selection is preserved;
  // a drag never produces dblclick in browsers, and dragRef.moved still
  // guards room onClick. Touch double-tap is handled in onPointerUp.
  const onDoubleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!svgRef.current) return;
    // Some browsers synthesize a compat dblclick right after a touch
    // double-tap that already zoomed in onPointerUp; don't zoom twice.
    if (lastTouchZoomRef.current > 0 && performance.now() - lastTouchZoomRef.current < 600) return;
    const pt = svgPoint(svgRef.current, e.clientX, e.clientY);
    setView((v) => zoomAt(v, pt.x, pt.y, 0.6));
  };

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 1) {
      dragRef.current = { sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y, moved: false };
      pinchStartRef.current = null;
    } else if (pointersRef.current.size === 2 && svgRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const mid = svgPoint(svgRef.current, (pts[0].x + pts[1].x) / 2, (pts[0].y + pts[1].y) / 2);
      pinchStartRef.current = { dist: d, view: { ...view }, cx: mid.x, cy: mid.y };
      lastTapRef.current = null; // a pinch must not count as a double-tap
      // Sentinel: blocks the room onClick (guarded by dragRef.moved) when
      // fingers lift after a pinch, instead of selecting the room beneath.
      dragRef.current = { sx: pts[0].x, sy: pts[0].y, vx: view.x, vy: view.y, moved: true };
    }
  };
  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!pointersRef.current.has(e.pointerId) || !svgRef.current) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Two-finger pinch
    if (pointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const curDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (curDist > 10 && pinchStartRef.current.dist > 10) {
        const factor = pinchStartRef.current.dist / curDist;
        const initial = pinchStartRef.current.view;
        const targetW = Math.min(MAX_VIEW_W, Math.max(MIN_VIEW_W, initial.w * factor));
        const targetH = targetW * (FLOOR_H / FLOOR_W);
        const rx = (pinchStartRef.current.cx - initial.x) / initial.w;
        const ry = (pinchStartRef.current.cy - initial.y) / initial.h;
        setView(clampView({
          x: pinchStartRef.current.cx - rx * targetW,
          y: pinchStartRef.current.cy - ry * targetH,
          w: targetW,
          h: targetH,
        }));
      }
      return;
    }

    // Single-finger pan
    const d = dragRef.current;
    if (!d) return;
    const dx = e.clientX - d.sx;
    const dy = e.clientY - d.sy;
    if (Math.hypot(dx, dy) > 4) d.moved = true;
    if (!d.moved) return;
    // Match svgPoint: px->unit scale is the "meet" rendering scale, so the
    // map follows the finger 1:1 even with letterbox bars present.
    const mpp = vbScale(svgRef.current);
    const scaleX = mpp;
    const scaleY = mpp;
    setView((v) => clampView({ ...v, x: d.vx - dx * scaleX, y: d.vy - dy * scaleY }));
  };
  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) pinchStartRef.current = null;
    if (pointersRef.current.size === 1 && dragRef.current?.moved) {
      // Re-anchor the sentinel to the remaining finger so a continuing
      // drag pans from here (no jump) yet its release still suppresses click.
      const rest = Array.from(pointersRef.current.values())[0];
      dragRef.current = { sx: rest.x, sy: rest.y, vx: view.x, vy: view.y, moved: true };
    }
    const d = dragRef.current;
    // Touch double-tap zoom: only a clean single tap (not a pan/pinch,
    // which set moved / leave a finger down) within 300ms & 40px of the
    // previous tap zooms, once, at the tap point. The following click
    // still selects the room (fly=false) and does not undo the view.
    if (e.pointerType === "touch" && pointersRef.current.size === 0) {
      if (d?.moved) {
        lastTapRef.current = null;
      } else if (svgRef.current) {
        const prev = lastTapRef.current;
        const now = performance.now();
        if (prev && now - prev.t < 300 && Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < 40) {
          lastTapRef.current = null;
          lastTouchZoomRef.current = now;
          const pt = svgPoint(svgRef.current, e.clientX, e.clientY);
          setView((v) => zoomAt(v, pt.x, pt.y, 0.6));
        } else {
          lastTapRef.current = { t: now, x: e.clientX, y: e.clientY };
        }
      }
    }
    if (d) {
      if (d.moved) window.setTimeout(() => { dragRef.current = null; }, 80);
      else dragRef.current = null;
    }
  };
  const onPointerCancel = (e: React.PointerEvent<SVGSVGElement>) => {
    pointersRef.current.delete(e.pointerId);
    pinchStartRef.current = null;
    dragRef.current = null;
  };

  // Keyboard navigation for SVG rooms
  const handleRoomKeyDown = (e: React.KeyboardEvent, roomId: string) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      selectRoom(roomId);
    }
  };

  // Roving arrow-key navigation inside the room list (Enter/Space already
  // activate the native buttons). Keeps focus on the list and avoids tabbing
  // through up to 48 rows one by one.
  const handleListKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, roomId: string) => {
    const idx = sortedMatches.findIndex((r) => r.id === roomId);
    if (idx < 0) return;
    let nextIdx = idx;
    if (e.key === "ArrowDown") nextIdx = Math.min(sortedMatches.length - 1, idx + 1);
    else if (e.key === "ArrowUp") nextIdx = Math.max(0, idx - 1);
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = sortedMatches.length - 1;
    else return;
    e.preventDefault();
    const nextRoom = sortedMatches[nextIdx];
    if (nextRoom && nextRoom.id !== roomId) listItemRefs.current.get(nextRoom.id)?.focus();
  };

  const mapViewBox = `${view.x} ${view.y} ${view.w} ${view.h}`;
  const routeScale = Math.max(0.28, view.w / FULL_VIEW.w);
  const routePins = route ? [route.points[0], selected.door] : [ENTRANCE_POINT];
  const polyline = route ? route.points.map((p) => `${p.x},${p.y}`).join(" ") : "";
  // aria-only limit signalling for the zoom buttons: never the `disabled`
  // attribute, so repeated clicks at a limit stay harmless no-ops (clamped
  // by zoomAt) and the proven zoom chain is unaffected.
  const atZoomInLimit = view.w <= MIN_VIEW_W + 1;
  const atZoomOutLimit = view.w >= MAX_VIEW_W - 1;

  return (
    <>
      <SkipLink />
      <main id="main" lang={locale} className="min-h-screen overflow-x-clip bg-[#eef3f8] text-ink">
      <a href="#clinic-room-list" className="skip-link inline-flex min-h-[44px] items-center rounded-full bg-primary px-4 py-2 text-sm font-bold text-white shadow focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2">{t("clinic.skipRoomList")}</a>
      <style>{`
        @keyframes dashmove { to { stroke-dashoffset: 0; } }
        .route-line { animation: dashmove 1.1s linear infinite; }
        @media (prefers-reduced-motion: reduce) {
          .route-line { animation: none !important; } .skip-link { transition: none !important; }
        }
        .skip-link { position: absolute; left: 1rem; top: -4rem; z-index: 50; transition: top .15s ease-in-out; }
        .skip-link:focus-visible { top: 1rem; }
        /* v102: on short viewports (landscape phones, 200% zoom) the sticky
           header is taller than half the screen and covers the 2D map while
           scrolling (80-100% of the map hidden), so keep it in flow. Same rule
           the 3D page uses since v99. */
        @media (max-height: 560px) {
          main > header { position: relative !important; top: auto !important; }
        }
        /* Preserve label metrics when fitting the whole floor on narrow screens. */
        .svg-room { text-rendering: geometricPrecision; }
        .svg-room:focus-visible {
          outline: 3px solid #059669;
          outline-offset: 2px;
        }
        @media (max-width: 639px) {
          html { scroll-padding-top: 220px; }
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
      {/* v124: below sm the header must not be sticky. At text 200% (WCAG 1.4.4)
          it grows to 395.3px (en) / 410.4px (hi) on a 568px viewport = 69.6% /
          72.2% of the screen and covers the whole 240px map after scrolling
          (map visible 0/240). The 3D page already uses `relative ... sm:sticky`
          since v99/v107 for the same reason; this brings the 2D page in line.
          The scroll-padding effect below reads the computed position, so it
          keeps working for both states. */}
      <header ref={headerRef} className="relative z-40 border-b border-border bg-white/95 shadow-[0_1px_0_0_rgba(15,23,42,0.04)] backdrop-blur sm:sticky sm:top-0">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-x-3 gap-y-0.5 px-3 pt-1 pb-0.5 sm:gap-y-1.5 sm:px-4 sm:py-3">
          <Link href="/" className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-canvas active:bg-surface-muted focus:outline-none focus-visible:ring-2 focus:ring-emerald-500">
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" /> {t("clinic.home")}
          </Link>
          <div className="flex min-w-0 items-center gap-2.5">
            {/* v113: v108 fixed this only on the 3D page. Below sm the 40px decorative
                badge forced the H1 onto its own line (title block 40px + row gap); the
                badge is aria-hidden decoration, so hiding it here costs no information.
                Measured at 320x568: header 284.1 -> 236.1 (en) / 299.3 -> 251.3 (hi). */}
            <div className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-lg shadow-emerald-200 sm:flex">
              <MapPin className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-base font-extrabold leading-tight tracking-tight sm:text-lg">{t("clinic.pageTitle2d")}</h1>
              <p className="hidden text-xs font-medium text-ink-muted sm:block">
                {t("clinic.headerMeta2d", { rooms: CLINIC_ROOMS.length, open: openCount })}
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
              className={`w-full rounded-full border border-border-strong bg-surface py-2 pl-9 ${isCompact ? "pr-12" : "pr-[104px]"} min-h-[44px] text-base sm:text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 placeholder:text-ink-subtle`}
            />
            {query && (
              <button
                type="button" onClick={() => { setQuery(""); searchRef.current?.focus(); }}
                className="absolute right-12 top-1/2 flex h-[44px] w-[44px] -translate-y-1/2 items-center justify-center rounded-full text-ink-muted hover:text-slate-800 focus:outline-none focus-visible:ring-2 focus:ring-emerald-500"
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
                type="button" onClick={clearFilters}
                className={`absolute right-1 top-1/2 ${isCompact ? "hidden" : "flex"} h-[44px] w-[44px] items-center justify-center rounded-full text-ink-muted hover:bg-surface-muted hover:text-slate-800 focus:outline-none focus-visible:ring-2 focus:ring-emerald-500`}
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
              <span aria-hidden="true" className="inline-flex items-center gap-1">{zone === v && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}{label}<span className={`rounded-full px-1.5 py-px text-[11px] font-extrabold tabular-nums ${zone === v ? "bg-white text-emerald-900" : "bg-surface-muted text-slate-700"}`}>{zoneCounts[v]}</span></span><span className="sr-only">{t("clinic.filterOptionSr", { label: srLabel, n: zoneCounts[v] })}</span>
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
              <span aria-hidden="true" className="inline-flex items-center gap-1">{category === v && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}{label}<span className={`rounded-full px-1.5 py-px text-[11px] font-extrabold tabular-nums ${category === v ? "bg-white text-emerald-900" : "bg-surface-muted text-slate-700"}`}>{categoryCounts[v]}</span></span><span className="sr-only">{t("clinic.filterOptionSr", { label: srLabel, n: categoryCounts[v] })}</span>
            </button>
          ))}
          </div>
          <div role="group" aria-label={t("clinic.filterOpen")} className="flex shrink-0 flex-nowrap items-center gap-1.5 sm:flex-wrap">
            <button
              type="button" onClick={() => setOpenOnly((v) => !v)}
              disabled={openFilteredCount === 0 && !openOnly}
              aria-pressed={openOnly}
              aria-label={`${t("clinic.onlyOpen")} (${openFilteredCount})`}
              title={t("clinic.onlyOpen")}
              className={`inline-flex min-h-[44px] items-center rounded-full px-3 py-1 text-[11px] font-bold transition motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-1 sm:px-3.5 sm:text-xs disabled:cursor-not-allowed disabled:opacity-40 ${openOnly ? "bg-primary text-white shadow-sm ring-1 ring-emerald-700" : "border border-border-strong bg-surface text-slate-700 hover:bg-canvas active:bg-surface-muted"}`}
            >
              <span aria-hidden="true" className="inline-flex items-center gap-1">{openOnly && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}{t("clinic.openNow")}<span className={`rounded-full px-1.5 py-px text-[11px] font-extrabold tabular-nums ${openOnly ? "bg-white text-emerald-900" : "bg-surface-muted text-slate-700"}`}>{openFilteredCount}</span></span><span className="sr-only">{t("clinic.openOnlySr", { n: openFilteredCount })}</span>
            </button>
          </div>
          </div>
          <span className="block min-w-0 shrink-0 basis-full text-[11px] font-semibold leading-snug text-ink-muted sm:hidden">{t("clinic.hintTouchShort")}</span>
          <span className="hidden min-w-0 flex-1 basis-full text-xs font-semibold leading-snug text-ink-muted md:block lg:basis-auto">{t("clinic.hint2d")}</span>
          <div className="flex min-w-0 basis-full items-center gap-2 sm:contents">
          <span className="ml-auto min-w-0 flex-1 rounded-full bg-emerald-50 px-2 py-1 text-[11px] font-bold leading-snug text-emerald-900 ring-1 ring-emerald-200 sm:max-w-none sm:flex-none sm:truncate sm:px-2.5 sm:text-xs" id="clinic-room-result-count" role="status" aria-live="polite" title={filtering ? activeFilterSummary : undefined}>{t("clinic.resultsCount", { n: matches.length })}{filtering ? <span className="sr-only sm:not-sr-only"> · {activeFilterSummary}</span> : ""}</span>
          {/* zoom controls */}
          <div role="group" aria-label={t("clinic.zoomControls")} className="flex shrink-0 items-center gap-1.5">
            <button
              type="button" onClick={() => zoomCentered(0.75)}
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-border-strong bg-surface shadow hover:bg-canvas active:bg-surface-muted focus:outline-none focus-visible:ring-2 focus:ring-emerald-500"
              aria-label={t("clinic.zoomIn")} aria-keyshortcuts="+" aria-disabled={atZoomInLimit || undefined} title={atZoomInLimit ? t("clinic.zoomAtMax") : t("clinic.zoomInTitle")}
            >
              <Plus className="h-5 w-5" aria-hidden="true" />
            </button>
            <button
              type="button" onClick={() => zoomCentered(1.33)}
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-border-strong bg-surface shadow hover:bg-canvas active:bg-surface-muted focus:outline-none focus-visible:ring-2 focus:ring-emerald-500"
              aria-label={t("clinic.zoomOut")} aria-keyshortcuts="-" aria-disabled={atZoomOutLimit || undefined} title={atZoomOutLimit ? t("clinic.zoomAtMin") : t("clinic.zoomOutTitle")}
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
              type="button" onClick={() => setView(FULL_VIEW)}
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-border-strong bg-surface shadow hover:bg-canvas active:bg-surface-muted focus:outline-none focus-visible:ring-2 focus:ring-emerald-500"
              aria-label={t("clinic.homeView")} aria-keyshortcuts="0" title={t("clinic.homeViewTitle")}
            >
              <Maximize2 className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-[1500px] grid-cols-1 gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        {/* Map */}
        <section ref={mapSectionRef} aria-label={t("clinic.map2dLabel")} className="relative min-w-0 overflow-hidden rounded-2xl border border-border-strong bg-[#dfe9f2] shadow-sm lg:self-start">
          <p id="clinic2d-kb-help" className="sr-only">{t("clinic.kbHelp2d")}</p>
          {isFullscreen && (
            <button
              type="button" onClick={toggleFullscreen}
              className="absolute right-3 top-3 z-20 flex h-11 w-11 items-center justify-center rounded-lg border border-border-strong bg-surface shadow hover:bg-canvas active:bg-surface-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              aria-label={t("clinic.fullscreenExit")}
              title={t("clinic.fullscreenExitTitle")}
            >
              <Shrink className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
          {/* Map box: legend + A/B pill live in a caption bar directly under
              the SVG inside this relative wrapper. When they were absolutely
              positioned over the map corners they covered 13 SVG labels
              (room/parking/exit notes) at 1280 (impeccable audit
              text-occlusion); the bar keeps them anchored to the map without
              hiding any map text. */}
          <div className={`relative ${isFullscreen ? "flex h-full flex-col" : ""}`}>
          <div className={`relative ${isFullscreen ? "min-h-0 flex-1 overflow-hidden" : ""}`}>
          <svg
            ref={svgRef}
            viewBox={mapViewBox}
            className={`block aspect-[1216/812] max-h-[62vh] min-h-[240px] w-full cursor-grab touch-none select-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 active:cursor-grabbing lg:aspect-auto lg:h-[calc(100vh-240px)] lg:max-h-none lg:min-h-0 ${isFullscreen ? "!h-full !max-h-none !min-h-0 !aspect-auto" : ""}`}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerCancel}
            onDoubleClick={onDoubleClick}
            tabIndex={0}
            onKeyDown={handleSvgKeyDown}
            aria-describedby="clinic2d-kb-help"
            role="group"
            aria-label={t("clinic.map2dDesc", { n: CLINIC_ROOMS.length })}
          >
            {mapBackdrop}

{/* rooms */}
            {CLINIC_ROOMS.map((room) => {
              const st = CAT_STYLE[room.category];
              // v125: name and short label lines follow the locale (the EN lines
              // were authored against the measured per-cell width budget).
              const rName = roomNameFor(room, locale);
              const rLinesRaw = roomLabelLinesFor(room, locale);
              const isSel = room.id === selected.id;
              const dim = filtering && !matchIds.has(room.id) && !isSel;
              // Keep the full name in the accessible label and title; fit two lines on the map.
              const rNameLines = rLinesRaw.length > 2
                ? [rLinesRaw[0], `${rLinesRaw[1].trimEnd()}…`]
                : rLinesRaw;
              const maxLen = Math.max(...rNameLines.map((l) => l.length));
              const lineCount = rNameLines.length;
              // Leave room for the code above and the status and optional wait badge below.
              const hasLongWaitBadge = room.open && room.queueNow > 0 && room.waitMins >= 20;
              const bottomReserve = hasLongWaitBadge ? 39 : 15;
              const availH = Math.max(18, room.rect.h - 20 - bottomReserve);
              const LINE_STEP = 1.42;
              const fsByHeight = lineCount > 0
                ? availH / ((lineCount - 1) * LINE_STEP + 1.18)
                : 15;
              const fs = Math.max(11, Math.min(15, (room.rect.w - 14) / Math.max(1, maxLen * 0.68), fsByHeight));
              const lineStep = fs * LINE_STEP;
              const cy = room.rect.y + 20 + availH / 2;
              const labelInnerW = room.rect.w - 12;
              const statusLabel = room.open ? t("clinic.openNow") : t("clinic.closed");
              return (
                <g
                  key={room.id}
                  className="svg-room cursor-pointer"
                  tabIndex={dim ? -1 : 0}
                  role="button"
                  aria-label={room.queueNow > 0
                    ? (room.waitMins >= 20
                      ? t("clinic.roomAriaBusy", { code: room.code, name: rName, status: statusLabel, n: room.queueNow, mins: room.waitMins })
                      : t("clinic.roomAriaWait", { code: room.code, name: rName, status: statusLabel, n: room.queueNow, mins: room.waitMins }))
                    : t("clinic.roomAriaNoQueue", { code: room.code, name: rName, status: statusLabel })}
                  aria-pressed={isSel}
                  aria-hidden={dim}
                  opacity={dim ? 0.22 : 1}
                  style={{ pointerEvents: dim ? "none" : "auto" }}
                  onClick={() => { if (!dragRef.current?.moved) selectRoom(room.id, false); }}
                  onKeyDown={(e) => handleRoomKeyDown(e, room.id)}
                  onFocus={() => setFocusedId(room.id)}
                  onBlur={() => setFocusedId((cur) => (cur === room.id ? null : cur))}
                >
                  <title>{`${room.code}: ${rName} (${roomNameAltFor(room, locale)}) — ${doctorLabelFor(room.doctor, locale)}`}</title>
                  {focusedId === room.id && (
                    <rect x={room.rect.x - 9} y={room.rect.y - 9} width={room.rect.w + 18} height={room.rect.h + 18} rx={12}
                      fill="none" stroke="#0f172a" strokeWidth={4} opacity={0.95} />
                  )}
                  {isSel && (
                    <rect x={room.rect.x - 6} y={room.rect.y - 6} width={room.rect.w + 12} height={room.rect.h + 12} rx={10}
                      fill="none" stroke="#059669" strokeWidth={3} strokeDasharray="8 5" opacity={0.9} />
                  )}
                  <rect x={room.rect.x} y={room.rect.y} width={room.rect.w} height={room.rect.h} rx={8}
                    fill={st.fill} stroke={isSel ? "#059669" : st.stroke} strokeWidth={isSel ? 3.5 : 2} />
                  <RoomFurniture room={room} />
                  {hasLongWaitBadge && (() => {
                    // Pill width follows the localized label: hi "लंबी प्रतीक्षा"
                    // is ~96 units at 11px and used to spill ~16 units past the
                    // fixed 64-wide pill; at 390px hinted metrics also make
                    // "Long wait" 69 units wide, so min 74 + 8.2/char keeps a
                    // margin. Pill top y+h-37 (height 15.5) + bottomReserve 39
                    // (names shift up 3.5) leaves 1u above the status bbox and
                    // 0.6u below P305's second name line.
                    const badgeLabel = t("clinic.longWait");
                    const badgeW = Math.min(room.rect.w - 8, Math.max(74, Math.ceil(badgeLabel.length * 8.2)));
                    const badgeX = room.rect.x + room.rect.w - 4 - badgeW;
                    const badgeY = room.rect.y + room.rect.h - 37;
                    return (
                      <g pointerEvents="none">
                        <rect x={badgeX} y={badgeY} width={badgeW} height={15.5} rx={7.75} fill="#b45309" stroke="#ffffff" strokeWidth={1} />
                        <text x={badgeX + badgeW / 2} y={badgeY + 11.5} textAnchor="middle" fontSize={11} fontWeight={800} fill="#ffffff" {...(badgeLabel.length > 12 ? { textLength: badgeW - 8, lengthAdjust: "spacingAndGlyphs" as const } : {})}>{badgeLabel}</text>
                      </g>
                    );
                  })()}
                  <text x={room.rect.x + 8} y={room.rect.y + 14} fontSize={11} fontWeight={800} fill="#334155">{room.code}</text>
                  <circle cx={room.rect.x + room.rect.w - 10} cy={room.rect.y + 12} r={5}
                    fill={room.open ? "#22c55e" : "#94a3b8"} stroke="#ffffff" strokeWidth={1.5} />
                  {rNameLines.map((line, i) => {
                    const ly = cy + (i - (rNameLines.length - 1) / 2) * lineStep + fs * 0.34;
                    // Conservative width check (0.72em avg + halo); when it
                    // exceeds the inner box pin the width with textLength so
                    // a long label can never bleed into the neighbouring cell.
                    const pinch = line.length * fs * 0.72 > labelInnerW;
                    return (
                      <text key={i} x={room.rect.x + room.rect.w / 2} y={ly} textAnchor="middle"
                        fontSize={fs} fontWeight={800} fill="#0f172a" stroke="#ffffff" strokeWidth={3.5} paintOrder="stroke" strokeLinejoin="round"
                        {...(pinch ? { textLength: labelInnerW, lengthAdjust: "spacingAndGlyphs" as const } : {})}>{line}</text>
                    );
                  })}
                  {(() => {
                    // Batch20 mobile: at full-overview zoom the 25-26 char
                    // status forced stFs down to ~6.7 SVG units in 114px
                    // rooms (measured overflow 2.2px right / 2.5px left on
                    // mobile). The full wording needs ~4.1-6.7 SVG units in a
                    // 114-180 wide room, which rendered at 5.1px on screen when
                    // zoomed in (smaller than the 7.7px overview badge) - 29 of
                    // 48 status lines dropped under 6px at 2x zoom. Use the
                    // short badge whenever the full wording would render below
                    // 8.5 SVG units, independent of zoom, so zooming in always
                    // grows the status text instead of shrinking it.
                    // aria-label above keeps the full counts/times.
                    const isOverview = view.w >= 900;
                    const compactText = room.open
                      ? (room.queueNow > 0 ? `~${room.queueNow} ${t("clinic.2dWaitShort")}` : t("clinic.2dBadgeOpenShort"))
                      : t("clinic.2dBadgeClosedShort");
                    const fullText = room.open
                      ? (room.queueNow > 0 ? `${t("clinic.openNow")} · ${t("clinic.2dWaitingInline", { n: room.queueNow })}` : t("clinic.openNow"))
                      : t("clinic.closed");
                    const fullFs = Math.min(11, (room.rect.w - 8) / (fullText.length * 0.70 + 0.5));
                    const compact = (isOverview && room.rect.w < 140) || fullFs < 8.5;
                    const statusText = compact ? compactText : fullText;
                    // Floor was 7.5: a 26-char status in a 114px room needs
                    // ~6.4px, so the floor alone overflowed by ~17px. Drop
                    // the floor (cap at 11 only) and pin textLength to the
                    // inner width so rendered text never spills past border.
                    const stFs = Math.min(11, (room.rect.w - 8) / (statusText.length * 0.70 + 0.5)); // 0.70 glyph avg + halo reserve: 0.66 overflowed west (180px) 1.2-1.4u measured w/ stroke bbox
                    const estW = stFs * (statusText.length * 0.70 + 0.5) + stFs * 0.25;
                    // Batch21: estW is identically w-2 whenever stFs is
                    // uncapped, and it ignores the halo stroke
                    // (strokeWidth = stFs*0.25, ~1.3px per side here) plus
                    // first/last glyph bearings that the mobile Edge bbox
                    // showed (~2.4px left / ~2px right past the border on
                    // the w=180 west rooms despite textLength=w-4). Reserve
                    // w-10 (5px per side) only when estW+halo is near the
                    // w-4 limit; short/capped strings are untouched.
                    const stTargetW = room.rect.w - 10;
                    return (
                      <text x={room.rect.x + room.rect.w / 2} y={room.rect.y + room.rect.h - 6} textAnchor="middle" fontSize={stFs} fontWeight={700} fill="#1e293b" stroke="#ffffff" strokeWidth={stFs * 0.25} paintOrder="stroke" strokeLinejoin="round" {...(estW + stFs * 0.25 > room.rect.w - 4 ? { textLength: stTargetW, lengthAdjust: "spacingAndGlyphs" as const } : {})}>
                        {statusText}
                      </text>
                    );
                  })()}
                  {/* Invisible hit padding: at 320px overview a 93-unit room
                      renders ~22px tall, under the 24px WCAG 2.5.8 floor.
                      6 units top/bottom raise the interactive bbox to ~25px
                      without moving visible geometry or overlapping rows. */}
                  <rect x={room.rect.x - 2} y={room.rect.y - 6} width={room.rect.w + 4} height={room.rect.h + 12} rx={10} fill="transparent" pointerEvents="all" aria-hidden="true" />
                </g>
              );
            })}

          </svg>
          {/* Keep the animated dashes off the large floor-plan paint layer.
              The shared viewBox keeps the route and its pins aligned during pan and zoom. */}
          <svg
            aria-hidden="true"
            focusable="false"
            viewBox={mapViewBox}
            className="pointer-events-none absolute inset-0 h-full w-full"
            style={{ isolation: "isolate", transform: "translateZ(0)" }}
          >
            {polyline && (
              <g fill="none" strokeLinejoin="round" strokeLinecap="round">
                <polyline points={polyline} stroke="#ffffff" strokeWidth={10 * routeScale} opacity={0.75} />
                <polyline className="route-line" points={polyline} stroke="#059669" strokeWidth={5 * routeScale}
                  strokeDasharray={`${12 * routeScale} ${7 * routeScale}`} strokeDashoffset={38 * routeScale} />
              </g>
            )}
            {routePins.map((pin, i) => (
              <g key={i} transform={`translate(${pin.x} ${pin.y}) scale(${routeScale})`}>
                <circle r={11} fill={i === 0 ? "#059669" : "#dc2626"} stroke="#ffffff" strokeWidth={3} />
                <text y={4.56} textAnchor="middle" fontSize={12} fontWeight={900} fill="#ffffff">{i === 0 ? "A" : "B"}</text>
              </g>
            ))}
          </svg>
          </div>

          {/* Map caption bar: A/B route pill + legend sit below the SVG so
              they never cover room, parking or exit labels (13 occlusions at
              1280 before this change). */}
          <div className="flex flex-col gap-2 border-t border-border-strong bg-white/95 px-3 py-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
            <div role="img" title={`A: ${routeOriginFor(routeOriginLabel(selected), locale)} · B: ${selected.code} — ${roomNameFor(selected, locale)}`} aria-label={t("clinic.pointsAria", { a: routeOriginFor(routeOriginLabel(selected), locale), b: `${selected.code} — ${roomNameFor(selected, locale)}` })} className="max-w-full whitespace-normal break-words rounded-full bg-slate-900/85 px-3 py-1.5 text-xs font-bold leading-snug text-white shadow sm:order-2 sm:max-w-[46%]">
              A: {routeOriginFor(routeOriginLabel(selected), locale).charAt(0).toUpperCase() + routeOriginFor(routeOriginLabel(selected), locale).slice(1)} · B: {selected.code} — {roomNameFor(selected, locale)}
            </div>
            <div className="min-w-0 sm:order-1 sm:max-w-[54%]">
              <p className="mb-1 text-[11px] font-extrabold uppercase tracking-wide text-ink-muted">{t("clinic.legendTitle")}</p>
              <div className="flex flex-wrap gap-x-3 gap-y-1">
                {(Object.keys(CAT_STYLE) as ClinicCategory[]).map((c) => (
                  <span key={c} className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                    <span className="inline-block h-3 w-3 rounded-sm border" style={{ background: CAT_STYLE[c].fill, borderColor: CAT_STYLE[c].stroke }} />
                    {categoryShortFor(c, locale)}
                  </span>
                ))}
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <span className="inline-block h-2.5 w-2.5 rounded-full bg-green-500" /> {t("clinic.openNow")}
                  <span className="ml-2 inline-block h-2.5 w-2.5 rounded-full bg-slate-500" /> {t("clinic.closed")}
                </span>
              </div>
            </div>
          </div>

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
                <h2 id="clinic-room-title" ref={detailTitleRef} tabIndex={-1} className="mt-1.5 text-2xl font-extrabold leading-snug focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600">{roomNameFor(selected, locale)}</h2>
                <p className="text-sm text-ink-muted"><span lang={isEnLocale(locale) ? "vi" : "en"}>{roomNameAltFor(selected, locale)}</span> · {categoryLabelFor(selected.category, locale)}</p>
              </div>
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-2.5 text-sm">
              <div className="rounded-xl bg-canvas px-3 py-2.5">
                <dt className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-ink-muted"><Stethoscope className="h-3.5 w-3.5" aria-hidden="true" /> <span className="min-w-0 break-words">{t("clinic.detailDoctor")}</span></dt>
                <dd className="mt-0.5 font-bold text-slate-800">{selected.doctor === "—" ? roomFunctionFor(locale) : doctorLabelFor(selected.doctor, locale)}</dd>
              </div>
              <div className="rounded-xl bg-canvas px-3 py-2.5">
                <dt className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-ink-muted"><Clock3 className="h-3.5 w-3.5" aria-hidden="true" /> <span className="min-w-0 break-words">{t("clinic.detailHours")}</span></dt>
                <dd className="mt-0.5 font-bold text-slate-800">{textFor(selected.hours, locale)}{!selected.open ? <span className="block text-xs font-semibold text-ink-subtle">{t("clinic.detailOffHours")}</span> : null}</dd>
              </div>
              <div className="rounded-xl bg-canvas px-3 py-2.5">
                <dt className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-ink-muted"><Users className="h-3.5 w-3.5" aria-hidden="true" /> <span className="min-w-0 break-words">{t("clinic.waitingSim")}</span></dt>
                <dd className={`mt-0.5 font-bold ${waitTone(selected.waitMins, selected.queueNow) === "busy" ? "text-red-700" : waitTone(selected.waitMins, selected.queueNow) === "warn" ? "text-amber-700" : "text-slate-800"}`}>{selected.queueNow > 0
                        ? t("clinic.waitPanelLine", { n: selected.queueNow, mins: selected.waitMins })
                        : t("clinic.noWaitingPerson")}</dd>
              </div>
              <div className="rounded-xl bg-canvas px-3 py-2.5">
                <dt className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-ink-muted"><MapPin className="h-3.5 w-3.5" aria-hidden="true" /> <span className="min-w-0 break-words">{t("clinic.detailLocation")}</span></dt>
                <dd className="mt-0.5 font-bold text-slate-800">{zoneLabelFor(selected.zone, locale)} · {floorLabelFor(locale)}</dd>
              </div>
            </dl>

            {selected.open && !canRegisterOnline(selected) && (
              <div id="clinic-no-register-note" className="mt-3 flex items-start gap-2 rounded-xl border border-border bg-canvas px-3 py-2.5 text-sm text-slate-700" role="note">
                <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <p>{t("clinic.2dBookingNotice")}</p>
              </div>
            )}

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
                <div className="mt-2 grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2">
                  {roomJourney.prev ? (
                    <button type="button" onClick={() => selectRoom(roomJourney.prev!.id, true, true)} aria-label={t("clinic.journeyPrevAria", { title: roomJourney.journey.title, code: roomJourney.prev.code, name: roomNameFor(roomJourney.prev, locale) })} className="inline-flex min-h-[44px] w-full min-w-0 items-center justify-center gap-1.5 rounded-full border border-violet-300 bg-surface px-3 py-2 text-center text-sm font-extrabold leading-snug text-violet-900 shadow-sm hover:bg-violet-100 active:bg-violet-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-600 focus-visible:ring-offset-2">
                      {t("clinic.journeyPrevLabel")} <span className="min-w-0 truncate">{roomJourney.prev.code} — {roomNameFor(roomJourney.prev, locale)}</span>
                    </button>
                  ) : <span className="inline-flex min-h-[44px] w-full min-w-0 items-center justify-center rounded-full bg-white/60 px-3 py-2 text-center text-xs font-semibold text-ink-muted" aria-label={t("clinic.journeyFirstStepLabel")}>{t("clinic.journeyFirstStep")}</span>}
                  {roomJourney.next ? (
                    <button type="button" onClick={() => selectRoom(roomJourney.next!.id, true, true)} aria-label={t("clinic.journeyNextAria", { title: roomJourney.journey.title, code: roomJourney.next.code, name: roomNameFor(roomJourney.next, locale) })} className="inline-flex min-h-[44px] w-full min-w-0 items-center justify-center gap-1.5 rounded-full border border-violet-600 bg-violet-700 px-3 py-2 text-center text-sm font-extrabold leading-snug text-white shadow-sm hover:bg-violet-800 active:bg-violet-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-600 focus-visible:ring-offset-2">
                      {t("clinic.journeyNextLabel")} <span className="min-w-0 truncate">{roomJourney.next.code} — {roomNameFor(roomJourney.next, locale)}</span> →
                    </button>
                  ) : <span className="inline-flex min-h-[44px] w-full min-w-0 items-center justify-center rounded-full bg-white/60 px-3 py-2 text-center text-xs font-semibold text-ink-muted" aria-label={t("clinic.journeyLastStepLabel")}>{t("clinic.journeyLastStep")}</span>}
                </div>
              </section>
            )}

            {nearestRooms.length > 0 && (
              <section aria-label={t("clinic.nearestRoomsAria", { code: selected.code })} className="mt-3">
                <p className="text-xs font-bold uppercase tracking-wide text-ink-muted">{t("clinic.nearestRooms")}</p>
                <ul className="mt-1.5 space-y-1.5">
                  {nearestRooms.map(({ room, meters, minutes }) => (
                    <li key={room.id}>
                      <button type="button" onClick={() => selectRoom(room.id, true, true)} aria-label={t("clinic.viewNearestAria", { code: room.code, name: roomNameFor(room, locale), meters, minutes })} className="flex min-h-[44px] w-full items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-left shadow-sm hover:bg-canvas active:bg-surface-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2">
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
                      <button type="button" onClick={() => selectRoom(room.id, true, true)} aria-label={t("clinic.viewRelatedAria", { code: room.code, name: `${roomNameFor(room, locale)}${reasons.length ? `: ${reasons.map((x) => reasonFor(x, locale)).join("; ")}` : ""}` })} className="flex min-h-[44px] w-full items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-left shadow-sm hover:bg-canvas active:bg-surface-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2">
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
              {canRegisterOnline(selected) ? (
                <Link href="/register" title={`${t("clinic.registerTitle")} ${selected.code} — ${roomNameFor(selected, locale)}`} className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full bg-primary px-3 py-2 text-center text-sm font-extrabold leading-snug text-white shadow hover:bg-primary-hover active:bg-emerald-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2">
                  {t("clinic.registerNow")}
                </Link>
              ) : selected.open ? (
                <button type="button" onClick={() => selectRoom("p203", true, true)} title={`${t("clinic.2dReceptionTitle")} ${selected.code} — ${roomNameFor(selected, locale)} ${t("clinic.2dNoOnline")}`} aria-describedby="clinic-no-register-note" className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full border border-border-strong bg-surface px-3 py-2 text-center text-sm font-extrabold leading-snug text-slate-800 shadow-sm hover:bg-canvas active:bg-surface-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2">
                  {t("clinic.2dReceptionNote")}
                </button>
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
                {linkCopied ? <Check className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" /> : <Link2 className="h-4 w-4 shrink-0" aria-hidden="true" />} <span className="min-w-0" aria-live="polite">{linkCopied ? t("clinic.linkCopied") : t("clinic.copyLink")}</span>
              </button>
            </div>

            {route && (
              <div className="mt-4 rounded-xl border border-emerald-100 bg-emerald-50/70 p-3.5">
                <p className="flex items-center gap-2 text-sm font-extrabold leading-snug text-emerald-900">
                  <Navigation className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {t("clinic.routeSummary", { origin: routeOriginFor(route.originLabel, locale), code: selected.code, meters: route.meters, minutes: route.minutes })}
                </p>
                <ol id="clinic-route-steps" tabIndex={0} aria-label={t("clinic.routeStepsAria", { from: routeOriginFor(route.originLabel, locale), to: selected.code })} className="mt-2.5 max-h-48 list-decimal space-y-1.5 overflow-y-auto overscroll-contain pl-5 pr-1 text-[15px] leading-6 text-slate-700 [scrollbar-width:thin] marker:font-bold marker:text-success focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 sm:max-h-none sm:overflow-visible">
                  {route.steps.map((s, i) => <li key={i}>{routeStepFor(s, selected, locale)}</li>)}
                </ol>
              </div>
            )}
          </section>

          {/* Room list */}
          <section id="clinic-room-list" aria-label={t("clinic.roomListTitle")} tabIndex={-1} className="flex min-h-0 flex-1 flex-col rounded-2xl border border-border bg-surface shadow-sm">
            <div className="border-b border-slate-100 px-4 py-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="min-w-0 truncate text-base font-extrabold uppercase tracking-wide text-ink-muted">
                  {t("clinic.listCount", { n: sortedMatches.length !== matches.length ? `${sortedMatches.length}/${matches.length}` : sortedMatches.length })}
                </h3>
                <div className="flex shrink-0 items-center gap-1.5">
                  
                  {filtering && (
                    <button
                      type="button" onClick={clearFilters}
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
                <span className="text-xs text-ink-subtle" aria-live="polite">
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
                  <p className={`mt-2 flex items-start gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${!selected.open ? "bg-surface-muted text-ink-muted" : tone === "busy" ? "bg-red-50 text-red-800" : tone === "warn" ? "bg-amber-50 text-amber-900" : "bg-emerald-50 text-emerald-900"}`} aria-live="polite">
                    {tone === "busy" ? <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                    <span className="min-w-0 leading-snug">{selected.code} · {roomStatusText(selected, { simulationNote: true, t })}{selected.open && selected.queueNow > 0 ? ` ${t("clinic.waitInline", { mins: selected.waitMins })}` : ""}</span>
                  </p>
                );
              })()}
            </div>
            <ul className="max-h-[340px] flex-1 divide-y divide-slate-100 overflow-y-auto lg:max-h-none" aria-label={t("clinic.listCount", { n: sortedMatches.length })}>
              {sortedMatches.map((room) => {
                const isSel = room.id === selected.id;
                const tone = waitTone(room.waitMins, room.queueNow);
                return (
                  <li key={room.id}>
                    <button
                      type="button" onClick={() => selectRoom(room.id)}
                      onKeyDown={(e) => handleListKeyDown(e, room.id)}
                      ref={(el) => {
                        if (el) listItemRefs.current.set(room.id, el);
                        else listItemRefs.current.delete(room.id);
                        if (isSel) selectedRowRef.current = el;
                      }}
                      aria-current={isSel ? "true" : undefined}
                      // Accessible name = the row's visible text, so queue/wait units and the simulated-data note are read out.
                      className={`flex w-full items-center gap-2.5 px-4 py-2.5 text-left transition motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus:ring-emerald-500 ${isSel ? "border-l-4 border-emerald-600 bg-emerald-50 pl-3" : "hover:bg-canvas active:bg-surface-muted"}`}
                    >
                      <span className="h-8 w-2 shrink-0 rounded-full" style={{ background: CAT_STYLE[room.category].stroke }} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <span className="shrink-0 rounded bg-slate-900 px-1.5 py-0.5 text-[11px] font-extrabold text-white">{room.code}</span>
                          <span
                            className={`h-2.5 w-2.5 shrink-0 rounded-full ${room.open ? "bg-green-500" : "bg-slate-500"}`}
                            aria-hidden="true"
                          />
                          <span title={roomNameFor(room, locale)} className="min-w-0 truncate text-sm font-bold text-slate-800">{roomNameFor(room, locale)}</span>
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
              })}
              {sortedMatches.length === 0 && (
                <li className="px-4 py-8 text-center text-sm font-semibold text-ink-muted">
                  {openOnly && baseMatches.length > 0
                    ? t("clinic.emptyOpen")
                    : t("clinic.emptySearch")}
                  <button type="button" onClick={clearFilters} className="mx-auto mt-3 block rounded-full bg-primary px-4 py-2 min-h-[44px] text-sm font-bold text-white hover:bg-primary-hover focus:outline-none focus-visible:ring-2 focus:ring-emerald-500">{t("clinic.showAllRooms")}</button>
                </li>
              )}
            </ul>
          </section>
        </aside>
      </div>

      <footer className="mx-auto max-w-[1500px] px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-1 text-xs leading-relaxed text-ink-muted">
        <p className="max-w-[55ch]">
          {t("clinic.footerNote")} <Link href="/opds" className="inline-flex min-h-[44px] items-center rounded-sm py-1 align-middle font-bold text-success hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500">{t("clinic.opdQueue")}</Link>.
        </p>
      </footer>
      </main>
    </>
  );
}
