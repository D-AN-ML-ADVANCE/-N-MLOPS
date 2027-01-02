"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import RoomShifts, { isMappedRoom } from "@/app/admin/RoomShifts";
import { DepartmentLabel, PermissionPresets } from './PermissionPresets';
import { permissionHelp } from './permissionHelp';
import { useI18n } from "@/lib/i18n";
import { usePortalOperations } from "@/lib/PortalGuard";
import {
  checkInShift,
  createException,
  eligibleStaff,
  errorText,
  getAudit,
  getDirectory,
  handover,
  listRooms,
  listShifts,
  saveAssignment,
  sendRoomSignal,
  type Directory,
  type RoomInfo,
  type StaffAssignment,
} from "@/lib/rooms";

const panel =
  "space-y-4 rounded-2xl border border-border bg-surface p-4 text-sm text-ink";
const input =
  "block min-h-11 w-full min-w-0 rounded-xl border border-border bg-surface px-3";
const button =
  "focus-ring min-h-11 rounded-xl bg-blue-700 px-4 text-sm font-semibold text-white disabled:opacity-50";

const reasons: Record<string, string[]> = {
  NOT_ASSIGNED: ["Không được phân công", "Not assigned"],
  CAPABILITY_DENIED: ["Thiếu quyền", "Permission required"],
  NO_SHIFT: ["Chưa có ca", "No shift"],
  SHIFT_INACTIVE: ["Ngoài giờ trực", "Outside shift hours"],
  ROOM_INACTIVE: ["Phòng không hoạt động", "Room inactive"],
  CHECK_IN_REQUIRED: ["Cần nhận ca", "Check in first"],
  ALREADY_CLAIMED: ["Đã có người nhận ca", "Already claimed"],
};
function localDate(value: string | null, locale: string, timeZone?: string) {
  if (!value) return "–";
  return new Date(
    /(Z|[+-]\d\d:\d\d)$/.test(value) ? value : value + "Z",
  ).toLocaleString(locale, { dateStyle: "short", timeStyle: "short", timeZone });
}

function useResource<T>(load: () => Promise<T>) {
  const { t } = useI18n();
  const [data, setData] = useState<T>();
  const [error, setError] = useState("");
  const [version, bump] = useState(0);
  const refresh = useCallback(() => bump((v) => v + 1), []);
  useEffect(() => {
    let active = true;
    load().then(
      (value) => {
        if (active) {
          setData(value);
          setError("");
        }
      },
      (err) => {
        if (active) {
          setData(undefined);
          setError(errorText(err, t("hospital.errorLoad"), t));
        }
      },
    );
    return () => {
      active = false;
    };
  }, [load, version, t]);
  const status = error ? (
    <div role="alert">
      {error}{" "}
      <button className={button} onClick={refresh}>
        {t("common.retry")}
      </button>
    </div>
  ) : !data ? (
    <p role="status">{t("common.loading")}</p>
  ) : null;
  return { data, refresh, status };
}

function useAction(refresh: () => void) {
  const { t, locale } = useI18n();
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<React.ReactNode>();
  async function run(action: () => Promise<unknown>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setNotice(null);
    try {
      await action();
      setNotice(
        <p role="status">{locale === "vi" ? "Đã cập nhật" : "Updated"}</p>,
      );
    } catch (err) {
      setNotice(
        <p role="alert" className="text-danger">
          {errorText(err, t("hospital.errorSave"), t)}
        </p>,
      );
    } finally {
      lock.current = false;
      setBusy(false);
      refresh();
    }
  }
  return { run, busy, notice };
}

function StaffEditor({
  directory,
  refresh,
}: {
  directory: Directory;
  refresh: () => void;
}) {
  const { locale, t } = useI18n();
  const vi = locale === "vi";
  const [id, setId] = useState("");
  const staff = directory.staff.find((person) => person.id === Number(id));
  const { busy, notice, run } = useAction(refresh);
  return (
    <section className={panel}>
      <h2 className="font-bold">
        {vi ? "Phân công nhân sự" : "Staff assignments"}
      </h2>
      <label>
        {t("nav.staff")}
        <select
          className={input}
          disabled={busy}
          value={id}
          onChange={(e) => setId(e.target.value)}
        >
          <option value="">{vi ? "Chọn nhân viên" : "Select staff"}</option>
          {directory.staff.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} (#{s.id})
            </option>
          ))}
        </select>
      </label>
      {staff && (
        <Assignment
          key={staff.id + ":" + staff.revision}
          staff={staff}
          directory={directory}
          busy={busy}
          save={(payload) => run(() => saveAssignment(staff.id, payload))}
        />
      )}
      {notice}
    </section>
  );
}
function Assignment({
  staff,
  directory,
  busy,
  save,
}: {
  staff: StaffAssignment;
  directory: Directory;
  busy: boolean;
  save: (data: Omit<StaffAssignment, "name" | "id">) => void;
}) {
  const { locale, t } = useI18n();
  const vi = locale === "vi";
  const [dept, setDept] = useState(staff.department_id ?? 0);
  const [doctor, setDoctor] = useState(staff.doctor_id ?? 0);
  const [caps, setCaps] = useState(staff.capabilities);
  const invalid = !dept || (caps.includes('doctor') && !doctor);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (invalid) return;
    save({
      department_id: dept,
      doctor_id: doctor || null,
      capabilities: caps,
      revision: staff.revision,
    });
  }
  return (
    <form onSubmit={submit}>
      <fieldset className="space-y-3" disabled={busy}>
        <div className="grid gap-3 sm:grid-cols-2">
          <label>
            {t("common.department")}
            <select
              className={input}
              required
              value={dept || ""}
              onChange={(e) => {
                setDept(Number(e.target.value));
                setDoctor(0);
              }}
            >
              <option value="">{t("register.departmentPlaceholder")}</option>
              {directory.departments.map((d) => (
                <option key={d.id} value={d.id}>
                  <DepartmentLabel dept={d}/>
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("hospital.doctorName")}
            <select
              className={input}
              value={doctor}
              onChange={(e) => {
                setDoctor(Number(e.target.value));
                setCaps([...caps.filter(c=>c!=='doctor'), ...(e.target.value ? ['doctor'] : [])]);
              }}
            >
              <option value={0}>
                {vi ? "Không liên kết bác sĩ" : "No doctor link"}
              </option>
              {directory.doctors
                .filter((d) => d.department_id === dept)
                .map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} (#{d.id})
                  </option>
                ))}
            </select>
          </label>
        </div>
        <p>
          {vi
            ? "Liên kết hồ sơ sẽ cấp quyền bác sĩ. Bỏ liên kết để thu hồi quyền."
            : "Linking a profile grants doctor access. Unlink to revoke it."}
        </p>
        <PermissionPresets caps={caps} dept={dept} doctor={doctor} apply={next=>{
          if (!next.includes('doctor')) setDoctor(0);
          setCaps(next);
        }}/>
        <div className="flex flex-wrap gap-x-5">
          {Object.entries(permissionHelp[locale]).map(([cap, labels]) => (
            <label key={cap} className="flex min-h-11 items-center gap-2">
              <input
                type="checkbox"
                name="capability"
                value={cap}
                className="size-5"
                checked={caps.includes(cap)} disabled={cap==='doctor' && !!doctor}
                onChange={e=>setCaps(e.target.checked ? [...caps,cap] : caps.filter(c=>c!==cap))}
              />
              {labels[0]}
            </label>
          ))}
        </div>
        <button disabled={invalid} className={button}>{t("hospital.save")}</button>
      </fieldset>
    </form>
  );
}

const mine = () => listShifts(true);
const inventory = () => listShifts(false);
function Shifts({
  directory,
  rooms,
  userId,
  onUpdated,
}: {
  onUpdated?: () => void;
  directory?: Directory;
  rooms?: RoomInfo[];
  userId: number;
}) {
  const { locale, t } = useI18n();
  const vi = locale === "vi";
  const { data, refresh, status } = useResource(directory ? inventory : mine);
  const { run, busy, notice } = useAction(() => { refresh(); onUpdated?.(); });
  useEffect(() => {
    const sync = () => { if (!document.hidden && !busy) refresh(); };
    const timer = window.setInterval(sync, 10000);
    window.addEventListener('focus',sync);
    document.addEventListener('visibilitychange',sync);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus',sync);
      document.removeEventListener('visibilitychange',sync);
    };
  },[refresh,busy]);
  const name = (id: number) => directory?.staff.find((s) => s.id === id)?.name;
  return (
    <>
    {directory && <RoomShifts directory={directory} managed={data?.shifts} reloadManaged={refresh} onCreated={onUpdated}/>}
    <section id="duty-list" className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold">
          {directory
            ? t("roomShifts.heading")
            : vi
              ? "Ca của tôi"
              : "My shifts"}
        </h2>
        <button className={button} disabled={busy} onClick={refresh}>
          {t("common.refresh")}
        </button>
      </div>
      {notice}
      {status}
      {!directory && !data?.shifts.length && (
        <p>
          {vi
            ? "Nếu thiếu ca hoặc quyền, liên hệ quản lý bệnh viện."
            : "Contact your hospital manager for missing shifts or permissions."}
        </p>
      )}
      {data?.shifts.length === 0 && (
        <p>{vi ? "Chưa có ca trực" : "No shifts"}</p>
      )}
      {data?.shifts.map((s) => (
        <article id={'duty-'+s.id} tabIndex={-1} className="space-y-2 scroll-mt-16 rounded-xl border border-border p-3 focus:ring-2 focus:ring-emerald-500" key={s.id}>
          <h3 className="font-bold">
            #{s.id} · {s.room_code} · {s.room_name}
          </h3>
          <p>
            {localDate(s.open_at, locale, "Asia/Ho_Chi_Minh")} – {localDate(s.close_at, locale, "Asia/Ho_Chi_Minh")} ICT ·{" "}
            {s.checked_in_by && s.checked_in_by === s.assigned_user_id ? t("twin.checkInYes") : t("twin.checkInNo")}
          </p>
          {!s.accepts_new && (
            <p className="font-semibold text-amber-800">
              {vi ? "Dừng nhận lượt mới" : "New intake paused"}
            </p>
          )}
          {s.pending_user_id != null && (
            <p>
              {vi ? "Chờ nhận bàn giao" : "Awaiting handover"}{" "}
              {name(s.pending_user_id)} #{s.pending_user_id}
            </p>
          )}
          {directory ? (
            <>
              <p>
                {s.pending_user_id && !s.assigned_user_id ? (vi ? 'Đã gửi yêu cầu. Người nhận vào Ca của tôi → Nhận ca để mở nhận lượt.' : 'Request sent. The recipient must check in under My shifts to open intake.') : s.assigned_user_id ? (
                  <>
                    {name(s.assigned_user_id) ?? s.staff_name} #
                    {s.assigned_user_id}
                  </>
                ) : vi ? (
                  "Chưa phân công"
                ) : (
                  "Unassigned"
                )}
              </p>
              <form
                className="flex flex-wrap gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  const target = new FormData(event.currentTarget).get(
                    "successor",
                  );
                  void run(() => handover(s.id, Number(target) || null));
                }}
              >
                <select
                  key={[s.id,s.pending_user_id,s.assigned_user_id].join(':')}
                  className={input}
                  name="successor"
                  required
                  aria-label={t("roomShifts.staffOnDuty")}
                  defaultValue=""
                >
                  <option value="">
                    {vi ? "Chọn người nhận bàn giao" : "Choose successor"}
                  </option>
                  <option value="0">
                    {vi
                      ? "Tạm dừng, chưa có người thay"
                      : "Pause without replacement"}
                  </option>
                  {eligibleStaff(
                    directory,
                    rooms?.find((r) => r.id === s.room_id)?.department_code,
                  )
                    .filter((p) => p.id !== s.assigned_user_id && p.id !== s.pending_user_id)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} (#{p.id})
                      </option>
                    ))}
                </select>
                <button className={button} disabled={busy}>
                  {vi
                    ? "Bàn giao và dừng nhận mới"
                    : "Hand over and pause intake"}
                </button>
              </form>
            </>
          ) : (
            <div className="flex flex-wrap gap-4">
              {s.pending_user_id === userId && <p className="w-full font-bold text-success">{vi ? 'Quản lý đã bàn giao. Nhấn Nhận ca để mở nhận bệnh nhân.' : 'Handover pending. Check in to open intake.'}</p>}
              {(["check_in", "signal"] as const).map((key) => {
                const action = s.actions[key];
                const check = key === "check_in";
                if (check && s.checked_in_by === userId) return null;
                if (!check && s.pending_user_id === userId) return null;
                return (
                  <div key={key}>
                    <button
                      className={button}
                      disabled={busy || !action.allowed}
                      onClick={() =>
                        void run(() =>
                          check
                            ? checkInShift(s.id)
                            : sendRoomSignal(s.room_id),
                        )
                      }
                    >
                      {check
                        ? vi
                          ? "Nhận ca"
                          : "Check in"
                        : vi
                          ? "Gửi tín hiệu"
                          : "Send signal"}
                    </button>
                    {!action.allowed && (
                      <p>
                        {reasons[action.reason_code]?.[vi ? 0 : 1] ??
                          action.reason_code}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </article>
      ))}
    </section>
    </>
  );
}

function ExceptionForm({
  directory,
  rooms,
  refresh,
}: {
  directory: Directory;
  rooms: RoomInfo[];
  refresh: () => void;
}) {
  const { locale, t } = useI18n();
  const vi = locale === "vi";
  const [room, setRoom] = useState("");
  const candidates = eligibleStaff(
    directory,
    rooms.find((r) => r.id === Number(room))?.department_code,
  );
  const { busy, notice, run } = useAction(refresh);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const pin = form.elements.namedItem("admin_pin") as HTMLInputElement;
    pin.value = "";
    void run(async () => {
      const start = Date.parse(String(data.get("open_at")) + "+07:00"),
        end = Date.parse(String(data.get("close_at")) + "+07:00");
      const reason = String(data.get("reason")).trim();
      const now = Date.now();
      if (
        reason.length < 10 ||
        start < now - 300000 ||
        start > now + 86400000 ||
        end <= Math.max(now, start) ||
        end - start > 43200000
      )
        throw new Error(
          vi
            ? "Kiểm tra thời gian và lý do."
            : "Check the shift times and reason.",
        );
      await createException({
        admin_pin: String(data.get("admin_pin")),
        reason,
        room_id: Number(room),
        assigned_user_id: Number(data.get("assigned_user_id")),
        open_at: new Date(start).toISOString(),
        close_at: new Date(end).toISOString(),
      });
      form.reset();
      setRoom("");
    });
  }
  return (
    <details className={panel}>
      <summary className="cursor-pointer font-bold">
        {vi
          ? "Ngoại lệ: tạo một ca khẩn cấp"
          : "Exception: create one emergency shift"}
      </summary>
      <p>
        {vi
          ? "Ca bắt đầu trong 24 giờ tới, tối đa 12 giờ. Hành động được ghi nhật ký và báo cho quản lý."
          : "Start within 24 hours, up to 12 hours long. This action is logged and reported to management."}
      </p>
      <form autoComplete="off" onSubmit={submit}>
        <fieldset disabled={busy} className="grid min-w-0 gap-4 sm:grid-cols-2">
          <label>
            {t("hospital.room")}
            <select
              className={input}
              required
              value={room}
              onChange={(e) => setRoom(e.target.value)}
            >
              <option value="">–</option>
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.code} · {r.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("roomShifts.staffOnDuty")}
            <select
              key={room}
              name="assigned_user_id"
              required
              className={input}
            >
              <option value="">
                {room && !candidates.length
                  ? vi
                    ? "Không có nhân viên đủ quyền"
                    : "No eligible staff"
                  : "–"}
              </option>
              {candidates.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} (#{s.id})
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("roomShifts.opensAt")} (ICT UTC+7)
            <input
              className={input}
              required
              type="datetime-local"
              name="open_at"
            />
          </label>
          <label>
            {t("roomShifts.closesAt")} (ICT UTC+7)
            <input
              className={input}
              required
              type="datetime-local"
              name="close_at"
            />
          </label>
          <label>
            {vi ? "Lý do (10–250 ký tự)" : "Reason (10–250 characters)"}
            <input
              className={input}
              name="reason"
              required
              minLength={10}
              maxLength={250}
            />
          </label>
          <label>
            {vi ? "PIN quản trị" : "Admin PIN"}
            <input
              className={input}
              type="password"
              autoComplete="off"
              name="admin_pin"
              required
              inputMode="numeric"
              pattern="[0-9]{4,8}"
              maxLength={8}
            />
          </label>
          <button className={button}>
            {vi ? "Xác nhận tạo ca ngoại lệ" : "Confirm exceptional shift"}
          </button>
        </fieldset>
      </form>
      {notice}
    </details>
  );
}
function Management({ admin, userId }: { admin: boolean; userId: number }) {
  const { locale, t } = useI18n();
  const vi = locale === "vi";
  const directory = useResource(getDirectory);
  const rooms = useResource(listRooms);
  const [filters, setFilters] = useState("");
  const [pages, setPages] = useState<number[]>([]);
  const cursor = pages.at(-1);
  const loadAudit = useCallback(() => {
    const params = new URLSearchParams(filters);
    if (cursor) params.set("before", String(cursor));
    return getAudit(params.toString());
  }, [filters, cursor]);
  const audit = useResource(loadAudit);
  function searchAudit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams();
    new FormData(event.currentTarget).forEach((value, key) => {
      if (typeof value === 'string' && value.trim()) params.set(key,
        key === 'since' || key === 'until' ? new Date(value).toISOString() : value.trim());
    });
    setPages([]);
    setFilters(params.toString());
    audit.refresh();
  }
  const [version, bump] = useState(0);
  const refresh = () => {
    directory.refresh();
    rooms.refresh();
    audit.refresh();
    bump((v) => v + 1);
  };
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">{t("rooms.title")}</h2>
        <button className={button} onClick={refresh}>
          {t("common.refresh")}
        </button>
      </div>
      {directory.status}
      {rooms.status}
      {directory.data && !admin && (
        <>
          <StaffEditor directory={directory.data} refresh={directory.refresh} />
          <Shifts onUpdated={rooms.refresh}
            key={version}
            directory={directory.data}
            rooms={rooms.data}
            userId={userId}
          />
        </>
      )}
      {rooms.data && (
        <section className={panel}>
          <h3 className="font-bold">
            {vi ? "Phòng và dịch vụ" : "Rooms and services"}
          </h3>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {rooms.data.filter(isMappedRoom).map((r) => (
              <li key={r.id} className="min-w-0 rounded-xl border border-border bg-canvas p-3">
                <strong className="text-blue-800">{r.code} · {r.name}</strong>
                <p className="mt-1 text-xs font-semibold text-ink-subtle">{r.department_code}</p>
                <p className="mt-2">{r.services.map((s) => s.service_code).join(", ")}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
      {admin && directory.data && rooms.data && (
        <ExceptionForm
          directory={directory.data}
          rooms={rooms.data.filter(isMappedRoom)}
          refresh={audit.refresh}
        />
      )}
      <section className={panel}>
        <h3 className="font-bold">
          {admin
            ? vi
              ? "Nhật ký vận hành"
              : "Operations audit"
            : vi
              ? "Thông báo ca ngoại lệ"
              : "Emergency shift notices"}
        </h3>
        <form className="grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-5 [&>label]:min-w-0 [&_input]:mt-1" onSubmit={searchAudit}>
          <label>{vi ? "Tìm nhật ký" : "Search log"}<input className={input} name="search" maxLength={100} /></label>
          <label>{vi ? "ID nhân viên" : "Actor ID"}<input className={input} name="actor" type="number" min={1} max={2147483647} /></label>
          <label>{vi ? "Từ (giờ máy)" : "From (local)"}<input className={input} name="since" type="datetime-local" /></label>
          <label>{vi ? "Đến trước (giờ máy)" : "Until (local)"}<input className={input} name="until" type="datetime-local" /></label>
          <button className={button}>{vi ? "Lọc" : "Filter"}</button>
        </form>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className={button} disabled={!pages.length} onClick={() => setPages(pages.slice(0,-1))}>{vi ? "Trang trước" : "Previous"}</button>
          <span>{pages.length+1}</span>
          <button type="button" className={button} disabled={audit.data?.length !== 100 || (cursor != null && audit.data[99].id >= cursor)}
            onClick={() => { if (audit.data?.length === 100) setPages([...pages, audit.data[99].id]); }}>{vi ? "Cũ hơn" : "Older"}</button>
        </div>
        {audit.status}
        {audit.data?.length === 0 && (
          <p>{vi ? "Chưa có bản ghi" : "No records"}</p>
        )}
        {audit.data?.map((entry) => (
          <p key={entry.id} className="break-words border-t border-border pt-2">
            {localDate(entry.created_at, locale)} · #{entry.actor_id} ·{" "}
            {entry.action} · {entry.target} · {entry.reason}
          </p>
        ))}
      </section>
    </>
  );
}
function Preparation() {
  const { locale } = useI18n();
  const directory = useResource(getDirectory);
  return <section className={panel}>
    <p role="status">{locale === 'vi' ? 'Chuẩn bị phân quyền: chưa áp dụng giới hạn mới.' : 'Preparing staff assignments. New restrictions are not yet enforced.'}</p>
    {directory.status}
    {directory.data && <StaffEditor directory={directory.data} refresh={directory.refresh} />}
  </section>;
}

export default function OperationsDesk({onDutyChange}: {onDutyChange?:()=>void} = {}) {
  const ops = usePortalOperations();
  if (ops?.preparing && ops.role === 'hospital') return <Preparation />;
  if (!ops?.enabled) return null;
  return (
    <div className="mx-auto my-4 w-full max-w-7xl space-y-4 text-ink [overflow-wrap:anywhere]">
      {ops.role === "staff" ? (
        <Shifts key={ops.user_id} userId={ops.user_id} onUpdated={onDutyChange} />
      ) : (
        <Management admin={ops.role === "admin"} userId={ops.user_id} />
      )}
    </div>
  );
}
