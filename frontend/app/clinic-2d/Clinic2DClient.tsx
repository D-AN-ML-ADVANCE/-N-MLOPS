"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowDownWideNarrow, ArrowLeft, Check, Clock3, DoorOpen, Link2, MapPin, Maximize2, Minus, Navigation, Plus,
  Route, Scan, Search, Shrink, Stethoscope, TriangleAlert, Users, X,
} from "lucide-react";
import {
  CATEGORY_LABELS, CLINIC_ROOMS, ENTRANCE_POINT, FLOOR_H, FLOOR_W, ZONE_LABELS,
  buildRoute, roomById, routeOriginLabel, searchRooms, ROOM_FURNITURE,
  type ClinicFurniture,
  type ClinicCategory, type ClinicZone,
} from "@/lib/clinic2d-data";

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

function clampView(v: ViewBox): ViewBox {
  const w = Math.min(FLOOR_W + 200, Math.max(240, v.w));
  const h = w * (FLOOR_H / FLOOR_W);
  return {
    w, h,
    x: Math.min(FLOOR_W - 60, Math.max(-260, v.x)),
    y: Math.min(FLOOR_H - 40, Math.max(-160, v.y)),
  };
}


type ListSort = "relevance" | "code" | "waitAsc" | "waitDesc" | "queueDesc";

const LIST_SORTS: { value: ListSort; label: string }[] = [
  { value: "relevance", label: "Liên [ADDRESS] nhất" },
  { value: "code", label: "Mã phòng A-Z" },
  { value: "waitAsc", label: "Chờ ít nhất trước" },
  { value: "waitDesc", label: "Chờ lâu nhất trước" },
  { value: "queueDesc", label: "Đông người chờ nhất" },
];

/** Sort a copy of the search result; "relevance" keeps the searchRooms
 *  ranking (catalogue order when unfiltered). Ties break by code so the
 *  order never shuffles between renders. */
function sortRooms(rooms: typeof CLINIC_ROOMS, sort: ListSort): typeof CLINIC_ROOMS {
  if (sort === "relevance") return rooms;
  const byCode = (a: (typeof CLINIC_ROOMS)[number], b: (typeof CLINIC_ROOMS)[number]) =>
    a.code.localeCompare(b.code);
  return [...rooms].sort((a, b) => {
    let d = 0;
    if (sort === "code") d = byCode(a, b);
    else if (sort === "waitAsc") d = a.waitMins - b.waitMins || b.queueNow - a.queueNow;
    else if (sort === "waitDesc") d = b.waitMins - a.waitMins || b.queueNow - a.queueNow;
    else if (sort === "queueDesc") d = b.queueNow - a.queueNow || a.waitMins - b.waitMins;
    return d || byCode(a, b);
  });
}

function roomStatusText(r: (typeof CLINIC_ROOMS)[number]): string {
  if (!r.open) return "Ngưng tiếp nhận";
  if (r.queueNow > 0) return `[ADDRESS] mở cửa · ~${r.queueNow} đang chờ`;
  return "Đang mở cửa · không [PERSON_NAME] chờ";
}

function waitTone(waitMins: number, queueNow: number): "none" | "ok" | "warn" | "busy" {
  if (queueNow <= 0) return "none";
  if (waitMins >= 20) return "busy";
  if (waitMins >= 10) return "warn";
  return "ok";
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

function furnProbes(px: number, py: number) {
  return (
    <g>
      <rect x={px} y={py} width={30} height={16} rx={2} fill="#f8fafc" stroke="#334155" strokeWidth={1.1} />
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <rect x={px + 3 + i * 9} y={py + 3} width={4} height={9} rx={1.5} fill="#334155" />
          <path d={`M ${px + 5 + i * 9} ${py + 12} L ${px + 5 + i * 9} ${py + 14}`} stroke="#64748b" strokeWidth={1.6} />
          <path d={`M ${px + 5 + i * 9} ${py + 14} Q ${px + 8 + i * 9} ${py + 15} ${px + 10 + i * 9} ${py + 13}`} fill="none" stroke="#64748b" strokeWidth={1.2} />
        </g>
      ))}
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

/** Detailed furniture shapes drawn inside each room cell (aria-hidden, pointer-events none). */
function RoomFurniture({ room }: { room: (typeof CLINIC_ROOMS)[number] }) {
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
        {furnMonitor(x + w - 32, y + 20, 22, kind !== "ent")}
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
    if (kind === "imaging" || kind === "echo" || kind === "endo") return (<g>{furnProbes(x + 8, y + 20)}</g>);
    if (kind === "dental") return (<g>{furnSink(x + w - 36, y + 20)}</g>);
    if (kind === "pharmacy") return (<g>{furnFridge(x + 8, y + 18)}</g>);
    if (kind === "consult") return (<g>{furnScale(x + 8, y + 40)}</g>);
    if (kind === "waiting" || kind === "reception") return (<g>{furnWheelchair(x + 8, y + 20)}</g>);
    if (kind === "ortho" || kind === "rehab") return (<g>{furnWheelchair(x + w - 28, y + 20)}</g>);
    if (kind === "cafe") return (<g>{furnFridge(x + w - 32, y + 20)}</g>);
    if (kind === "infusion") return (<g>{furnTrolley(x + 8, y + 20)}{furnOxygen(x + w - 24, y + 20)}</g>);
    { const e5 = extra5(x, y, w, h, kind); const e6 = extra6(x, y, w, h, kind); return (e5 || e6) ? (<g>{e5}{e6}</g>) : null; }
  })();
  return <g aria-hidden="true" pointerEvents="none">{body}{extra}</g>;
}
const PROP_LIGHTS = [
  { x: 245, y: 792 }, { x: 460, y: 792 }, { x: 880, y: 792 }, { x: 1120, y: 792 },
] as const;

export default function Clinic2DClient() {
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
  const [isFullscreen, setIsFullscreen] = useState(false);

  const svgRef = useRef<SVGSVGElement>(null);
  const mapSectionRef = useRef<HTMLElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const dragRef = useRef<{ sx: number; sy: number; vx: number; vy: number; moved: boolean } | null>(null);

  // Read initial room from the ?room= deep link on mount and fly to it.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const p = new URLSearchParams(window.location.search).get("room");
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

  // Track fullscreen state so the map button toggles enter/exit correctly.
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  // "/" or Ctrl/Cmd+K jumps to the search box (unless typing in a field).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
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

  const selected = roomById(selectedId) ?? CLINIC_ROOMS[0];
  const matches = useMemo(
    () => searchRooms(query, zone, category).filter((r) => !openOnly || r.open),
    [query, zone, category, openOnly],
  );
  const sortedMatches = useMemo(() => sortRooms(matches, listSort), [matches, listSort]);
  const matchIds = useMemo(() => new Set(matches.map((r) => r.id)), [matches]);
  const filtering = query.trim() !== "" || zone !== "all" || category !== "all" || openOnly;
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
    query.trim() ? `Từ khóa “${query.trim()}”` : null,
    zone !== "all" ? `Khu vực: ${ZONE_LABELS[zone]}` : null,
    category !== "all" ? `Nhóm: ${CATEGORY_LABELS[category]}` : null,
    openOnly ? "Chỉ phòng đang mở" : null,
  ].filter(Boolean).join(" · ");
  // ("/" and Ctrl/Cmd+K focus-search handled by the effect above.)
  const route = useMemo(() => (showRoute ? buildRoute(selected.id) : null), [selected.id, showRoute]);

  // Keep the selected row visible in the list when selection comes from the
  // map, keyboard, a deep link or a filter change (not only from list clicks).
  const firstListEffect = useRef(true);
  useEffect(() => {
    if (firstListEffect.current) { firstListEffect.current = false; return; }
    selectedRowRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selectedId, sortedMatches]);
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
    return {
      x: vb.x + ((cx - r.left) / Math.max(r.width, 1)) * vb.width,
      y: vb.y + ((cy - r.top) / Math.max(r.height, 1)) * vb.height,
    };
  }

  function zoomAt(v: ViewBox, px: number, py: number, factor: number): ViewBox {
    const w = Math.min(FLOOR_W + 200, Math.max(240, v.w * factor));
    const h = w * (FLOOR_H / FLOOR_W);
    const rx = (px - v.x) / v.w;
    const ry = (py - v.y) / v.h;
    return clampView({ x: px - rx * w, y: py - ry * h, w, h });
  }

  function centerOn(x: number, y: number, w = 560) {
    const h = w * (FLOOR_H / FLOOR_W);
    setView(clampView({ x: x - w / 2, y: y - h / 2, w, h }));
  }

  function selectRoom(id: string, fly = true) {
    setSelectedId(id);
    setShowRoute(true);
    setLinkCopied(false);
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
      mapSectionRef.current?.requestFullscreen?.().catch(() => {});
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
    const stepX = view.w * 0.15;
    const stepY = view.h * 0.15;
    switch (e.key) {
      case "ArrowLeft": e.preventDefault(); panBy(-stepX, 0); break;
      case "ArrowRight": e.preventDefault(); panBy(stepX, 0); break;
      case "ArrowUp": e.preventDefault(); panBy(0, -stepY); break;
      case "ArrowDown": e.preventDefault(); panBy(0, stepY); break;
      case "+": case "=": e.preventDefault(); zoomCentered(0.75); break;
      case "-": case "_": e.preventDefault(); zoomCentered(1.33); break;
      case "0": e.preventDefault(); setView(FULL_VIEW); break;
      default: break;
    }
  };

  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartRef = useRef<{ dist: number; view: ViewBox; cx: number; cy: number } | null>(null);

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
      dragRef.current = null;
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
        const targetW = Math.min(FLOOR_W + 200, Math.max(240, initial.w * factor));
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
    const rect = svgRef.current.getBoundingClientRect();
    const dx = e.clientX - d.sx;
    const dy = e.clientY - d.sy;
    if (Math.hypot(dx, dy) > 4) d.moved = true;
    if (!d.moved) return;
    const scaleX = view.w / Math.max(rect.width, 1);
    const scaleY = view.h / Math.max(rect.height, 1);
    setView((v) => clampView({ ...v, x: d.vx - dx * scaleX, y: d.vy - dy * scaleY }));
  };
  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) pinchStartRef.current = null;
    const d = dragRef.current;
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

  const polyline = route ? route.points.map((p) => `${p.x},${p.y}`).join(" ") : "";

  return (
    <main lang="vi" className="min-h-screen overflow-x-clip bg-[#eef3f8] text-slate-900">
      <a href="#clinic-room-list" className="skip-link inline-flex min-h-[44px] items-center rounded-full bg-emerald-600 px-4 py-2 text-sm font-bold text-white shadow focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2">Bỏ qua đến danh sách phòng</a>
      <style>{`
        @keyframes dashmove { to { stroke-dashoffset: -34; } }
        .route-line { animation: dashmove 1.1s linear infinite; }
        @media (prefers-reduced-motion: reduce) {
          .route-line { animation: none !important; }
        }
        .skip-link { position: absolute; left: 1rem; top: -4rem; z-index: 50; transition: top .15s ease-in-out; }
        .skip-link:focus-visible { top: 1rem; }
        .svg-room:focus-visible {
          outline: 3px solid #059669;
          outline-offset: 2px;
        }
      `}</style>

      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 shadow-[0_1px_0_0_rgba(15,23,42,0.04)] backdrop-blur">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-x-3 gap-y-2 px-3 py-3 sm:px-4">
          <Link href="/" className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 active:bg-slate-100 focus:outline-none focus-visible:ring-2 focus:ring-emerald-500">
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" /> Trang chủ
          </Link>
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-lg shadow-emerald-200">
              <MapPin className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-extrabold leading-tight tracking-tight sm:text-lg">Bản đồ phòng khám 2D — Tầng 1</h1>
              <p className="hidden text-xs font-medium text-slate-600 sm:block">
                {CLINIC_ROOMS.length} khoa phòng · {openCount} đang mở · Bấm vào phòng để xem chi tiết &amp; tìm đường từ cổng chính
              </p>
              <p className="text-[11px] font-medium leading-snug text-slate-600 sm:hidden" aria-hidden="true">
                {CLINIC_ROOMS.length} {"\u006bhoa ph\u00f2ng \u00b7"} {openCount} {"\u0111ang m\u1edf"}
              </p>
            </div>
          </div>
          <div className="relative ml-auto w-full shrink-0 sm:w-72 lg:w-80">
            <label htmlFor="clinic-room-search" className="sr-only">Tìm kiếm phòng khám theo tên hoặc mã</label>
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-600" />
            <input
              id="clinic-room-search"
              ref={searchRef}
              type="search" enterKeyHint="search" autoComplete="off" name="clinic-room-search"
              inputMode="search" spellCheck={false} maxLength={80}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-describedby="clinic-room-result-count" placeholder={"\u0054\u00ecm ph\u00f2ng\u2026 tim mach, P205, ER"}
              className="w-full rounded-full border border-slate-300 bg-white py-2 pl-9 pr-[104px] min-h-[44px] text-base sm:text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 placeholder:text-slate-500"
            />
            {query && (
              <button
                type="button" onClick={() => setQuery("")}
                className="absolute right-12 top-1/2 flex h-[44px] w-[44px] -translate-y-1/2 items-center justify-center rounded-full text-slate-600 hover:text-slate-800 focus:outline-none focus-visible:ring-2 focus:ring-emerald-500"
                aria-label="Xóa từ khóa tìm kiếm"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
            {!query && !filtering && (
              <kbd aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 text-[11px] font-bold text-slate-700 sm:block" title="Nhấn / để tìm phòng">/</kbd>
            )}
            {filtering && (
              <button
                type="button" onClick={clearFilters}
                className="absolute right-1 top-1/2 flex h-[44px] w-[44px] items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 hover:text-slate-800 focus:outline-none focus-visible:ring-2 focus:ring-emerald-500"
                aria-label="Xóa toàn bộ tìm kiếm và bộ lọc"
                title="Xóa toàn bộ tìm kiếm và bộ lọc"
              >
                <X className="h-4 w-4" aria-hidden="true" />
                
              </button>
            )}
          </div>
        </div>
        {/* Filters */}
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-x-2 gap-y-1.5 px-3 pb-3 sm:px-4">
          <div role="group" aria-label="Lọc theo khu vực" className="flex flex-wrap items-center gap-1.5">
          <span aria-hidden="true" className="hidden text-[11px] font-bold uppercase tracking-wide text-slate-600 sm:inline">Khu vực:</span>
          {([['all', '\u0054\u1ea5t c\u1ea3', '\u0054\u1ea5t c\u1ea3 khu v\u1ef1c'], ['west', 'C\u00e1nh T\u00e2y', 'C\u00e1nh T\u00e2y'], ['main', 'T\u00f2a ch\u00ednh', 'T\u00f2a nh\u00e0 ch\u00ednh'], ['east', 'C\u1ea5p c\u1ee9u', 'C\u1ea5p c\u1ee9u v\u00e0 ph\u1eabu thu\u1eadt']] as const).map(([v, label, srLabel]) => (
            <button
              key={v}
              type="button" onClick={() => setZone(v)}
              disabled={zoneCounts[v] === 0 && zone !== v}
              aria-pressed={zone === v}
              title={zoneCounts[v] === 0 && zone !== v ? "Không có phòng nào khớp bộ lọc hiện tại" : srLabel}
              className={`inline-flex min-h-[44px] items-center rounded-full px-3 py-1 text-[11px] font-bold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-1 sm:px-3.5 sm:text-xs disabled:cursor-not-allowed disabled:opacity-40 ${zone === v ? "bg-emerald-700 text-white shadow-sm ring-1 ring-emerald-700" : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 active:bg-slate-100"}`}
            >
              <span aria-hidden="true" className="inline-flex items-center gap-1">{zone === v && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}{label}<span className={`rounded-full px-1.5 py-px text-[10px] font-extrabold tabular-nums ${zone === v ? "bg-white/20 text-white" : "bg-slate-100 text-slate-700"}`}>{zoneCounts[v]}</span></span><span className="sr-only">{srLabel} ({zoneCounts[v]} phòng)</span>
            </button>
          ))}
          </div>
          <div role="group" aria-label="Lọc theo nhóm chuyên khoa" className="flex flex-wrap items-center gap-1.5">
          <span aria-hidden="true" className="hidden text-[11px] font-bold uppercase tracking-wide text-slate-600 sm:inline">Nhóm:</span>
          {([['all', '\u0054\u1ea5t c\u1ea3', '\u0054\u1ea5t c\u1ea3 nh\u00f3m'], ['kham', 'Kh\u00e1m', 'Kh\u00e1m chuy\u00ean khoa'], ['canlam', 'C\u1eadn l\u00e2m s\u00e0ng', 'C\u1eadn l\u00e2m s\u00e0ng'], ['capcuu', 'C\u1ea5p c\u1ee9u', 'C\u1ea5p c\u1ee9u (nh\u00f3m)'], ['dichvu', 'D\u1ecbch v\u1ee5', 'D\u1ecbch v\u1ee5'], ['hanhchinh', 'H\u00e0nh ch\u00ednh', 'H\u00e0nh ch\u00ednh'], ['daotao', '\u0110\u00e0o t\u1ea1o', '\u0110\u00e0o t\u1ea1o']] as const).map(([v, label, srLabel]) => (
            <button
              key={v}
              type="button" onClick={() => setCategory(v)}
              disabled={categoryCounts[v] === 0 && category !== v}
              aria-pressed={category === v}
              title={categoryCounts[v] === 0 && category !== v ? "Không có phòng nào khớp bộ lọc hiện tại" : srLabel}
              className={`inline-flex min-h-[44px] items-center rounded-full px-3 py-1 text-[11px] font-bold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-1 sm:px-3.5 sm:text-xs disabled:cursor-not-allowed disabled:opacity-40 ${category === v ? "bg-emerald-700 text-white shadow-sm ring-1 ring-emerald-700" : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 active:bg-slate-100"}`}
            >
              <span aria-hidden="true" className="inline-flex items-center gap-1">{category === v && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}{label}<span className={`rounded-full px-1.5 py-px text-[10px] font-extrabold tabular-nums ${category === v ? "bg-white/20 text-white" : "bg-slate-100 text-slate-700"}`}>{categoryCounts[v]}</span></span><span className="sr-only">{srLabel} ({categoryCounts[v]} phòng)</span>
            </button>
          ))}
          </div>
          <div role="group" aria-label="Lọc trạng thái mở cửa" className="flex flex-wrap items-center gap-1.5">
            <button
              type="button" onClick={() => setOpenOnly((v) => !v)}
              aria-pressed={openOnly}
              aria-label="Chỉ hiện phòng đang mở cửa"
              title="Chỉ hiện phòng đang mở cửa"
              className={`inline-flex min-h-[44px] items-center rounded-full px-3 py-1 text-[11px] font-bold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-1 sm:px-3.5 sm:text-xs ${openOnly ? "bg-emerald-700 text-white shadow-sm ring-1 ring-emerald-700" : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 active:bg-slate-100"}`}
            >
              <span aria-hidden="true" className="inline-flex items-center gap-1">{openOnly && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}Đang mở cửa<span className={`rounded-full px-1.5 py-px text-[10px] font-extrabold tabular-nums ${openOnly ? "bg-white/20 text-white" : "bg-slate-100 text-slate-700"}`}>{openCount}</span></span><span className="sr-only">Chỉ hiện phòng đang mở cửa ({openCount} phòng)</span>
            </button>
          </div>
          <span className="basis-full text-[11px] font-semibold leading-snug text-slate-600 sm:hidden">{"\u0043h\u1ea1m ph\u00f2ng \u0111\u1ec3 xem \u00b7 Hai ng\u00f3n \u0111\u1ec3 ph\u00f3ng to"}</span>
          <span className="hidden min-w-0 flex-1 basis-full text-xs font-semibold leading-snug text-slate-600 md:block lg:basis-auto">Chạm phòng để xem · Hai ngón hoặc cuộn chuột để phóng to · Phím mũi tên di chuyển, Enter chọn phòng khi bản đồ được chọn</span>
          <span className="ml-auto shrink-0 whitespace-nowrap rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-900 ring-1 ring-emerald-200" id="clinic-room-result-count" role="status" aria-live="polite" title={filtering ? activeFilterSummary : undefined}>{matches.length} {"\u0070h\u00f2ng ph\u00f9 h\u1ee3p"}{filtering ? ` · ${activeFilterSummary}` : ""}</span>
          {/* zoom controls */}
          <div role="group" aria-label="Điều khiển phóng to" className="flex shrink-0 items-center gap-1.5">
            <button
              type="button" onClick={() => zoomCentered(0.75)}
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-300 bg-white shadow hover:bg-slate-50 active:bg-slate-100 focus:outline-none focus-visible:ring-2 focus:ring-emerald-500"
              aria-label="Phóng to sơ đồ" aria-keyshortcuts="+" title="Phóng to sơ đồ (+)"
            >
              <Plus className="h-5 w-5" aria-hidden="true" />
            </button>
            <button
              type="button" onClick={() => zoomCentered(1.33)}
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-300 bg-white shadow hover:bg-slate-50 active:bg-slate-100 focus:outline-none focus-visible:ring-2 focus:ring-emerald-500"
              aria-label="Thu nhỏ sơ đồ" aria-keyshortcuts="-" title="Thu nhỏ sơ đồ (-)"
            >
              <Minus className="h-5 w-5" aria-hidden="true" />
            </button>
            <button
              type="button" onClick={toggleFullscreen}
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-300 bg-white shadow hover:bg-slate-50 active:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              aria-label={isFullscreen ? "Thoát toàn màn hình" : "Phóng toàn màn hình bản đồ"}
              title={isFullscreen ? "Thoát toàn màn hình (Esc)" : "Phóng toàn màn hình bản đồ (Esc để thoát)"}
            >
              {isFullscreen ? <Shrink className="h-5 w-5" aria-hidden="true" /> : <Scan className="h-5 w-5" aria-hidden="true" />}
            </button>
            <button
              type="button" onClick={() => setView(FULL_VIEW)}
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-300 bg-white shadow hover:bg-slate-50 active:bg-slate-100 focus:outline-none focus-visible:ring-2 focus:ring-emerald-500"
              aria-label="Xem toàn cảnh sơ đồ" aria-keyshortcuts="0" title="Xem toàn cảnh sơ đồ (0)"
            >
              <Maximize2 className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-[1500px] grid-cols-1 gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        {/* Map */}
        <section ref={mapSectionRef} aria-label="Sơ đồ mặt bằng tầng 1" className="relative min-w-0 overflow-hidden rounded-2xl border border-slate-300 bg-[#dfe9f2] shadow-sm">
          <p id="clinic2d-kb-help" className="sr-only">Bàn phím: chọn bản đồ, dùng phím mũi tên để di chuyển, phím cộng trừ để phóng to thu nhỏ, phím 0 để xem toàn cảnh. Tab đến một phòng rồi nhấn Enter để xem chi tiết. Danh sách phòng bên dưới cũng chọn được phòng bằng bàn phím.</p>
          {isFullscreen && (
            <button
              type="button" onClick={toggleFullscreen}
              className="absolute right-3 top-3 z-20 flex h-11 w-11 items-center justify-center rounded-lg border border-slate-300 bg-white shadow hover:bg-slate-50 active:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              aria-label="Thoát toàn màn hình"
              title="Thoát toàn màn hình (Esc)"
            >
              <Shrink className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
          <svg
            ref={svgRef}
            viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
            className="block h-[62vh] w-full cursor-grab touch-none select-none active:cursor-grabbing lg:h-[calc(100vh-240px)]"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerCancel}
            tabIndex={0}
            onKeyDown={handleSvgKeyDown}
            aria-describedby="clinic2d-kb-help"
            role="group"
            aria-label={`Sơ đồ mặt bằng 2D tầng 1 bệnh viện, gồm ${CLINIC_ROOMS.length} khoa phòng. Dùng phím mũi tên để di chuyển, phím cộng trừ để phóng to, Enter để chọn phòng.`}
          >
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
            <text x={117} y={58} textAnchor="middle" fontSize={13} fontWeight={800} fill="#713f12" stroke="#ffffff" strokeWidth={4} paintOrder="stroke">CÁNH TÂY — DỊCH VỤ KHÁM</text>
            <text x={632} y={58} textAnchor="middle" fontSize={13} fontWeight={800} fill="#1e293b" stroke="#ffffff" strokeWidth={4} paintOrder="stroke">TÒA NHÀ CHÍNH</text>
            <text x={1101} y={58} textAnchor="middle" fontSize={13} fontWeight={800} fill="#7f1d1d" stroke="#ffffff" strokeWidth={4} paintOrder="stroke">CẤP CỨU &amp; PHẪU THUẬT</text>

            {/* entrance steps + road */}
            <rect x={560} y={796} width={275} height={40} fill="#94a3b8" />
            <rect x={560} y={796} width={275} height={40} fill="none" stroke="#64748b" strokeWidth={2} />
            {[0, 1].map((i) => (<rect key={i} x={648 - i * 14} y={836 + i * 6} width={100 + i * 28} height={5} fill="#e2e8f0" stroke="#94a3b8" strokeWidth={1} />))}
            <text x={697} y={814} textAnchor="middle" fontSize={13} fontWeight={800} fill="#0f172a" stroke="#f8fafc" strokeWidth={3.5} paintOrder="stroke" strokeLinejoin="round">★ CỔNG CHÍNH — SẢNH P404</text>
            <text x={697} y={830} textAnchor="middle" fontSize={11} fontWeight={700} fill="#1e293b" stroke="#f8fafc" strokeWidth={3} paintOrder="stroke" strokeLinejoin="round">Bãi xe phía trước · Xe máy / ô tô</text>
            {/* ER bay */}
            <rect x={1012} y={458} width={178} height={74} fill="#fecaca" opacity={0.8} />
            <text x={1101} y={478} textAnchor="middle" fontSize={12} fontWeight={800} fill="#991b1b" stroke="#fee2e2" strokeWidth={3.5} paintOrder="stroke" strokeLinejoin="round">BÃI XE CỨU THƯƠNG</text>
            <text x={1101} y={494} textAnchor="middle" fontSize={11} fontWeight={700} fill="#7f1d1d" stroke="#fee2e2" strokeWidth={3} paintOrder="stroke" strokeLinejoin="round">Lối vào cấp cứu phía Đông →</text>
            {/* compass + exits */}
            <g aria-hidden="true" transform="translate(1154 84)">
              <circle r={22} fill="#ffffff" stroke="#64748b" strokeWidth={2} />
              <path d="M0 -16 L5 4 L0 0 L-5 4 Z" fill="#dc2626" />
              <text y={-26} textAnchor="middle" fontSize={12} fontWeight={800} fill="#334155">B</text>
            </g>
            <text x={16} y={802} fontSize={12} fontWeight={800} fill="#1e293b" stroke="#ffffff" strokeWidth={5} paintOrder="stroke">⇤ Lối thoát hiểm Tây</text>
            <text x={1170} y={838} textAnchor="end" fontSize={12} fontWeight={800} fill="#1e293b" stroke="#ffffff" strokeWidth={5} paintOrder="stroke">⇥ Lối thoát hiểm Đông</text>
            {/* lifts / stairs markers */}
            {[{ x: 620, y: 290 }, { x: 620, y: 542 }, { x: 620, y: 668 }].map((p, i) => (
              <g key={i} aria-hidden="true" transform={`translate(${p.x} ${p.y})`}>
                <rect x={-29} y={-10} width={58} height={20} rx={4} fill="#334155" />
                <text textAnchor="middle" dy={3.5} fontSize={9.5} fontWeight={800} fill="#ffffff">THANG ↑↓</text>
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
                <text x={410} y={800} textAnchor="middle" fontSize={11} fontWeight={700} fill="#334155">{"B\u00c3I XE M\u00c1Y"}</text>
              </g>
              <g>
                <rect x={880} y={804} width={270} height={36} rx={6} fill="#cbd5e1" opacity={0.9} />
                {[0, 1, 2, 3, 4].map((i) => (
                  <rect key={i} x={932 + i * 50} y={808} width={2} height={28} fill="#f8fafc" opacity={0.85} />
                ))}
                {[0, 1, 2, 3, 4].map((i) => (
                  <g key={i} transform={`translate(${907 + i * 50} 822)`}>
                    <rect x={-16} y={-9} width={32} height={18} rx={5} fill="#64748b" stroke="#334155" strokeWidth={1} />
                    <rect x={-9} y={-6} width={16} height={12} rx={3} fill="#cbd5e1" />
                    <rect x={-6} y={-6} width={12} height={4} fill="#7dd3fc" opacity={0.85} />
                    <rect x={-15} y={-11} width={6} height={3} rx={1} fill="#0f172a" />
                    <rect x={9} y={-11} width={6} height={3} rx={1} fill="#0f172a" />
                    <rect x={-15} y={8} width={6} height={3} rx={1} fill="#0f172a" />
                    <rect x={9} y={8} width={6} height={3} rx={1} fill="#0f172a" />
                  </g>
                ))}
                <text x={1015} y={796} textAnchor="middle" fontSize={11} fontWeight={700} fill="#1e293b" stroke="#cbd5e1" strokeWidth={3} paintOrder="stroke" strokeLinejoin="round">{"B\u00c3I XE \u00d4 T\u00d4"}</text>
              </g>
              {[{ x: 250, y: 822 }, { x: 855, y: 822 }].map((t, i) => (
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
              {[{ x: 375, y: 848 }, { x: 1015, y: 848 }].map((b, i) => (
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
                <rect x={950} y={842} width={210} height={12} rx={6} fill="#86efac" stroke="#16a34a" strokeWidth={1.4} />
                {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
                  <circle key={i} cx={964 + i * 26} cy={848} r={2.2} fill={i % 3 === 0 ? "#ffffff" : i % 3 === 1 ? "#f472b6" : "#fde047"} stroke="#15803d" strokeWidth={0.6} />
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
              <g transform="translate(1028 828)">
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
                <ellipse cx={855} cy={806} rx={22} ry={6} fill="#14532d" opacity={0.18} />
              </g>
              <g transform="translate(312 812)">
                <path d="M -8 -3 A 8 7 0 0 1 8 -3 L 6 3 L -6 3 Z" fill="#f8fafc" stroke="#334155" strokeWidth={1} />
                <rect x={-8} y={-1} width={16} height={2} fill="#0284c7" />
                <rect x={-2} y={2} width={4} height={2.4} rx={1} fill="#334155" />
              </g>
              <g transform="translate(992 828)">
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
                <text textAnchor="middle" dy={-1} fontSize={6} fontWeight={700} fill="#475569">30</text>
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
            </g>

{/* rooms */}
            {CLINIC_ROOMS.map((room) => {
              const st = CAT_STYLE[room.category];
              const isSel = room.id === selected.id;
              const dim = filtering && !matchIds.has(room.id) && !isSel;
              const maxLen = Math.max(...room.labelLines.map((l) => l.length));
              const lineCount = room.labelLines.length;
              // Reserve the code row at the top (baseline y+16) and the status
              // strip at the bottom (baseline y+h-6); shrink fs by height too,
              // otherwise multi-line labels spill into both strips.
              const availH = Math.max(18, room.rect.h - 20 - 15);
              const fsByHeight = lineCount > 0
                ? (availH - (lineCount - 1) * 3) / lineCount
                : 15;
              const fs = Math.max(7.5, Math.min(15, (room.rect.w - 12) / (maxLen * 0.60), fsByHeight));
              const cy = room.rect.y + 20 + availH / 2;
              return (
                <g
                  key={room.id}
                  className="svg-room cursor-pointer"
                  tabIndex={dim ? -1 : 0}
                  role="button"
                  aria-label={`${room.code} — ${room.nameVi}, ${room.open ? "đang mở cửa" : "ngưng tiếp nhận"}${room.queueNow > 0 ? `, khoảng ${room.queueNow} người đang chờ, ${room.waitMins >= 20 ? `dự kiến chờ lâu ~${room.waitMins} phút` : `dự kiến chờ ~${room.waitMins} phút`}` : ", không có hàng chờ"}`}
                  aria-pressed={isSel}
                  aria-hidden={dim}
                  opacity={dim ? 0.22 : 1}
                  style={{ pointerEvents: dim ? "none" : "auto" }}
                  onClick={() => { if (!dragRef.current?.moved) selectRoom(room.id, false); }}
                  onKeyDown={(e) => handleRoomKeyDown(e, room.id)}
                  onFocus={() => setFocusedId(room.id)}
                  onBlur={() => setFocusedId((cur) => (cur === room.id ? null : cur))}
                >
                  <title>{`${room.code}: ${room.nameVi} (${room.nameEn}) — ${room.doctor}`}</title>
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
                  {room.open && room.queueNow > 0 && room.waitMins >= 20 && (
                    <g pointerEvents="none">
                      <rect x={room.rect.x + room.rect.w - 56} y={room.rect.y + room.rect.h - 34} width={52} height={14} rx={7} fill="#b45309" stroke="#ffffff" strokeWidth={1} />
                      <text x={room.rect.x + room.rect.w - 30} y={room.rect.y + room.rect.h - 23.5} textAnchor="middle" fontSize={8.5} fontWeight={800} fill="#ffffff">Chờ lâu</text>
                    </g>
                  )}
                  <text x={room.rect.x + 8} y={room.rect.y + 16} fontSize={11} fontWeight={800} fill="#334155">{room.code}</text>
                  <circle cx={room.rect.x + room.rect.w - 10} cy={room.rect.y + 12} r={5}
                    fill={room.open ? "#22c55e" : "#94a3b8"} stroke="#ffffff" strokeWidth={1.5} />
                  {room.labelLines.map((line, i) => {
                    const ly = cy + (i - (room.labelLines.length - 1) / 2) * (fs + 3) + fs * 0.35;
                    return (
                      <text key={i} x={room.rect.x + room.rect.w / 2} y={ly} textAnchor="middle"
                        fontSize={fs} fontWeight={800} fill="#0f172a" stroke="#ffffff" strokeWidth={3.5} paintOrder="stroke" strokeLinejoin="round">{line}</text>
                    );
                  })}
                  {(() => {
                    const statusText = room.open
                      ? (room.queueNow > 0 ? `Đang mở cửa · ~${room.queueNow} đang chờ` : "Đang mở cửa")
                      : "Ngưng tiếp nhận";
                    // Floor was 7.5: a 26-char status in a 114px room needs
                    // ~6.4px, so the floor alone overflowed by ~17px. Drop
                    // the floor (cap at 11 only) and pin textLength to the
                    // inner width so rendered text never spills past border.
                    const stFs = Math.min(11, (room.rect.w - 2) / (statusText.length * 0.66 + 0.25));
                    const estW = stFs * (statusText.length * 0.66 + 0.25);
                    return (
                      <text x={room.rect.x + room.rect.w / 2} y={room.rect.y + room.rect.h - 6} textAnchor="middle" fontSize={stFs} fontWeight={700} fill="#1e293b" stroke="#ffffff" strokeWidth={stFs * 0.25} paintOrder="stroke" strokeLinejoin="round" {...(estW > room.rect.w - 4 ? { textLength: room.rect.w - 4, lengthAdjust: "spacingAndGlyphs" as const } : {})}>
                        {statusText}
                      </text>
                    );
                  })()}
                </g>
              );
            })}

            {/* route */}
            {route && (
              <g aria-hidden="true">
                <polyline points={polyline} fill="none" stroke="#ffffff" strokeWidth={10} strokeLinejoin="round" strokeLinecap="round" opacity={0.75} />
                <polyline className="route-line" points={polyline} fill="none" stroke="#059669" strokeWidth={5}
                  strokeDasharray="12 7" strokeLinejoin="round" strokeLinecap="round" />
                <circle cx={route.points[0].x} cy={route.points[0].y} r={11} fill="#059669" stroke="#ffffff" strokeWidth={3} />
                <text x={route.points[0].x} y={route.points[0].y + 4.5} textAnchor="middle" fontSize={12} fontWeight={900} fill="#ffffff">A</text>
                <circle cx={selected.door.x} cy={selected.door.y} r={11} fill="#dc2626" stroke="#ffffff" strokeWidth={3} />
                <text x={selected.door.x} y={selected.door.y + 4.5} textAnchor="middle" fontSize={12} fontWeight={900} fill="#ffffff">B</text>
              </g>
            )}
            {!route && (
              <g aria-hidden="true">
                <circle cx={ENTRANCE_POINT.x} cy={ENTRANCE_POINT.y} r={11} fill="#059669" stroke="#ffffff" strokeWidth={3} />
                <text x={ENTRANCE_POINT.x} y={ENTRANCE_POINT.y + 4.5} textAnchor="middle" fontSize={12} fontWeight={900} fill="#ffffff">A</text>
              </g>
            )}
          </svg>

          {/* legend */}
          <div className="m-3 rounded-xl border border-slate-300 bg-white/95 px-3 py-2 shadow sm:absolute sm:bottom-3 sm:left-3 sm:m-0">
            <p className="mb-1 text-[11px] font-extrabold uppercase tracking-wide text-slate-600">Chú thích khu vực</p>
            <div className="flex flex-wrap gap-x-3 gap-y-1">
              {(Object.keys(CAT_STYLE) as ClinicCategory[]).map((c) => (
                <span key={c} className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <span className="inline-block h-3 w-3 rounded-sm border" style={{ background: CAT_STYLE[c].fill, borderColor: CAT_STYLE[c].stroke }} />
                  {CATEGORY_LABELS[c].split(" &")[0].split(" (")[0]}
                </span>
              ))}
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <span className="inline-block h-2.5 w-2.5 rounded-full bg-green-500" /> Đang mở cửa
                <span className="ml-2 inline-block h-2.5 w-2.5 rounded-full bg-slate-500" /> Ngưng tiếp nhận
              </span>
            </div>
          </div>

          <div title={`A: ${routeOriginLabel(selected)} · B: ${selected.code} — ${selected.nameVi}`} aria-label={`Điểm A: ${routeOriginLabel(selected)} · Điểm B: ${selected.code} — ${selected.nameVi}`} className="absolute bottom-3 right-3 max-w-[55%] truncate rounded-full bg-slate-900/85 px-3 py-1.5 text-xs font-bold text-white shadow">
            A: {routeOriginLabel(selected).charAt(0).toUpperCase() + routeOriginLabel(selected).slice(1)} · B: {selected.code} — {selected.nameVi}
          </div>
        </section>

        {/* Side panel */}
        <aside aria-label="Chi tiết phòng và danh sách phòng" className="flex min-h-0 min-w-0 flex-col gap-4">
          {/* Detail */}
          <section aria-labelledby="clinic-room-title" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white" style={{ background: CAT_STYLE[selected.category].solid }}>
                {selected.category === "capcuu" ? <Navigation className="h-5 w-5" aria-hidden="true" /> : <DoorOpen className="h-5 w-5" aria-hidden="true" />}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-md bg-slate-900 px-2 py-0.5 text-xs font-extrabold text-white">{selected.code}</span>
                  <span className={`rounded-md px-2 py-0.5 text-xs font-extrabold ${selected.open ? "bg-green-100 text-green-800" : "bg-slate-200 text-slate-600"}`}>
                    {roomStatusText(selected)}
                  </span>
                  <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700">{ZONE_LABELS[selected.zone]}</span>
                </div>
                <h2 id="clinic-room-title" className="mt-1.5 text-xl font-extrabold leading-snug">{selected.nameVi}</h2>
                <p className="text-sm text-slate-600"><span lang="en">{selected.nameEn}</span> · {CATEGORY_LABELS[selected.category]}</p>
              </div>
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-2.5 text-sm">
              <div className="rounded-xl bg-slate-50 px-3 py-2.5">
                <dt className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600"><Stethoscope className="h-3.5 w-3.5" aria-hidden="true" /> Phụ trách</dt>
                <dd className="mt-0.5 font-bold text-slate-800">{selected.doctor === "—" ? "Phòng chức năng" : selected.doctor}</dd>
              </div>
              <div className="rounded-xl bg-slate-50 px-3 py-2.5">
                <dt className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600"><Clock3 className="h-3.5 w-3.5" aria-hidden="true" /> Giờ khám</dt>
                <dd className="mt-0.5 font-bold text-slate-800">{selected.hours}{!selected.open ? <span className="block text-xs font-semibold text-slate-500">Ngoài giờ tiếp nhận</span> : null}</dd>
              </div>
              <div className="rounded-xl bg-slate-50 px-3 py-2.5">
                <dt className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600"><Users className="h-3.5 w-3.5" aria-hidden="true" /> Đang chờ</dt>
                <dd className={`mt-0.5 font-bold ${waitTone(selected.waitMins, selected.queueNow) === "busy" ? "text-red-700" : waitTone(selected.waitMins, selected.queueNow) === "warn" ? "text-amber-700" : "text-slate-800"}`}>{selected.queueNow > 0 ? selected.waitMins >= 20
                        ? `~${selected.queueNow} người · dự kiến chờ lâu ~${selected.waitMins} phút`
                        : `~${selected.queueNow} người · dự kiến chờ ~${selected.waitMins} phút` : "Không có người chờ"}</dd>
              </div>
              <div className="rounded-xl bg-slate-50 px-3 py-2.5">
                <dt className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600"><MapPin className="h-3.5 w-3.5" aria-hidden="true" /> Vị trí</dt>
                <dd className="mt-0.5 font-bold text-slate-800">{ZONE_LABELS[selected.zone]} · Tầng 1</dd>
              </div>
            </dl>

            {!selected.open && (
              <div id="clinic-closed-note" className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-900" role="note">
                <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <p>Phòng hiện <strong>ngưng tiếp nhận</strong> ({selected.hours}). Vẫn xem được đường đi và dịch vụ; chỉ đặt khám trước khi phòng mở cửa lại.</p>
              </div>
            )}

            <div className="mt-3">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-600">Dịch vụ tại phòng</p>
              <ul className="mt-1.5 flex flex-wrap gap-1.5">
                {selected.services.map((s) => (
                  <li key={s} className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700">{s}</li>
                ))}
              </ul>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2">
              {selected.open ? (
                <Link href="/register" title={`Đăng ký khám: ${selected.code} — ${selected.nameVi}`} className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full bg-emerald-600 px-3 py-2 text-center text-sm font-extrabold leading-snug text-white shadow hover:bg-emerald-700 active:bg-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2">
                  Đăng ký khám
                </Link>
              ) : (
                <Link href="/register" title={`Đặt lịch khám trước: ${selected.code} — ${selected.nameVi}`} aria-describedby="clinic-closed-note" className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-2 text-center text-sm font-extrabold leading-snug text-amber-900 shadow-sm hover:bg-amber-100 active:bg-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2">
                  Đặt lịch trước
                </Link>
              )}
              <button
                type="button" onClick={() => setShowRoute((v) => !v)}
                aria-pressed={showRoute}
                className={`inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full border px-3 py-2 text-center text-sm font-extrabold leading-snug shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 ${showRoute ? "border-slate-700 bg-slate-700 text-white" : "border-emerald-600 bg-white text-emerald-800 hover:bg-emerald-50 active:bg-emerald-100"}`}
              >
                <Route className="h-4 w-4 shrink-0" aria-hidden="true" /> <span className="min-w-0">{showRoute ? "Ẩn đường đi" : selected.category === "capcuu" ? "Tìm đường từ bãi xe cứu thương" : "Tìm đường từ cổng chính"}</span>
              </button>
              <Link href="/opds" className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full border border-slate-300 bg-white px-3 py-2 text-center text-sm font-extrabold leading-snug text-slate-700 hover:bg-slate-50 active:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2">
                Hàng chờ OPD
              </Link>
              <button
                type="button" onClick={copyRoomLink}
                title={`Sao chép liên kết tới ${selected.code} — ${selected.nameVi}`}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full border border-slate-300 bg-white px-3 py-2 text-center text-sm font-extrabold leading-snug text-slate-700 hover:bg-slate-50 active:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2"
              >
                {linkCopied ? <Check className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" /> : <Link2 className="h-4 w-4 shrink-0" aria-hidden="true" />} <span className="min-w-0">{linkCopied ? "Đã sao chép liên kết" : "Sao chép liên kết"}</span>
              </button>
            </div>

            {route && (
              <div className="mt-4 rounded-xl border border-emerald-100 bg-emerald-50/70 p-3.5">
                <p className="flex items-center gap-2 text-sm font-extrabold leading-snug text-emerald-900">
                  <Navigation className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Từ {route.originLabel} đến {selected.code}: ~{route.meters} m · đi bộ ~{route.minutes} phút
                </p>
                <ol id="clinic-route-steps" aria-label={`Các bước đi từ ${route.originLabel} đến ${selected.code}`} className="mt-2.5 list-decimal space-y-1.5 pl-5 pr-1 text-[15px] leading-6 text-slate-700 marker:font-bold marker:text-emerald-700">
                  {route.steps.map((s, i) => <li key={i}>{s}</li>)}
                </ol>
              </div>
            )}
          </section>

          {/* Room list */}
          <section id="clinic-room-list" tabIndex={-1} className="flex min-h-0 flex-1 flex-col rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-4 py-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="min-w-0 truncate text-sm font-extrabold uppercase tracking-wide text-slate-600">
                  Danh sách phòng ({sortedMatches.length}{sortedMatches.length !== matches.length ? `/${matches.length}` : ""})
                </h3>
                <div className="flex shrink-0 items-center gap-1.5">
                  
                  {filtering && (
                    <button
                      type="button" onClick={clearFilters}
                      className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-full bg-emerald-600 px-3.5 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-700 active:bg-emerald-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2"
                    >
                      Xem tất cả
                    </button>
                  )}
                </div>
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1.5">
                <label htmlFor="clinic-room-sort" className="inline-flex items-center gap-1 text-xs font-bold text-slate-600">
                  <ArrowDownWideNarrow className="h-3.5 w-3.5" aria-hidden="true" /> Sắp xếp
                </label>
                <select
                  id="clinic-room-sort"
                  value={listSort}
                  onChange={(e) => setListSort(e.target.value as ListSort)}
                  className="min-h-[36px] rounded-full border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 sm:text-[13px]"
                >
                  {LIST_SORTS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
                <span className="text-xs text-slate-500" aria-live="polite">
                  {sortedMatches.length === 0
                    ? "Không có phòng khớp"
                    : listSort === "relevance"
                      ? (filtering ? "Theo mức liên quan" : "Theo thứ tự sơ đồ")
                      : `Đang sắp: ${LIST_SORTS.find((o) => o.value === listSort)?.label ?? ""}`}
                </span>
              </div>
              {(() => {
                const tone = waitTone(selected.waitMins, selected.queueNow);
                return (
                  <p className={`mt-2 flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${!selected.open ? "bg-slate-100 text-slate-600" : tone === "busy" ? "bg-red-50 text-red-800" : tone === "warn" ? "bg-amber-50 text-amber-900" : "bg-emerald-50 text-emerald-900"}`} aria-live="polite">
                    {tone === "busy" ? <TriangleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                    <span className="min-w-0 truncate">{selected.code} · {roomStatusText(selected)}{selected.open && selected.queueNow > 0 ? ` · chờ ~${selected.waitMins} phút` : ""}</span>
                  </p>
                );
              })()}
            </div>
            <ul className="max-h-[340px] flex-1 divide-y divide-slate-100 overflow-y-auto lg:max-h-none" aria-label={`Danh sách phòng: ${sortedMatches.length} phòng`}>
              {sortedMatches.map((room) => {
                const isSel = room.id === selected.id;
                const tone = waitTone(room.waitMins, room.queueNow);
                return (
                  <li key={room.id}>
                    <button
                      type="button" onClick={() => selectRoom(room.id)}
                      ref={isSel ? selectedRowRef : undefined}
                      aria-current={isSel ? "true" : undefined}
                      aria-label={`${room.code} — ${room.nameVi}, ${roomStatusText(room)}`}
                      className={`flex w-full items-center gap-2.5 px-4 py-2.5 text-left transition focus:outline-none focus-visible:ring-2 focus:ring-emerald-500 ${isSel ? "border-l-4 border-emerald-600 bg-emerald-50 pl-3" : "hover:bg-slate-50 active:bg-slate-100"} ${!room.open ? "opacity-70" : ""}`}
                    >
                      <span className="h-8 w-2 shrink-0 rounded-full" style={{ background: CAT_STYLE[room.category].stroke }} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <span className="shrink-0 rounded bg-slate-900 px-1.5 py-0.5 text-[11px] font-extrabold text-white">{room.code}</span>
                          <span
                            className={`h-2.5 w-2.5 shrink-0 rounded-full ${room.open ? "bg-green-500" : "bg-slate-500"}`}
                            aria-hidden="true"
                          />
                          <span title={room.nameVi} className="min-w-0 truncate text-sm font-bold text-slate-800">{room.nameVi}</span>
                          {isSel ? <span className="shrink-0 rounded-full bg-emerald-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">Đang xem</span> : null}
                        </span>
                        <span title={`${ZONE_LABELS[room.zone]} · ${room.hours}`} className="block truncate text-xs text-slate-600">
                          {ZONE_LABELS[room.zone]} · {room.hours}
                        </span>
                        <span className={`block truncate text-xs font-semibold ${!room.open ? "text-slate-500" : tone === "busy" ? "text-red-700" : tone === "warn" ? "text-amber-800" : "text-slate-600"}`}>
                          {!room.open
                            ? "Ngưng tiếp nhận"
                            : room.queueNow > 0
                              ? `~${room.queueNow} người đang chờ · dự kiến ~${room.waitMins} phút`
                              : "Không có hàng chờ"}
                          {room.doctor !== "—" ? <span className="font-normal text-slate-500"> · {room.doctor}</span> : null}
                        </span>
                      </span>
                      {tone === "busy" && room.open ? <TriangleAlert className="h-4 w-4 shrink-0 text-red-600" aria-label="Hàng chờ lâu" role="img" /> : null}
                      <MapPin className={`h-4 w-4 shrink-0 ${isSel ? "text-emerald-600" : "text-slate-500"}`} aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
              {sortedMatches.length === 0 && (
                <li className="px-4 py-8 text-center text-sm font-semibold text-slate-600">
                  {openOnly && matches.length > 0
                    ? "Không có phòng đang mở nào khớp bộ lọc hiện tại."
                    : "Không tìm thấy phòng nào. Thử từ khóa khác, ví dụ “tim”, “nhi”, “mắt”."}
                  <button type="button" onClick={clearFilters} className="mx-auto mt-3 block rounded-full bg-emerald-600 px-4 py-2 min-h-[44px] text-sm font-bold text-white hover:bg-emerald-700 focus:outline-none focus-visible:ring-2 focus:ring-emerald-500">Xem tất cả phòng</button>
                </li>
              )}
            </ul>
          </section>
        </aside>
      </div>

      <footer className="mx-auto max-w-[1500px] px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-1 text-xs leading-relaxed text-slate-600">
        <p>
          Ghi chú đi lại: Cổng chính (phía Nam) vào Sảnh P404 → Tiếp đón P203 để đăng ký → Phòng chờ P303 → Phòng khám theo khoa.
          Cánh Tây có Tiêm chủng, lấy máu, truyền dịch. Cấp cứu (ER), ICU và Phòng mổ nằm ở Cánh Đông — xe cứu thương vào lối riêng phía Đông, không đi qua cổng chính.
          Số người chờ trên sơ đồ là số liệu mô phỏng để minh họa; hàng chờ thực tế xem tại <Link href="/opds" className="font-bold text-emerald-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-sm">Hàng chờ OPD</Link>.
        </p>
      </footer>
    </main>
  );
}
