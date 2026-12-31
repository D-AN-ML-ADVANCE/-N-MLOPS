"use client";

import { HOSPITAL_TIME_ZONE } from "@/lib/format";
import { useEffect, useState } from "react";
import { portalFetch } from "@/lib/auth";
import {
  Activity,
  CalendarClock,
  ChartColumn,
  Cpu,
  History,
  RefreshCw,
} from "lucide-react";

type Staff = { job?: string; id: number; name: string; code: string };
type Duty = {
  accepted: string | null;
  blocked: string[];
  id: number;
  employee: number;
  job: string;
  department: string;
};
type Shift = {
  covered: string[];
  issues: string[];
  id: number;
  room: string;
  start: string;
  end: string;
  current: boolean;
  checked: boolean;
  accepting: boolean;
  version: number;
  waiting: number;
  oldest: number;
  overloaded: boolean;
  departments: string[];
  duties: Duty[];
};
type Board = {
  activity: { total: number; denied: number };
  unstaffed: { room: string; waiting: number }[];
  staff: Staff[];
  jobs: Record<string, string>;
  functions: Record<string, Record<string, string>>;
  departments: string[];
  shifts: Shift[];
  report: {
    department: string;
    visits: number;
    completed: number;
    absent: number;
    samples: number;
    average: number | null;
    p90: number | null;
  }[];
  audit: {
    at: string;
    actor: string;
    action: string;
    target: string;
    outcome: string;
  }[];
  models: {
    active: number;
    monitoring: { samples: number; mae: number | null; alert: boolean } | null;
    forecasts: Record<string, number>;
    versions: {
      id: number;
      date: string;
      samples: number;
      mae: number;
      rmse: number;
      baseline: number;
    }[];
  };
};
type Change = { path: string; label: string; payload: Record<string, unknown> };
const tabs = [
  ["Ca & nhân sự", CalendarClock],
  ["Tải phòng", Activity],
  ["Báo cáo", ChartColumn],
  ["Nhật ký", History],
  ["Mô hình", Cpu],
] as const;
const input =
  "min-h-11 max-w-full rounded-xl border border-border bg-surface px-3 text-sm text-ink";
const button =
  "min-h-11 rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50";
const date = (iso: string) =>
  new Date(iso).toLocaleString("vi-VN", {
    timeZone: HOSPITAL_TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
const minutes = (value: number | null) =>
  value === null ? "—" : value + " phút";

async function read(days: number, signal?: AbortSignal): Promise<Board> {
  const res = await portalFetch("/operations/board?days=" + days, {
    cache: "no-store",
    signal,
  });
  if (!res.ok) throw Error("Không tải được dữ liệu vận hành.");
  return res.json();
}

function Roster({
  shift,
  board,
  ask,
}: {
  shift: Shift;
  board: Board;
  ask: (change: Change) => void;
}) {
  const [replace, setReplace] = useState(0);
  const [editing, setEditing] = useState(false);
  const [job, setJob] = useState("doctor");
  const old = shift.duties.find((d) => d.id === replace);
  const title = old?.job ?? job;
  const codes = ["doctor", "nurse"].includes(title)
    ? shift.departments
    : [...new Set([...board.departments, ...shift.departments])];
  const name = (id: number) =>
    board.staff.find((s) => s.id === id)?.name ?? "Tài khoản đã khóa";
  return (
    <div className="space-y-3">
      {shift.duties.map((d) => (
        <div
          key={d.id}
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-blue-50 px-4 py-2 text-blue-950"
        >
          <span>
            {name(d.employee)} · {board.jobs[d.job]} · {d.department} ·{" "}
            {d.accepted ? "Nhận lúc " + date(d.accepted) : "Chưa nhận ca"}
          </span>
          <button
            type="button"
            className="min-h-11 font-semibold underline"
            onClick={() => {
              setEditing(false);
              setReplace(d.id);
            }}
          >
            Bàn giao
          </button>
          <button
            type="button"
            className="min-h-11 font-semibold underline"
            onClick={() => {
              setEditing(true);
              setReplace(d.id);
            }}
          >
            Sửa quyền
          </button>
          <button
            type="button"
            className="min-h-11 font-semibold text-red-800 underline"
            onClick={() =>
              ask({
                path: "end",
                label:
                  "Thu hồi phân công " + name(d.employee) + " · " + shift.room,
                payload: { duty: d.id },
              })
            }
          >
            Thu hồi
          </button>
        </div>
      ))}
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          const employee =
            editing && old ? old.employee : Number(data.get("employee"));
          const blocked = Object.keys(board.functions[title]).filter(
            (key) => !data.getAll("allowed").includes(key),
          );
          const department = old?.department ?? String(data.get("department"));
          ask({
            path: "roster",
            label:
              (editing
                ? "Đổi quyền cho "
                : old
                  ? "Bàn giao từ " + name(old.employee) + " cho "
                  : "Phân công ") +
              name(employee) +
              " · " +
              board.jobs[title] +
              " · " +
              department +
              " · " +
              shift.room,
            payload: {
              shift: shift.id,
              employee,
              job: title,
              department,
              replace: old?.id ?? null,
              blocked,
            },
          });
        }}
      >
        <label className="grid gap-1">
          Nhân viên
          <select
            className={input}
            name="employee"
            key={title + replace + editing}
            disabled={editing}
            required
            defaultValue={editing ? old?.employee : ""}
          >
            <option value="">Chọn tài khoản</option>
            {board.staff
              .filter(
                (s) =>
                  (!s.job || s.job === title) &&
                  (editing || s.id !== old?.employee),
              )
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} · {s.code} {!s.job && "(chưa gán chức danh)"}
                </option>
              ))}
          </select>
        </label>
        <label className="grid gap-1">
          Chức danh
          <select
            className={input}
            value={title}
            disabled={!!old}
            onChange={(e) => setJob(e.target.value)}
          >
            {Object.entries(board.jobs).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1">
          Khoa
          <select
            className={input}
            name="department"
            required
            disabled={!!old}
            key={title + replace}
          >
            {(old ? [old.department] : codes).map((code) => (
              <option key={code}>{code}</option>
            ))}
          </select>
        </label>
        <fieldset
          key={title + replace + editing}
          className="basis-full rounded-xl border border-border px-4 py-2"
        >
          <legend className="px-2 font-semibold">
            Quyền thao tác · {board.jobs[title]}
          </legend>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3">
            {Object.entries(board.functions[title]).map(([key, text]) => (
              <label key={key} className="flex min-h-11 items-center gap-2">
                <input
                  className="size-4"
                  type="checkbox"
                  name="allowed"
                  value={key}
                  defaultChecked={!old?.blocked.includes(key)}
                />
                {text}
              </label>
            ))}
          </div>
          <p className="text-xs text-ink-muted">
            Quyền xem theo chức danh vẫn áp dụng trong phạm vi ca. Tài khoản cũ
            chưa có chức danh sẽ được gắn chức danh ở lần phân công đầu tiên.
          </p>
        </fieldset>
        <button className={button} disabled={!codes.length}>
          {editing ? "Lưu quyền" : old ? "Đổi người trực" : "Phân công"}
        </button>
        {old && (
          <button
            type="button"
            className={input}
            onClick={() => {
              setReplace(0);
              setEditing(false);
            }}
          >
            Hủy thay đổi
          </button>
        )}
      </form>
      <p className="text-xs text-ink-muted">
        Ca quyết định quyền nghiệp vụ. Bàn giao thay người trực ngay, giữ nguyên
        hàng đợi của phòng. Quyền bản đồ được cấp riêng ở Tài khoản.
      </p>
    </div>
  );
}

export default function Operations() {
  const [tab, setTab] = useState(0);
  const [board, setBoard] = useState<Board | null>(null);
  const [days, setDays] = useState(7);
  const [revision, setRevision] = useState(0);
  const [change, ask] = useState<Change | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [filter, setFilter] = useState("");
  const [shiftId, choose] = useState(0);
  const [stale, setStale] = useState(false);
  useEffect(() => {
    const control = new AbortController();
    let pending = false;
    let fullAt = 0;
    async function reload() {
      if (pending || document.hidden) return;
      pending = true;
      try {
        if (Date.now() >= fullAt) {
          const b = await read(days, control.signal);
          if (control.signal.aborted) return;
          setBoard(b);
          choose(
            (prev) =>
              prev ||
              Number(new URLSearchParams(window.location.search).get("shift")),
          );
          fullAt = Date.now() + 30000;
        } else {
          const res = await portalFetch("/operations/live", {
            signal: control.signal,
            cache: "no-store",
          });
          if (!res.ok) throw Error();
          const live: Pick<
            Board,
            "shifts" | "staff" | "departments" | "unstaffed"
          > = await res.json();
          if (control.signal.aborted) return;
          setBoard((old) => old && { ...old, ...live });
        }
        setStale(false);
      } catch {
        if (!control.signal.aborted) {
          setStale(true);
          fullAt = 0;
        }
      } finally {
        pending = false;
      }
    }
    function force() {
      setRevision((v) => v + 1);
    }
    void reload();
    const timer = setInterval(reload, 2000);
    document.addEventListener("visibilitychange", reload);
    window.addEventListener("queueless:accounts-changed", force);
    return () => {
      control.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", reload);
      window.removeEventListener("queueless:accounts-changed", force);
    };
  }, [days, revision]);
  const shift = board?.shifts.find((s) => s.id === shiftId) ?? board?.shifts[0];
  const current = board?.shifts.filter((s) => s.current) ?? [];
  const models = board?.models;
  const search = filter.trim().toLowerCase();
  const report = board?.report ?? [];
  function refresh() {
    setMessage("");
    setRevision((v) => v + 1);
  }
  function download() {
    const lines = [
      [
        "Khoa",
        "Lượt",
        "Hoàn tất",
        "Vắng / bỏ qua",
        "Mẫu",
        "Chờ TB (phút)",
        "P90 (phút)",
      ],
      ...report.map((r) => [
        r.department,
        r.visits,
        r.completed,
        r.absent,
        r.samples,
        r.average,
        r.p90,
      ]),
    ];
    const csv = lines
      .map((row) =>
        row
          .map(
            (v) =>
              '"' +
              String(v ?? "")
                .replace(/^([=+@\-\t\r])/, "'$1")
                .replaceAll('"', '""') +
              '"',
          )
          .join(","),
      )
      .join("\r\n");
    const url = URL.createObjectURL(
      new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "tong-hop-" + days + "-ngay.csv";
    a.click();
    URL.revokeObjectURL(url);
  }
  return (
    <section
      id="operations"
      className="mx-auto my-5 max-w-7xl rounded-3xl border border-border bg-surface p-4 text-sm text-ink shadow-sm sm:p-6"
    >
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">Điều hành ngoại trú</h2>
          <p className="mt-1 text-ink-muted">
            {current.length} ca đang mở ·{" "}
            {current.filter((s) => s.issues.length).length +
              (board?.unstaffed.length ?? 0)}{" "}
            phòng cần chú ý · Ca và tải phòng mỗi 2 giây · Báo cáo mỗi 30 giây
          </p>
        </div>
        <button className={input} onClick={refresh}>
          <RefreshCw size={16} className="mr-2 inline" />
          Làm mới
        </button>
      </header>
      <div className="my-4 flex flex-wrap gap-2">
        {tabs.map(([title, Icon], i) => (
          <button
            key={title}
            aria-pressed={tab === i}
            className={tab === i ? button : input}
            onClick={() => {
              setTab(i);
              ask(null);
              setMessage("");
            }}
          >
            <Icon className="mr-2 inline" size={16} />
            {title}
          </button>
        ))}
      </div>
      {stale && (
        <p role="alert">Mất kết nối. Dữ liệu có thể đã cũ, đang thử lại.</p>
      )}
      {message && (
        <p role="status" className="my-3 font-medium">
          {message}
        </p>
      )}
      {change && (
        <form
          className="my-4 flex flex-wrap items-center gap-3 rounded-xl border border-blue-400 p-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            const form = e.currentTarget;
            const values = new FormData(form);
            const pin = values.get("pin");
            form.reset();
            setBusy(true);
            try {
              const res = await portalFetch("/operations/" + change.path, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  ...change.payload,
                  reason: values.get("reason") || undefined,
                  admin_pin: pin,
                }),
              });
              if (!res.ok) {
                const err = await res.json();
                throw Error(
                  typeof err.detail === "string"
                    ? err.detail
                    : "Kiểm tra lại thông tin.",
                );
              }
              ask(null);
              refresh();
              setMessage("Đã lưu · " + change.label);
            } catch (e) {
              setMessage(e instanceof Error ? e.message : "Không lưu được.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <strong>{change.label}</strong>
          {change.path === "intake" && (
            <select
              name="reason"
              aria-label="Lý do"
              className={input}
              required
              defaultValue=""
            >
              <option value="">Chọn lý do</option>
              {change.payload.accepting ? (
                <option value="resolved">Đã xử lý</option>
              ) : (
                <>
                  <option value="overload">Quá tải</option>
                  <option value="equipment">Thiết bị</option>
                  <option value="staff">Thiếu nhân lực</option>
                </>
              )}
              <option value="other">Khác</option>
            </select>
          )}
          <input
            aria-label="PIN quản trị"
            className={input}
            name="pin"
            type="password"
            autoComplete="off"
            inputMode="numeric"
            placeholder="PIN quản trị"
            required
            maxLength={8}
          />
          <button className={button} disabled={busy}>
            Xác nhận
          </button>
          <button
            type="button"
            className={input}
            disabled={busy}
            onClick={() => ask(null)}
          >
            Hủy
          </button>
        </form>
      )}
      {!board && !message && <p>Đang tải…</p>}
      {board && tab === 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            {shift ? (
              <select
                className={input}
                value={shift.id}
                aria-label="Ca trực"
                onChange={(e) => {
                  choose(Number(e.target.value));
                  ask(null);
                }}
              >
                {board.shifts.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.room} · {date(s.start)} – {date(s.end)} ·{" "}
                    {s.duties.filter((d) => d.accepted).length}/
                    {s.duties.length} đã nhận
                  </option>
                ))}
              </select>
            ) : (
              <span>Chưa có ca đang mở hoặc sắp tới.</span>
            )}
            <a href="/admin/rooms" className="font-semibold underline">
              Lập ca tại Phòng khám
            </a>
          </div>
          {shift && !shift.current && (
            <button
              className={input}
              onClick={() =>
                ask({
                  path: "cancel-shift",
                  label:
                    "Hủy ca " +
                    shift.room +
                    " · " +
                    date(shift.start) +
                    " và thu hồi toàn bộ phân công",
                  payload: { shift: shift.id, version: shift.version },
                })
              }
            >
              Hủy ca sắp tới
            </button>
          )}
          {shift && (
            <Roster
              key={shift.id + "-" + shift.duties.map((d) => d.id).join()}
              shift={shift}
              board={board}
              ask={ask}
            />
          )}
        </div>
      )}
      {board && tab === 1 && (
        <>
          <p className="mb-3">
            Cảnh báo khi có từ 10 người chờ hoặc lượt chờ lâu nhất từ 30 phút.
            Tạm dừng chỉ chặn phân lượt mới.{" "}
            <a href="/reception/twin" className="font-semibold underline">
              Xem tải phòng →
            </a>
          </p>
          {board.unstaffed.map((r) => (
            <p className="my-2 text-red-700" key={r.room}>
              {r.room} · {r.waiting} người chờ ngoài ca trực.{" "}
              <a className="underline" href="/admin/rooms">
                Kiểm tra lịch trực
              </a>
            </p>
          ))}
          {!current.length && <p>Chưa có ca đang hoạt động.</p>}
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {current.map((s) => (
              <div key={s.id} className="rounded-2xl border border-border p-4">
                <strong className="text-lg">{s.room}</strong> ·{" "}
                {s.overloaded
                  ? "Cần điều phối"
                  : s.checked
                    ? "Đã nhận ca"
                    : "Chưa nhận ca"}
                {s.issues.map((issue) => (
                  <p className="text-amber-800" key={issue}>
                    {issue}
                  </p>
                ))}
                {s.covered.length > 0 && (
                  <p>Bác sĩ sẵn sàng · {s.covered.join(", ")}</p>
                )}
                <p className="my-3">
                  {s.waiting} người chờ · Lâu nhất {minutes(s.oldest)}
                </p>
                <button
                  className={input}
                  onClick={() =>
                    ask({
                      path: "intake",
                      label:
                        (s.accepting
                          ? "Dừng nhận lượt mới "
                          : "Mở nhận lượt ") + s.room,
                      payload: {
                        shift: s.id,
                        version: s.version,
                        accepting: !s.accepting,
                      },
                    })
                  }
                >
                  {s.accepting ? "Tạm dừng nhận lượt" : "Mở nhận lại"}
                </button>
              </div>
            ))}
          </div>
        </>
      )}
      {board && tab === 2 && (
        <>
          <select
            aria-label="Kỳ báo cáo"
            className={input}
            value={days}
            onChange={(e) => {
              setBoard(null);
              setDays(Number(e.target.value));
            }}
          >
            {[1, 7, 30, 90].map((n) => (
              <option key={n} value={n}>
                {n} ngày
              </option>
            ))}
          </select>
          <button
            className={button + " ml-2"}
            disabled={!report.length}
            onClick={download}
          >
            Tải CSV tổng hợp
          </button>
          <div className="my-3 overflow-auto">
            <table className="w-full whitespace-nowrap text-left [&_td]:p-3 [&_th]:p-3">
              <thead>
                <tr>
                  {[
                    "Khoa",
                    "Lượt",
                    "Hoàn tất",
                    "Vắng / bỏ qua",
                    "Có giờ gọi",
                    "Chờ TB",
                    "P90",
                  ].map((c) => (
                    <th key={c}>{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {report.map((r) => (
                  <tr className="border-t border-border" key={r.department}>
                    <td>{r.department}</td>
                    <td>{r.visits}</td>
                    <td>{r.completed}</td>
                    <td>{r.absent}</td>
                    <td>{r.samples}</td>
                    <td>{minutes(r.average)}</td>
                    <td>{minutes(r.p90)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            {report.length
              ? "P90 là thời gian mà 90% lượt có giờ gọi đã chờ không quá mức này."
              : "Chưa có lượt trong kỳ."}
          </p>
        </>
      )}
      {board && tab === 3 && (
        <>
          <input
            className={input}
            placeholder="Tìm mã, thao tác, đối tượng"
            aria-label="Lọc 100 sự kiện gần nhất"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
          <p className="my-2">
            {days} ngày · {board.activity.total} sự kiện ·{" "}
            {board.activity.denied} lần bị từ chối · Hiển thị tối đa 100 sự kiện
            gần nhất
          </p>
          {board.audit
            .filter((a) =>
              Object.values(a).join(" ").toLowerCase().includes(search),
            )
            .map((a, i) => (
              <div
                key={i}
                className="flex flex-wrap gap-3 border-t border-border py-3"
              >
                <time>{date(a.at)}</time>
                <strong>{a.actor}</strong>
                <span className="break-all">
                  {a.action} {a.target}
                </span>
                <span>{a.outcome === "ok" ? "Thành công" : "Từ chối"}</span>
              </div>
            ))}
        </>
      )}
      {models && tab === 4 && (
        <div className="space-y-3">
          <h3 className="font-semibold">
            Dự báo thời gian chờ ·{" "}
            {models.active ? "Đang dùng v" + models.active : "Đang tắt"}
          </h3>
          <p>
            Hồi quy theo lượng đăng ký 30 phút gần nhất từng khoa. Kiểm định
            trên 20% lượt cuối theo thời gian, so với dự báo trung bình. Cần từ
            30 mẫu trong 90 ngày. Dự báo chỉ để tham khảo.
          </p>
          <button
            className={button}
            onClick={() =>
              ask({
                path: "train",
                label: "Huấn luyện phiên bản mới",
                payload: {},
              })
            }
          >
            Huấn luyện
          </button>
          {!!models.active && (
            <button
              className={input + " ml-2"}
              onClick={() =>
                ask({
                  path: "model",
                  label: "Tắt dự báo",
                  payload: { version: 0 },
                })
              }
            >
              Tắt dự báo
            </button>
          )}
          {models.monitoring && (
            <p
              className={models.monitoring.alert ? "text-red-700" : "text-ink"}
            >
              Theo dõi v{models.active} sau huấn luyện trong 7 ngày gần nhất ·{" "}
              {models.monitoring.samples} lượt đã gọi · MAE{" "}
              {minutes(models.monitoring.mae)} ·{" "}
              {models.monitoring.samples < 20
                ? "Chưa đủ 20 mẫu để cảnh báo"
                : models.monitoring.alert
                  ? "Sai số tăng, cần xem lại phiên bản"
                  : "Trong ngưỡng"}
            </p>
          )}
          {Object.entries(models.forecasts).map(([dept, value]) => (
            <p key={dept}>
              {dept} · Dự báo cho lượt mới <strong>{minutes(value)}</strong>
            </p>
          ))}
          {models.versions.map((m) => (
            <div
              className="flex flex-wrap items-center justify-between gap-2 border-t border-border py-3"
              key={m.id}
            >
              <span>
                v{m.id} · {date(m.date)} · {m.samples} mẫu kiểm định · MAE{" "}
                {minutes(m.mae)} · RMSE {minutes(m.rmse)} · MAE tham chiếu{" "}
                {minutes(m.baseline)}
              </span>
              {m.id === models.active ? (
                <strong>Đang dùng</strong>
              ) : (
                <button
                  className={input}
                  onClick={() =>
                    ask({
                      path: "model",
                      label: "Chọn v" + m.id,
                      payload: { version: m.id },
                    })
                  }
                >
                  Dùng phiên bản này
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
