import { useRef, type ReactNode } from "react";
import { ListFilter, X } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { LIST_SORTS, sortLabel, type ListSort } from "@/lib/clinic-shared";

function dialog() {
  return document.querySelector<HTMLDialogElement>("#clinic-room-list");
}

export function openDirectory() {
  const el = dialog();
  if (!el || el.open) return;
  el.showModal();
  const row = el.querySelector<HTMLElement>('[aria-current="true"]');
  row?.scrollIntoView({ block: "nearest" });
}

export function DirectoryButton() {
  const { t } = useI18n();
  return <button type="button" aria-haspopup="dialog" aria-controls="clinic-room-list" onClick={openDirectory}
    className="focus-ring inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-border-strong bg-surface px-2.5 text-sm font-bold text-info hover:bg-canvas">
    <ListFilter size={18} aria-hidden />{t("clinic.roomListTitle")}
  </button>;
}

export default function RoomDirectory({ children, query, setQuery, count, filtering, clearFilters, categorySelect, listSort, setListSort, openOnly, setOpenOnly }: {
  children: ReactNode; query: string; setQuery: (q: string) => void; count: number;
  filtering: boolean; clearFilters: () => void; categorySelect: ReactNode;
  listSort: ListSort; setListSort: (s: ListSort) => void; openOnly: boolean; setOpenOnly: (v: boolean) => void;
}) {
  const { t, locale } = useI18n();
  const hint = { vi: "Tên hoặc mã phòng", en: "Room or code", fr: "Salle ou code", es: "Sala o código", hi: "कमरा या कोड", zh: "房间或编号" }[locale];
  const search = useRef<HTMLInputElement>(null);
  function reset() {
    clearFilters();
    search.current?.focus();
  }
  return <dialog id="clinic-room-list" aria-labelledby="directory-heading" onKeyDown={e => e.stopPropagation()}
    className="fixed inset-0 m-auto h-[min(92dvh,820px)] max-h-[100dvh] w-[min(96vw,1120px)] max-w-full overflow-hidden rounded-2xl border border-border bg-surface p-0 text-ink shadow-xl backdrop:bg-slate-950/55 max-sm:h-dvh max-sm:w-screen max-sm:rounded-none">
    <style>{'html:has(#clinic-room-list[open]){overflow:hidden}'}</style>
    <div className="flex h-full flex-col overflow-y-auto overscroll-contain">
      <div className="sticky top-0 z-10 flex min-h-14 shrink-0 items-center gap-2 border-b border-border bg-surface px-3">
        <h2 id="directory-heading" className="flex-1 text-base font-extrabold">{t("clinic.roomListTitle")} <span role="status" className="inline-flex min-w-8 justify-center rounded-full bg-info-surface px-2 py-1 text-sm text-info tabular-nums">{count}</span></h2>
        {filtering && <button type="button" onClick={reset} className="min-h-11 text-xs font-bold text-info underline">{t("clinic.viewAll")}</button>}
        <button type="button" aria-label={t("doctor.closeBanner")} className="focus-ring grid size-11 place-items-center rounded-xl hover:bg-canvas" onClick={() => dialog()?.close()}><X size={20} /></button>
      </div>
      <div className="grid grid-cols-2 gap-2 border-b border-border bg-canvas p-2 md:grid-cols-[2fr_1fr_1fr_auto] [&>select]:min-h-11 [&>select]:min-w-0 [&>select]:rounded-lg [&>select]:border [&>select]:border-border-strong [&>select]:bg-surface [&>select]:px-2 [&>select]:text-sm">
        <input type="search" ref={search} value={query} maxLength={80} aria-label={t("clinic.searchLabel")} placeholder={hint}
          className="min-h-11 min-w-0 rounded-lg border border-border-strong bg-surface px-3 text-base max-md:col-start-1 max-md:col-end-3 max-md:row-start-1 max-md:mr-28"
          onChange={e => setQuery(e.target.value)} onKeyDown={e => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              // Closing restores focus to the opener. Do not activate it with this same Enter.
              e.preventDefault();
              dialog()?.querySelector<HTMLButtonElement>("li button")?.click();
            }
          }} />
        {categorySelect}
        <select id="clinic-room-sort" aria-label={t("clinic.listSort")} value={listSort} onChange={e => setListSort(e.target.value as ListSort)}>
          {LIST_SORTS.map(opt => <option key={opt.value} value={opt.value}>{sortLabel(opt.value, t)}</option>)}
        </select>
        <label className="flex min-h-11 items-center gap-2 px-2 text-sm font-semibold max-md:col-start-2 max-md:col-end-3 max-md:row-start-1 max-md:w-28 max-md:justify-self-end max-md:text-xs"><input type="checkbox" checked={openOnly} onChange={e => setOpenOnly(e.target.checked)} />{t("clinic.openNow")}</label>
      </div>
      {count ? children : <div className="p-5 text-center text-sm text-ink-muted">{t(openOnly ? "clinic.emptyOpen" : "clinic.emptySearch")}<button type="button" className="mx-auto mt-3 block min-h-11 rounded-xl bg-primary px-4 font-bold text-white" onClick={reset}>{t("clinic.showAllRooms")}</button></div>}
    </div>
  </dialog>;
}
