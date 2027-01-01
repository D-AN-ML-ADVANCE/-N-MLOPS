import { DraftButtons, useDraftHistory } from '@/components/DraftHistory';
import { useEffect, useRef, useState } from "react";
import { setupCopy } from "@/app/activate/setupCopy";
import { roomById } from "@/lib/clinic2d-data";
import { roomNameFor } from "@/lib/clinic2d-i18n";
import { byCode } from "@/app/clinic-2d/clinic3d/wards";
import { UsersRound, ChevronDown } from "lucide-react";
import { portalFetch } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";

import dynamic from 'next/dynamic';

const Permissions = dynamic(() => import('./AccountPermissions'));
const permissionTitle = { vi: 'Quyền nghiệp vụ', en: 'Operational permissions', fr: 'Droits métier', es: 'Permisos operativos', hi: 'कार्य अनुमतियाँ', zh: '业务权限' };

const pinState = {
  vi: ["Chờ kích hoạt · chưa thể đăng nhập bằng PIN", "PIN đã lưu. Dùng PIN mới và Authenticator của tài khoản, không dùng PIN khởi tạo trên Render.", "Tạo tài khoản bằng mã kích hoạt"],
  en: ["Activation pending · PIN sign-in unavailable", "PIN saved. Use the new PIN with the account’s Authenticator, not the initial Render PIN.", "Create with activation key"],
  fr: ["Activation en attente · PIN indisponible", "PIN enregistré. Utilisez le nouveau PIN et Authenticator, pas le PIN initial de Render.", "Créer avec une clé d’activation"],
  es: ["Activación pendiente · PIN no disponible", "PIN guardado. Usa el nuevo PIN y Authenticator, no el PIN inicial de Render.", "Crear con clave de activación"],
  hi: ["सक्रियण बाकी · PIN लॉगिन उपलब्ध नहीं", "PIN सहेजा गया। नए PIN और Authenticator का उपयोग करें, Render के शुरुआती PIN का नहीं।", "सक्रियण कुंजी से खाता बनाएँ"],
  zh: ["待激活 · 暂不能使用 PIN 登录", "PIN 已保存。请使用新 PIN 和该账户的身份验证器，不要使用 Render 初始 PIN。", "使用激活码创建账户"],
};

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
    "Chỉ hiển thị lần này. Giao riêng cho đúng người sau khi xác minh danh tính. PIN mới thay PIN cũ, không đổi Authenticator.",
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
    "Shown once. Deliver privately after verifying identity. The new PIN replaces the old PIN, not the Authenticator setup.",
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
    "Affiché une fois. Transmettre en privé après vérification. Le nouveau PIN remplace l’ancien sans modifier Authenticator.",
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
    "Visible una sola vez. Entrega en privado tras verificar la identidad. El nuevo PIN sustituye al anterior sin cambiar Authenticator.",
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
    "仅显示一次。核实身份后私下交付。 新 PIN 取代旧 PIN，身份验证器不变。",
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
    "केवल एक बार दिखेगा। पहचान जाँच कर निजी तौर पर दें। नया PIN पुराने की जगह लेता है। Authenticator नहीं बदलता।",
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
  pending?: boolean;
  setup_key?: boolean;
  can_setup?: boolean;
};
type Mode = "setup" | "invite" | "resend" | "cancel" | "create" | "reset" | "disable" | "rooms";
const input =
  "w-full min-h-11 rounded-xl border border-border-strong bg-surface px-3 text-base text-ink";
const button =
  "min-h-11 rounded-xl border border-border-strong px-3 text-sm font-bold text-info hover:bg-canvas";

export default function EmployeeAccounts() {
  const { locale, t } = useI18n();
  const c = copy[locale];
  const [permissionUser, setPermissionUser] = useState<Account | null>(null);
  const [invite, email, pending, resend, cancel, sent, cancelled, mailFailed, invalid] = {
    vi: ["Mời qua email", "Email", "Chờ kích hoạt", "Gửi lại lời mời", "Hủy lời mời", "Đã gửi lời mời.", "Đã hủy lời mời.", "Không gửi được email. Hãy gửi lại từ danh sách tài khoản.", "Kiểm tra email và thông tin tài khoản."],
    en: ["Invite by email", "Email", "Pending activation", "Resend invitation", "Cancel invitation", "Invitation sent.", "Invitation cancelled.", "Email delivery failed. Resend from the accounts list.", "Check the email and account details."],
    fr: ["Inviter par e-mail", "E-mail", "En attente d’activation", "Renvoyer l’invitation", "Annuler l’invitation", "Invitation envoyée.", "Invitation annulée.", "Échec de l’envoi. Renvoyez l’invitation depuis la liste des comptes.", "Vérifiez l’e-mail et les informations du compte."],
    es: ["Invitar por correo", "Correo electrónico", "Activación pendiente", "Reenviar invitación", "Cancelar invitación", "Invitación enviada.", "Invitación cancelada.", "No se pudo enviar el correo. Reenvía la invitación desde la lista de cuentas.", "Comprueba el correo y los datos de la cuenta."],
    zh: ["通过邮件邀请", "邮箱", "待激活", "重新发送邀请", "取消邀请", "邀请已发送。", "邀请已取消。", "邮件发送失败。请从账户列表重新发送邀请。", "请检查邮箱和账户信息。"],
    hi: ["ईमेल से आमंत्रित करें", "ईमेल", "सक्रियण लंबित", "निमंत्रण दोबारा भेजें", "निमंत्रण रद्द करें", "निमंत्रण भेजा गया।", "निमंत्रण रद्द किया गया।", "ईमेल नहीं भेजा जा सका। खातों की सूची से निमंत्रण दोबारा भेजें।", "ईमेल और खाते की जानकारी जाँचें।"],
  }[locale];
  const [member, lookup, missing, base, extra, clear, reception, lab, emergency, training] = {
    vi: ['Mã thẻ Member · dùng chung theo tài khoản gia đình','Tra thẻ','Không tìm thấy thẻ. Mở bản đồ 3D để lấy mã MB-.','Mặc định','Bổ sung','Xóa quyền bổ sung','Tiếp đón','Cận lâm sàng','Cấp cứu','Đào tạo'],
    en: ['Member ID · shared family account','Find card','Unknown card. Get the MB- code on the 3D map.','Default','Additional','Clear extras','Reception','Diagnostics','Emergency','Training'],
    fr: ['Carte membre · compte familial','Chercher','Carte inconnue. Code MB- sur le plan 3D.','Par défaut','Ajouts','Effacer les ajouts','Accueil','Examens','Urgences','Formation'],
    es: ['Tarjeta · cuenta familiar','Buscar','Tarjeta desconocida. Código MB- en el mapa 3D.','Por defecto','Adicional','Quitar extras','Recepción','Diagnóstico','Urgencias','Formación'],
    zh: ['会员卡 · 家庭账户共享','查找','找不到卡。请在3D地图获取MB-编号。','默认','额外','清除额外权限','接待','检查','急诊','培训'],
    hi: ['सदस्य कार्ड · साझा परिवार खाता','खोजें','कार्ड नहीं मिला। 3D मानचित्र पर MB- कोड देखें।','डिफ़ॉल्ट','अतिरिक्त','अतिरिक्त हटाएँ','स्वागत','जाँच','आपातकाल','प्रशिक्षण'],
  }[locale];
  const groups: Record<string,string> = { reception, lab, emergency, training };
  const [role, setRole] = useState('staff');
  const roomsDraft = useDraftHistory<string[]>([]);
  const { value: picked, change: pick } = roomsDraft;
  const [opened, open] = useState(false);
  const [data, save] = useState<{
    accounts: Account[];
    room_codes: string[];
    defaults: Record<string,string[]>;
    presets: Record<string,string[]>;
  }>();
  const defaults = data?.defaults?.[role] ?? [];
  const extras = picked.filter(code => !defaults.includes(code));
  const [error, fail] = useState("");
  const [query, search] = useState("");
  const [roomQuery, findRoom] = useState("");
  const [busy, lock] = useState(false);
  const [task, edit] = useState<{ mode: Mode; user?: Account; key?: string }>();
  const [result, show] = useState<{ employee_code: string; pin?: string; activation_key?: string; mailFailed?: boolean }>();
  const modal = useRef<HTMLDialogElement>(null);
  const seq = useRef(0);
  const submitting = useRef(false);
  const createLabel = process.env.NEXT_PUBLIC_REQUIRE_STAFF_MFA === "true" ? pinState[locale][2] : c[1];
  const title = { setup: setupCopy[locale][0], invite, resend, cancel, create: c[1], rooms: c[3], reset: c[4], disable: c[5] };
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
  async function findMember(value: string) {
    if (busy) return;
    const key = value.trim().toUpperCase();
    if (!/^MB-[A-F0-9]{16}$/.test(key)) return fail(missing);
    const id = ++seq.current;
    lock(true);
    try {
      const res = await portalFetch('/auth/member-cards/' + key, {cache:'no-store'});
      if (res.status === 404 && id === seq.current) return fail(missing);
      if (!res.ok) throw Error();
      const card = await res.json();
      if (id === seq.current && card.key_id === key) start('rooms', undefined, card);
    } catch {
      if (id === seq.current) fail(t('login.errorUnreachable'));
    } finally { lock(false); }
  }
  function start(mode: Mode, user?: Account, card?: {key_id:string; rooms:string[]}) {
    setRole(card ? 'member' : user?.role ?? 'staff');
    roomsDraft.reset(card?.rooms ?? user?.rooms ?? []);
    findRoom("");
    fail("");
    show(undefined);
    edit({ mode, user, key: card?.key_id });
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
      const managingInvite = mode === "setup" || mode === "resend" || mode === "cancel";
      const path = managingInvite ? `/auth/invitations/${user?.id}/${mode}`
        : mode === "invite" ? "/auth/invitations"
        : task.key ? "/auth/member-cards/" + task.key
        : user ? `/auth/accounts/${user.id}/action` : "/auth/accounts";
      const res = await portalFetch(
        path,
        {
          method: "POST",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            admin_pin: values.get("admin_pin"),
            ...(!managingInvite && { rooms: values.getAll("rooms") }),
            ...(mode === "invite" && { email: String(values.get("email")).trim() }),
            ...(task.key || managingInvite ? {} : user
              ? { action: mode }
              : {
                  role: values.get("role"),
                  name: String(values.get("name")).trim(),
                }),
          }),
        },
      );
      if (id !== seq.current) return;
      if (res.status === 503 && (mode === "invite" || mode === "resend")) {
        show({ employee_code: user?.employee_code ?? "", mailFailed: true });
        search("");
        void load();
        return;
      }
      if (!res.ok) {
        if (mode === "reset" && res.status === 409) return fail(pinState[locale][0]);
        if ((managingInvite || mode === "invite") && [400, 409, 422].includes(res.status))
          return fail(invalid);
        fail(
          res.status === 403
            ? c[14]
            : res.status === 429
              ? t("login.errorRateLimited")
              : t("login.errorUnreachable"),
        );
        return;
      }
      const r = managingInvite && mode !== "setup" ? { employee_code: user?.employee_code } : await res.json();
      if (id === seq.current) {
        show(task.key ? {employee_code:task.key} : r);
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
      className="mx-auto scroll-mt-6 lg:scroll-mt-48 mt-3 max-w-6xl rounded-xl border border-border bg-surface px-4 text-sm text-ink"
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
                  onClick={() => start("invite")}
                >
                  + {invite}
                </button>
                <button
                  className={button}
                  disabled={busy}
                  onClick={() => start("create")}
                >
                  + {createLabel}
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
              <form className="rounded-xl border border-border bg-canvas p-3" onSubmit={e=>{
                e.preventDefault(); void findMember(String(new FormData(e.currentTarget).get('member')));
              }}>
                <label htmlFor="member-card" className="mb-2 block font-semibold">{member}</label>
                <div className="flex gap-2">
                  <input id="member-card" className={input+' min-w-0 flex-1'} name="member" autoComplete="off" required placeholder="MB-…" />
                  <button className={button} disabled={busy}>{lookup}</button>
                </div>
              </form>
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
                          {u.employee_code} {u.setup_key ? pinState[locale][0] : u.pending ? pending : !u.is_active && c[8]}
                        </p>
                      </div>
                      {u.role !== "admin" && (u.pending || u.is_active) && (
                        <div className="flex flex-wrap gap-2">
                          {u.role === 'staff' && u.is_active && !u.pending && !u.setup_key && (
                            <button type="button" disabled={busy} data-permissions={u.id}
                              className={button} onClick={() => setPermissionUser(u)}>
                              {permissionTitle[locale]}
                            </button>
                          )}
                          {(u.setup_key ? ["setup", "cancel"] as const : u.pending ? ["resend", "cancel"] as const : u.can_setup && process.env.NEXT_PUBLIC_REQUIRE_STAFF_MFA === "true" ? ["setup", "rooms", "disable"] as const : ["rooms", "reset", "disable"] as const).map((m) => (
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
      {permissionUser && <Permissions key={permissionUser.id} account={permissionUser}
        title={permissionTitle[locale]} close={() => setPermissionUser(null)} />}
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
              {title[task.mode]} {task.key ?? task.user?.employee_code}
            </h2>
            {result ? (
              <div role="status" className="space-y-4">
                {result.mailFailed ? <p role="alert">{mailFailed}</p> : (
                  <p>{task.mode === "invite" || task.mode === "resend" ? sent
                    : result.activation_key ? setupCopy[locale][4] : task.mode === "cancel" ? cancelled : result.pin ? c[9] : c[11]}</p>
                )}
                <p className="select-all text-xl font-bold">
                  {result.employee_code}
                </p>
                {result.pin && task.mode === "reset" && <p className="font-semibold text-primary">{pinState[locale][1]}</p>}
                {result.activation_key && <code className="block select-all break-all text-lg font-bold">{result.activation_key}</code>}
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
                {task.mode === "setup" && <p>{setupCopy[locale][3]}</p>}
                {(task.mode === "invite" || task.mode === "create") && (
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
                    {task.mode === "invite" && (
                      <label className="block">
                        {email}
                        <input className={input} name="email" type="email" required maxLength={254} />
                      </label>
                    )}
                    <select
                      name="role" onChange={e=>{ setRole(e.target.value); roomsDraft.reset([]); findRoom(""); }}
                      aria-label={t("portals.title")}
                      className={input}
                    >
                      <option value="staff">{t("login.role.staff")}</option>
                      <option value="hospital">
                        {t("login.role.hospital")}
                      </option>
                    </select>
                  </>
                )}
                {["rooms", "create", "invite"].includes(task.mode) ? (
                  <fieldset>
                    <legend className="font-bold">{c[3]}</legend>
                    <p className="my-1 text-ink-muted">{c[10]}</p>
                    <div className="my-2 space-y-2 rounded-xl bg-canvas p-3 text-sm">
                      <p><strong>{base}:</strong> {defaults.join(' · ') || t('sections.patient.title')}</p>
                      <div className="flex flex-wrap gap-1">
                        {Object.entries(data?.presets ?? {}).map(([id, codes]) => (
                          <button key={id} type="button" className={button} data-preset={id}
                            disabled={busy || codes.every(code=>defaults.includes(code)||picked.includes(code))}
                            onClick={()=>pick([...new Set([...picked,...codes.filter(code=>!defaults.includes(code))])])}>
                            + {groups[id]} <small className="block text-ink-muted">{codes.join(' · ')}</small>
                          </button>
                        ))}
                      </div>
                      <p aria-live="polite"><strong>{extra} ({extras.length}):</strong> {extras.join(' · ')}</p>
                      <DraftButtons {...roomsDraft.controls} busy={busy} />
                      {extras.length>0 && <button type="button" disabled={busy} className={button} onClick={()=>pick([])}>{clear}</button>}
                    </div>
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
                              checked={defaults.includes(code) || picked.includes(code)}
                              disabled={defaults.includes(code) || busy}
                              onChange={e=>pick(e.target.checked ? [...picked, code] : picked.filter(x=>x!==code))}
                            />
                            <strong>{code}</strong> {name} {defaults.includes(code) && <small>· {base}</small>}
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>
                ) : task.mode === "resend" || task.mode === "cancel" ? (
                  <p>{task.user?.name}</p>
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
