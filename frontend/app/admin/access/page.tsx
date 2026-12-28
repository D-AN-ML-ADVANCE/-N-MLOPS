"use client";

import { displayLabel } from "@/lib/display";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { portalFetch, useHydrated, usePortalSession, type PortalRole } from "@/lib/auth";

const roles = { admin: "Quản trị", hospital: "Quản lý cơ sở", staff: "Nhân viên", reception: "Lễ tân" };
const actions = { create: "Tạo tài khoản lễ tân", lock: "Khóa", unlock: "Mở khóa", staff: "Chuyển thành nhân viên", reception: "Chuyển thành lễ tân" };
type Account = { id: number; code: string; name: string; role: PortalRole; active: boolean; version: number };
type Directory = {
  accounts: Account[];
  history: { id: number; actor: number; target: number; action: keyof typeof actions; at: string }[];
};
const button = "min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold hover:bg-teal-50 disabled:opacity-50";
const input = "w-full rounded-xl border border-slate-300 p-3 mt-1 font-normal";

export default function AccessPage() {
  const router = useRouter();
  const session = usePortalSession();
  const hydrated = useHydrated();
  const [data, setData] = useState<Directory>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await portalFetch("/admin/access", { cache: "no-store" });
      if (res.status === 401 || res.status === 403) return router.replace("/login/admin");
      if (!res.ok) throw new Error();
      setData(await res.json());
    } catch {
      setData(undefined);
      setMessage("Không tải được tài khoản. Hãy tải lại trang.");
    }
  }, [router]);

  useEffect(() => {
    if (!hydrated) return;
    if (session?.role !== "admin") return router.replace("/login/admin");
    void load();
  }, [hydrated, session, load, router]);

  async function save(body: object, id?: number, form?: HTMLFormElement) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const res = await portalFetch(id ? `/admin/access/${id}` : "/admin/access", {
        method: id ? "PUT" : "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.ok) {
        form?.reset();
        setMessage(id ? "Đã lưu và thu hồi phiên cũ." : "Đã tạo tài khoản lễ tân.");
      } else {
        setMessage(res.status === 409 ? "Mã đã tồn tại hoặc tài khoản vừa thay đổi." : "Không thể lưu. Kiểm tra quyền, tên, mã và PIN.");
      }
      await load();
    } catch {
      setMessage("Mất kết nối. Tải lại để kiểm tra trước khi thử lại.");
    } finally {
      setBusy(false);
    }
  }

  if (!hydrated || session?.role !== "admin") return null;
  const code = (id: number) => data?.accounts.find(a => a.id === id)?.code ?? id;
  function change(account: Account, action: keyof typeof actions) {
    if (window.confirm(`${actions[action]} · ${account.code}? Phiên đăng nhập cũ sẽ hết hiệu lực.`)) {
      void save({ action, version: account.version }, account.id);
    }
  }

  return <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900">
    <div className="mx-auto max-w-6xl space-y-6">
      <Link href="/admin" className="font-bold text-teal-800">← Tổng quan hệ thống</Link>
      <h1 className="mt-5 text-3xl font-bold">Tài khoản và phân quyền</h1>
      <p role="status">{message}</p>
      <div className="grid items-start gap-5 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="rounded-3xl border border-slate-200 bg-white p-5">
          <h2 className="text-xl font-bold">Tài khoản nội bộ · {data?.accounts.length ?? "…"}</h2>
          <p className="my-3 text-sm text-slate-600">Lễ tân phân và chuyển phòng. Nhân viên xử lý hàng khám. Mỗi tài khoản chỉ có một vai trò.</p>
          {data?.accounts.map(a => <div key={a.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 py-4">
            <div className="min-w-0 [overflow-wrap:anywhere]"><strong>{displayLabel(a.name)} · {a.code}</strong><p className={a.active ? "text-teal-800" : "text-rose-800"}>{roles[a.role]} · {a.active ? "Hoạt động" : "Đã khóa"}</p></div>
            {a.role !== "admin" && <div className="flex flex-wrap gap-2">
              {["staff","reception"].includes(a.role) && <button className={button} disabled={busy}
                onClick={() => change(a, a.role === "staff" ? "reception" : "staff")}>
                {a.role === "staff" ? actions.reception : actions.staff}
              </button>}
              <button disabled={busy} className={button} onClick={() => change(a, a.active ? "lock" : "unlock")}>
                {a.active ? "Khóa" : "Mở khóa"}
              </button>
            </div>}
          </div>)}
        </section>
        <form onSubmit={e => {
          e.preventDefault();
          void save(Object.fromEntries(new FormData(e.currentTarget)), undefined, e.currentTarget);
        }} className="grid gap-4 rounded-3xl border border-slate-200 bg-white p-5">
          <h2 className="text-xl font-bold">Thêm lễ tân</h2>
          <label>Họ tên<input className={input} required name="name" maxLength={80}/></label>
          <label>Mã nhân viên<input className={input} required name="employee_code" pattern="[A-Za-z0-9_\-]{4,40}" minLength={4} maxLength={40}/></label>
          <label>PIN 6–8 chữ số<input className={input} required type="password" inputMode="numeric" name="pin" autoComplete="new-password" pattern="[0-9]{6,8}" /></label>
          <button className="rounded-xl bg-teal-700 p-3 font-bold text-white disabled:opacity-40" disabled={!data || busy}>Tạo tài khoản</button>
        </form>
      </div>
      <section className="rounded-3xl border border-slate-200 bg-white p-5">
        <h2 className="mb-3 text-xl font-bold">Nhật ký phân quyền · 30 thay đổi gần nhất</h2>
        {!data?.history.length && <p>Chưa có thay đổi.</p>}
        {data?.history.map(e => <p key={e.id} className="border-t border-slate-200 py-3 text-sm">
          {new Date(e.at).toLocaleString("vi-VN")} · {code(e.actor)} · {actions[e.action]} · <b>{code(e.target)}</b>
        </p>)}
      </section>
    </div>
  </main>;
}
