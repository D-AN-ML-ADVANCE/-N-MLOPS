"use client";

import { useState } from "react";
import { Backpack, Lock, Unlock } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import type { FurnitureObject } from "./clinic3d/furnitureSpec";

const labels = {
  en: ["Personal locker · Simulation", "Empty", "Virtual backpack inside", "Open", "Locked", "Store backpack", "Retrieve backpack", "Lock", "Unlock"],
  vi: ["Tủ đồ cá nhân · Mô phỏng", "Tủ trống", "Có ba lô ảo trong tủ", "Đang mở", "Đã khóa", "Cất ba lô", "Lấy ba lô", "Khóa tủ", "Mở khóa"],
  es: ["Casillero personal · Simulación", "Vacío", "Mochila virtual dentro", "Abierto", "Bloqueado", "Guardar mochila", "Recoger mochila", "Bloquear", "Desbloquear"],
  fr: ["Casier personnel · Simulation", "Vide", "Sac à dos virtuel à l’intérieur", "Ouvert", "Verrouillé", "Déposer le sac", "Récupérer le sac", "Verrouiller", "Déverrouiller"],
  zh: ["个人储物柜 · 模拟", "空柜", "已存入虚拟背包", "已打开", "已上锁", "存入背包", "取出背包", "上锁", "解锁"],
  hi: ["निजी लॉकर · सिमुलेशन", "खाली", "वर्चुअल बैग अंदर है", "खुला है", "लॉक है", "बैग रखें", "बैग निकालें", "लॉक करें", "अनलॉक करें"],
} as const;

export default function Locker({ item }: { item: FurnitureObject }) {
  const { kind, roomId, station, cx, cz, y0 } = item;
  if (!["bedside_table", "personal_locker"].includes(kind)) return null;
  const storageKey = `clinic2d:locker:${JSON.stringify([roomId, kind, station, cx, cz, y0])}`;
  return <Cabinet key={storageKey} storageKey={storageKey} />;
}

type State = { stored: boolean; locked: boolean };

function readCabinet(key: string): State {
  try {
    const data = JSON.parse(sessionStorage.getItem(key) ?? "null");
    return { stored: data?.stored === true, locked: data?.locked === true };
  } catch {
    return { stored: false, locked: false };
  }
}

function Cabinet({ storageKey }: { storageKey: string }) {
  const { locale } = useI18n();
  const [title, empty, inside, open, secured, store, retrieve, lock, unlock] = labels[locale];
  const [{ stored, locked }, setState] = useState(() => readCabinet(storageKey));

  function update(next: State) {
    setState(next);
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // Keep the simulation usable when browser storage is unavailable.
    }
  }

  return (
    <section className="grid gap-3 text-center">
      <h3 className="font-bold">{title}</h3>
      <div aria-hidden="true" className="relative mx-auto grid h-32 w-24 place-items-center rounded-lg border-4 border-teal-700 bg-slate-800 shadow-inner" style={{ perspective: 400 }}>
        {stored && <Backpack size={54} className="text-amber-300" />}
        <div className="absolute inset-0 grid origin-left content-center justify-items-end gap-4 rounded bg-teal-600 pr-2 text-white shadow motion-safe:transition-transform motion-safe:duration-300"
          style={{ transform: `rotateY(${locked ? 0 : -106}deg)` }}>
          <span className="h-2 w-10 justify-self-center border-y-2 border-teal-900" />
          <Lock size={18} />
        </div>
      </div>
      <p role="status" className="text-sm">{locked ? secured : open} · {stored ? inside : empty}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <button type="button" data-locker-action={stored ? "retrieve" : "store"} disabled={locked}
          className="min-h-11 rounded-xl bg-teal-700 px-4 font-bold text-white disabled:opacity-50"
          onClick={() => update({ stored: !stored, locked })}>
          {stored ? retrieve : store}
        </button>
        <button type="button" data-locker-action={locked ? "unlock" : "lock"}
          className="flex min-h-11 items-center gap-2 rounded-xl border border-border px-4 font-bold"
          onClick={() => update({ stored, locked: !locked })}>
          {locked ? <Unlock aria-hidden size={16} /> : <Lock aria-hidden size={16} />}
          {locked ? unlock : lock}
        </button>
      </div>
    </section>
  );
}
