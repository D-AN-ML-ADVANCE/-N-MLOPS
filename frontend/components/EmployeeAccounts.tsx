import { useEffect, useRef, useState } from "react";
import { roomById } from "@/lib/clinic2d-data";
import { roomNameFor } from "@/lib/clinic2d-i18n";
import { byCode } from "@/app/clinic-2d/clinic3d/wards";
import { UsersRound, ChevronDown } from "lucide-react";
import { portalFetch } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";

const copy = {
  vi: [
    "Tài khoản",
    "Cấp tài khoản",
    "Họ và tên",
    "Quyền vào phòng 3D",
    "Cấp lại PIN",
    "Khóa tài khoản",
    "PIN quản trị của bạn",
    "Xác nhận",
    "Đã khóa",
    "Chỉ hiển thị lần này. Giao riêng cho đúng người sau khi xác minh danh tính.",
    "Chọn phòng bổ sung. Quyền 3D không thay đổi quyền nghiệp vụ hoặc hồ sơ bệnh nhân.",
    "Đã lưu",
    "Xác nhận thu hồi các phiên hiện tại",
    "Tìm theo tên hoặc mã",
    "Kiểm tra PIN quản trị và quyền thao tác.",
  ],
  en: [
    "Accounts",
    "Create account",
    "Full name",
    "3D room access",
    "Reset PIN",
    "Disable account",
    "Your admin PIN",
    "Confirm",
    "Disabled",
    "Shown once. Deliver privately after verifying identity.",
    "Select additional rooms. 3D access never changes operational or patient record permissions.",
    "Saved",
    "Revoke current sessions",
    "Search name or code",
    "Check your admin PIN and permissions.",
  ],
  fr: [
    "Comptes",
    "Créer un compte",
    "Nom complet",
    "Accès 3D",
    "Nouveau PIN",
    "Désactiver",
    "Votre PIN admin",
    "Confirmer",
    "Désactivé",
    "Affiché une fois. Transmettre en privé après vérification.",
    "Les salles supplémentaires en 3D ne donnent aucun droit médical.",
    "Enregistré",
    "Révoquer les sessions",
    "Nom ou code",
    "Vérifiez votre PIN et vos droits.",
  ],
  es: [
    "Cuentas",
    "Crear cuenta",
    "Nombre completo",
    "Acceso 3D",
    "Nuevo PIN",
    "Desactivar",
    "Tu PIN de administrador",
    "Confirmar",
    "Desactivada",
    "Visible una sola vez. Entrega en privado tras verificar la identidad.",
    "Las salas 3D adicionales no cambian los permisos clínicos.",
    "Guardado",
    "Revocar sesiones",
    "Nombre o código",
    "Comprueba el PIN y los permisos.",
  ],
  zh: [
    "账户",
    "创建账户",
    "姓名",
    "3D 房间权限",
    "重置 PIN",
    "停用账户",
    "管理员 PIN",
    "确认",
    "已停用",
    "仅显示一次。核实身份后私下交付。",
    "额外的 3D 房间权限不会更改医疗权限。",
    "已保存",
    "撤销当前会话",
    "姓名或编号",
    "请检查管理员 PIN 和权限。",
  ],
  hi: [
    "खाते",
    "खाता बनाएँ",
    "पूरा नाम",
    "3D कमरे",
    "पिन रीसेट",
    "खाता बंद करें",
    "आपका एडमिन पिन",
    "पुष्टि करें",
    "बंद",
    "केवल एक बार दिखेगा। पहचान जाँच कर निजी तौर पर दें।",
    "अतिरिक्त 3D कमरों से चिकित्सा अधिकार नहीं बदलते।",
    "सहेजा",
    "मौजूदा सत्र रद्द करें",
    "नाम या कोड",
    "एडमिन पिन और अनुमति जाँचें।",
  ],
};
type Account = {
  id: number;
  name: string;
  employee_code: string;
  role: "staff" | "hospital" | "admin";
  rooms: string[];
  is_active: boolean;
  job?: string;
  protected: boolean;
};
type Mode = "profession" | "create" | "reset" | "disable" | "rooms";
const input =
  "w-full min-h-11 rounded-xl border border-border-strong bg-surface px-3 text-base text-ink";
const button =
  "min-h-11 rounded-xl border border-border-strong px-3 text-sm font-bold text-info hover:bg-canvas";

export default function EmployeeAccounts() {
  const { locale, t } = useI18n();
  const c = copy[locale];
  const [role, setRole] = useState("staff");
  const [opened, open] = useState(false);
  const [data, save] = useState<{
    accounts: Account[];
    owner: boolean;
    jobs: Record<string, string>;
    room_codes: string[];
  }>();
  const [error, fail] = useState("");
  const [query, search] = useState("");
  const [roomQuery, findRoom] = useState("");
  const [busy, lock] = useState(false);
  const [task, edit] = useState<{ mode: Mode; user?: Account }>();
  const [result, show] = useState<{ employee_code: string; pin?: string }>();
  const modal = useRef<HTMLDialogElement>(null);
  const seq = useRef(0);
  const submitting = useRef(false);
  const title = {
    profession: "Đổi chức danh",
    create: c[1],
    rooms: c[3],
    reset: c[4],
    disable: c[5],
  };
  async function load() {
    const id = ++seq.current;
    fail("");
    try {
      const res = await portalFetch("/auth/accounts", { cache: "no-store" });
      if (!res.ok) throw Error();
      const d = await res.json();
      if (!Array.isArray(d.accounts) || !Array.isArray(d.room_codes))
        throw Error();
      if (id === seq.current) save(d);
    } catch {
      if (id === seq.current) fail(t("login.errorUnreachable"));
    }
  }
  useEffect(() => {
    if (location.hash === "#accounts")
      document.getElementById("accounts")?.setAttribute("open", "");
    const hide = () => {
      if (document.hidden) modal.current?.close();
    };
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, []);
  function start(mode: Mode, user?: Account) {
    setRole("staff");
    findRoom("");
    fail("");
    show(undefined);
    edit({ mode, user });
    modal.current?.showModal();
  }
  async function submit(form: HTMLFormElement) {
    if (!task || busy || submitting.current) return;
    submitting.current = true;
    const { mode, user } = task;
    const values = new FormData(form);
    const id = ++seq.current;
    lock(true);
    fail("");
    (form.elements.namedItem("admin_pin") as HTMLInputElement).value = "";
    try {
      const res = await portalFetch(
        "/auth/accounts" + (user ? "/" + user.id + "/action" : ""),
        {
          method: "POST",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            admin_pin: values.get("admin_pin"),
            rooms: values.getAll("rooms"),
            ...(user
              ? { action: mode, job: values.get("job") || undefined }
              : {
                  role: values.get("role"),
                  job: values.get("job") || undefined,
                  confirm_admin: values.has("confirm_admin"),
                  name: String(values.get("name")).trim(),
                }),
          }),
        },
      );
      if (id !== seq.current) return;
      if (!res.ok) {
        if (res.status === 409) {
          fail((await res.json()).detail);
          return;
        }
        fail(
          res.status === 403
            ? c[14]
            : res.status === 429
              ? t("login.errorRateLimited")
              : t("login.errorUnreachable"),
        );
        return;
      }
      const r = await res.json();
      if (id === seq.current) {
        window.dispatchEvent(new Event("queueless:accounts-changed"));
        show(r);
        save(undefined);
        search("");
      }
    } catch {
      if (id === seq.current) fail(t("login.errorUnreachable"));
    } finally {
      submitting.current = false;
      lock(false);
    }
  }
  return (
    <details
      id="accounts"
      className="mx-auto mt-3 max-w-6xl rounded-xl border border-border bg-surface px-4 text-sm text-ink"
      onToggle={(e) => {
        open(e.currentTarget.open);
        if (e.currentTarget.open) void load();
        else {
          ++seq.current;
          save(undefined);
          search("");
        }
      }}
    >
      <summary className="flex min-h-12 cursor-pointer items-center gap-2 font-bold text-info">
        <UsersRound size={18} />
        {c[0]}
        <ChevronDown className="ml-auto" size={18} />
      </summary>
      {opened && (
        <div className="space-y-3 border-t border-border py-3">
          {error && !task ? (
            <p role="alert">
              {error}{" "}
              <button className={button} onClick={load}>
                {t("common.retry")}
              </button>
            </p>
          ) : !data && !task ? (
            <p>{t("common.loading")}</p>
          ) : null}
          {data && (
            <>
              <div className="flex flex-wrap gap-2">
                <button
                  className="min-h-11 rounded-xl bg-primary px-4 font-bold text-white"
                  disabled={busy}
                  onClick={() => start("create")}
                >
                  + {c[1]}
                </button>
                <input
                  type="search"
                  className={input + " min-w-0 flex-1 basis-52"}
                  value={query}
                  onChange={(e) => search(e.target.value)}
                  aria-label={c[13]}
                  placeholder={c[13]}
                />
              </div>
              <ul className="max-h-[48dvh] divide-y divide-border overflow-auto">
                {data.accounts
                  .filter((u) =>
                    (u.name + " " + u.employee_code)
                      .toLowerCase()
                      .includes(query.trim().toLowerCase()),
                  )
                  .map((u) => (
                    <li
                      key={u.id}
                      className="flex flex-wrap items-center gap-2 py-3"
                    >
                      <div className="mr-auto min-w-0 break-words">
                        <strong>{u.name}</strong> · {t(`login.role.${u.role}`)}
                        <p className="text-ink-muted">
                          {u.employee_code} {u.job && " · " + data.jobs[u.job]}{" "}
                          {u.protected && " · Quản trị chính"}{" "}
                          {!u.is_active && c[8]}
                        </p>
                      </div>
                      {(u.role !== "admin" || (data.owner && !u.protected)) &&
                        u.is_active && (
                          <div className="flex flex-wrap gap-2">
                            {(
                              [
                                "profession",
                                "rooms",
                                "reset",
                                "disable",
                              ] as const
                            )
                              .filter((m) =>
                                m === "profession"
                                  ? u.role === "staff"
                                  : m !== "rooms" || u.role !== "admin",
                              )
                              .map((m) => (
                                <button
                                  key={m}
                                  className={button}
                                  disabled={busy}
                                  onClick={() => start(m, u)}
                                >
                                  {title[m]}{" "}
                                  {m === "rooms" && "(" + u.rooms.length + ")"}
                                </button>
                              ))}
                          </div>
                        )}
                    </li>
                  ))}
              </ul>
            </>
          )}
        </div>
      )}
      <dialog
        ref={modal}
        aria-labelledby="account-title"
        className="fixed inset-0 m-auto max-h-[92dvh] w-[min(94vw,500px)] overflow-auto rounded-2xl border border-border bg-surface p-4 text-ink backdrop:bg-slate-950/60"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        onClose={() => {
          ++seq.current;
          show(undefined);
          edit(undefined);
          fail("");
          if (opened) void load();
        }}
      >
        {task && (
          <>
            <h2 id="account-title" className="mb-3 text-lg font-bold">
              {title[task.mode]} {task.user?.employee_code}
            </h2>
            {result ? (
              <div role="status" className="space-y-4">
                <p>{result.pin ? c[9] : c[11]}</p>
                <p className="select-all text-xl font-bold">
                  {result.employee_code}
                </p>
                {result.pin && (
                  <p className="text-xl">
                    PIN:{" "}
                    <strong className="select-all tracking-wide">
                      {result.pin}
                    </strong>
                  </p>
                )}
                <button
                  className={button}
                  onClick={() => modal.current?.close()}
                >
                  {t("doctor.closeBanner")}
                </button>
              </div>
            ) : (
              <form
                className="space-y-3"
                autoComplete="off"
                onSubmit={(e) => {
                  e.preventDefault();
                  void submit(e.currentTarget);
                }}
              >
                {task.mode === "profession" && (
                  <label className="block">
                    Chức danh mới
                    <select
                      required
                      name="job"
                      className={input}
                      defaultValue=""
                    >
                      <option value="">Chọn chức danh</option>
                      {Object.entries(data?.jobs ?? {})
                        .filter(([key]) => key !== task.user?.job)
                        .map(([key, label]) => (
                          <option key={key} value={key}>
                            {label}
                          </option>
                        ))}
                    </select>
                    Cần bàn giao các ca trước khi đổi. Nhân viên sẽ phải đăng
                    nhập lại.
                  </label>
                )}
                {task.mode === "create" && (
                  <>
                    <label className="block">
                      {c[2]}
                      <input
                        className={input}
                        name="name"
                        required
                        maxLength={80}
                        pattern=".*\S.*"
                      />
                    </label>
                    <select
                      name="role"
                      value={role}
                      onChange={(e) => setRole(e.target.value)}
                      aria-label={t("portals.title")}
                      className={input}
                    >
                      <option value="staff">{t("login.role.staff")}</option>
                      <option value="hospital">
                        {t("login.role.hospital")}
                      </option>
                      {data?.owner && (
                        <option value="admin">{t("login.role.admin")}</option>
                      )}
                    </select>
                    {role === "staff" && (
                      <label className="block">
                        Chức danh nghiệp vụ
                        <select
                          required
                          className={input}
                          defaultValue=""
                          name="job"
                        >
                          <option value="">Chọn chức danh</option>
                          {Object.entries(data?.jobs ?? {}).map(
                            ([job, title]) => (
                              <option key={job} value={job}>
                                {title}
                              </option>
                            ),
                          )}
                        </select>
                        <span className="text-sm text-ink-muted">
                          Sau khi cấp mã, vào Ca & nhân sự để chọn khoa, phòng,
                          ca và quyền thao tác.
                        </span>
                      </label>
                    )}
                  </>
                )}
                {task.mode === "create" && role === "admin" ? (
                  <label className="flex gap-3 rounded-xl border border-amber-500 p-4">
                    <input type="checkbox" name="confirm_admin" required />
                    <span>
                      Tôi xác nhận cấp quyền quản trị tài khoản nhân viên, phân
                      ca, xem báo cáo và quản lý mô hình. Admin phụ không được
                      cấp quyền cho Admin khác hoặc thực hiện nghiệp vụ khám.
                    </span>
                  </label>
                ) : ["rooms", "create"].includes(task.mode) ? (
                  <fieldset>
                    <legend className="font-bold">{c[3]}</legend>
                    <p className="my-1 text-ink-muted">{c[10]}</p>
                    <input
                      type="search"
                      className={input}
                      placeholder={t("clinic.searchLabel")}
                      aria-label={t("clinic.searchLabel")}
                      value={roomQuery}
                      onChange={(e) => findRoom(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") e.preventDefault();
                      }}
                    />
                    <div className="mt-2 max-h-40 overflow-auto rounded-xl border border-border">
                      {data?.room_codes.map((code) => {
                        const ward = byCode(code),
                          ground = roomById(code.toLowerCase());
                        const name = ward
                          ? locale === "vi"
                            ? ward.vi
                            : ward.en
                          : ground
                            ? roomNameFor(ground, locale)
                            : "";
                        const match = (code + " " + name)
                          .toLowerCase()
                          .includes(roomQuery.trim().toLowerCase());
                        return (
                          <label
                            key={code}
                            className={
                              (match ? "flex" : "hidden") +
                              " min-h-11 items-center gap-2 px-2 has-checked:bg-canvas has-checked:text-info"
                            }
                          >
                            <input
                              type="checkbox"
                              name="rooms"
                              value={code}
                              defaultChecked={task.user?.rooms.includes(code)}
                            />
                            <strong>{code}</strong> {name}
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>
                ) : (
                  <label className="flex min-h-11 items-center gap-2">
                    <input type="checkbox" required />
                    {c[12]}
                  </label>
                )}
                <label className="block">
                  {c[6]}
                  <input
                    name="admin_pin"
                    className={input}
                    required
                    type="password"
                    inputMode="numeric"
                    pattern="[0-9]{4,8}"
                    maxLength={8}
                  />
                </label>
                {error && <p role="alert">{error}</p>}
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    className={button}
                    onClick={() => modal.current?.close()}
                  >
                    {t("common.cancelAction")}
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-11 flex-1 rounded-xl bg-primary px-3 font-bold text-white"
                  >
                    {busy ? t("common.loading") : c[7]}
                  </button>
                </div>
              </form>
            )}
          </>
        )}
      </dialog>
    </details>
  );
}
