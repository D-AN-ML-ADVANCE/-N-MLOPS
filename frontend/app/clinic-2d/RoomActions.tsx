import Link from "next/link";
import { MapTicketButton } from "./MapTicketLookup";
import { usePatientSession } from "@/lib/auth";
import { Check, Link2, Route } from "lucide-react";
import type { ClinicRoom } from "@/lib/clinic2d-data";
import { roomNameFor, textFor } from "@/lib/clinic2d-i18n";
import { DEPARTMENT_KEYS, useI18n } from "@/lib/i18n";
import { clinicDepartment } from "@/lib/clinic-shared";

const control = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-border-strong bg-surface px-2 py-2 text-center text-sm font-bold leading-snug text-slate-700 hover:bg-canvas focus-visible:ring-2 focus-visible:ring-emerald-600";

type Props = {
  room: ClinicRoom;
  view: "2D" | "3D";
  activeVisit?: number;
  showRoute: boolean;
  copied: boolean;
  onToggleRoute: () => void;
  onCopy: () => void;
  onReception: () => void;
  onSwitchMap: () => void;
};

export default function RoomActions({ room, view, activeVisit, showRoute, copied, onToggleRoute, onCopy, onReception, onSwitchMap }: Props) {
  const { t, locale } = useI18n();
  const patient = usePatientSession();
  const code = clinicDepartment.get(room.id);
  const emergency = room.category === "capcuu";
  const otherMap = view === "3D" ? "/clinic-2d/classic" : "/clinic-2d";
  const CopyIcon = copied ? Check : Link2;

  return (
    <div className="mt-4 space-y-2 text-sm">
      {!room.open ? (
        <p id="clinic-closed-note" role="note" className="rounded-xl bg-amber-50 p-3 text-amber-900">
          {t("clinic.2dClosedNotice", { hours: textFor(room.hours, locale) })}
        </p>
      ) : code && activeVisit ? (
        view === "3D" ? <MapTicketButton className={control} /> :
        <Link prefetch={false} href={`/queue/${activeVisit}`} className={control}>{t("nav.checkToken")}</Link>
      ) : code ? (
        <>
          <p id="clinic-token-note">{t("clinic.tokenScope")}</p>
          <Link href={`/${patient ? "register" : "verify"}?department=${code}`} aria-describedby="clinic-token-note" className="flex min-h-11 items-center justify-center rounded-xl bg-primary px-3 py-2 text-center font-bold text-white hover:bg-primary-hover focus-visible:ring-2">
            {t("clinic.departmentToken", { department: t(DEPARTMENT_KEYS[code]) })}
          </Link>
        </>
      ) : (
        <div id="clinic-no-register-note" className="rounded-xl bg-canvas px-3 py-2">
          <p>{t(room.id === "p404" ? "clinic.gateHelp" : room.id === "p203" ? "clinic.deskHelp" : room.id === "p303" ? "clinic.waitHelp" : "clinic.staffHelp")}</p>
          {!emergency && room.id !== "p203" && (
            <button type="button" className="min-h-11 font-bold text-blue-700 underline" onClick={onReception}>
              {t("clinic.2dReceptionNote")}
            </button>
          )}
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={onToggleRoute} aria-pressed={showRoute} className={`${control} aria-pressed:border-slate-700 aria-pressed:bg-slate-700 aria-pressed:text-white`}>
          <Route className="h-4 w-4 shrink-0" aria-hidden="true" />
          {showRoute ? t("clinic.hideRoute") : emergency ? t("clinic.routeFromAmbulance") : t("clinic.routeFromGate")}
        </button>
        <Link href={`${otherMap}?room=${room.id}`} onNavigate={onSwitchMap} prefetch={false} className={control}>
          {view === "3D" ? t("clinic.map2dLabel") : t("clinic.map3dLabel")}
        </Link>
        <Link href="/opds" className={control}>{t("clinic.opdQueue")}</Link>
        <button type="button" onClick={onCopy} className={control} title={t("clinic.copyLinkTitle", { code: room.code, name: roomNameFor(room, locale) })}>
          <CopyIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span aria-live="polite">{copied ? t("clinic.linkCopied") : t("clinic.copyLink")}</span>
        </button>
      </div>
    </div>
  );
}
