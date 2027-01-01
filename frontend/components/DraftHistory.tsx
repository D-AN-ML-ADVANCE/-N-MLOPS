"use client";

import { useState } from 'react';
import { Undo2, Redo2 } from 'lucide-react';
import { useI18n } from '@/lib/i18n';

// Local, bounded, unsaved changes only. Never pass credentials or network actions.
export function useDraftHistory<T>(initial: T) {
  const fresh = (value: T) => ({ value, past: [] as T[], future: [] as T[], field: '', at: 0 });
  const [state, set] = useState(() => fresh(initial));
  function change(value: T, field = '') {
    const at = Date.now();
    set(s => {
      const typing = field && field === s.field && at - s.at < 900;
      return { ...fresh(value), past: typing ? s.past : [...s.past.slice(-29), s.value], field, at };
    });
  }
  return {
    value: state.value, change, reset: (value: T) => set(fresh(value)),
    controls: {
      undo: state.past.length ? () => set(s => s.past.length ? {
        ...fresh(s.past[s.past.length - 1]), past: s.past.slice(0,-1), future: [s.value, ...s.future],
      } : s) : undefined,
      redo: state.future.length ? () => set(s => s.future.length ? {
        ...fresh(s.future[0]), past: [...s.past, s.value], future: s.future.slice(1),
      } : s) : undefined,
    },
  };
}

const labels = {
  vi: ['Hoàn tác', 'Làm lại'], en: ['Undo', 'Redo'], fr: ['Annuler la modification', 'Rétablir'],
  es: ['Deshacer', 'Rehacer'], hi: ['पूर्ववत करें', 'फिर करें'], zh: ['撤销', '重做'],
};
export function DraftButtons({ undo, redo, busy }: { undo?: () => void; redo?: () => void; busy?: boolean }) {
  const { locale } = useI18n();
  const style = 'focus-ring inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-border bg-surface px-3 text-sm font-semibold text-ink enabled:hover:bg-info-surface disabled:opacity-50';
  return <div className="flex flex-wrap gap-2">
    <button type="button" className={style} disabled={busy || !undo} onClick={undo}><Undo2 size={16} aria-hidden />{labels[locale][0]}</button>
    <button type="button" className={style} disabled={busy || !redo} onClick={redo}><Redo2 size={16} aria-hidden />{labels[locale][1]}</button>
  </div>;
}
