"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { portalFetch, signOutPortalSession } from "./auth";

type Duty = {
  job: string;
  blocked: string[];
  title: string;
  room: string;
  room_id: number;
  department: string;
  shift: number;
  end: string;
  ready: boolean;
  workload?: {
    waiting: number;
    called: number;
    consulting: number;
    pending: number;
  } | null;
};
const Assigned = createContext<Duty | null>(null);
export const useDuty = () => useContext(Assigned);

export function allowed(job: string, path: string) {
  if (path === "/reception") return ["desk", "dispatch"].includes(job);
  if (path === "/doctor/room") return ["nurse", "doctor"].includes(job);
  if (path === "/doctor") return ["doctor", "lab", "pharmacy"].includes(job);
  return true;
}

export default function DutyGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const [duty, setDuty] = useState<Duty | null>();
  const [error, setError] = useState("");
  const [revision, reload] = useState(0);
  useEffect(() => {
    let cancelled = false;
    async function refresh() {
      try {
        const res = await portalFetch("/operations/me", { cache: "no-store" });
        if (!res.ok) throw Error();
        const { duty: current }: { duty: Duty | null } = await res.json();
        if (cancelled) return;
        setError("");
        setDuty(current);
        if (current && !allowed(current.job, path))
          router.replace(
            current.job === "nurse"
              ? "/doctor/room"
              : ["desk", "dispatch"].includes(current.job)
                ? "/reception"
                : "/doctor",
          );
      } catch {
        if (!cancelled) {
          setDuty(null);
          setError("Không tải được phân công ca.");
        }
      }
    }
    void refresh();
    const timer = setInterval(refresh, 15000);
    window.addEventListener("focus", refresh);
    return () => {
      cancelled = true;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [revision, path, router]);

  if (duty?.ready && allowed(duty.job, path)) {
    return (
      <Assigned.Provider
        key={[duty.shift, duty.job, duty.department, ...duty.blocked].join()}
        value={duty}
      >
        <p className="bg-blue-950 px-4 py-2 text-center text-sm text-white">
          {duty.title} · {duty.department} · {duty.room} · Đến{" "}
          {new Date(duty.end).toLocaleTimeString("vi-VN")}
        </p>
        {children}
      </Assigned.Provider>
    );
  }
  return (
    <main className="mx-auto max-w-xl space-y-4 p-8">
      <h1 className="text-xl font-bold">Ca làm việc</h1>
      <p role="status">
        {error ||
          (duty === undefined
            ? "Đang kiểm tra ca…"
            : duty
              ? duty.title + " · " + duty.room
              : "Chưa có phân công đang hiệu lực. Liên hệ quản trị để được xếp ca.")}
      </p>
      {duty && !duty.ready && duty.workload && (
        <p className="my-3">
          Bàn giao khoa {duty.department} · {duty.workload.waiting} chờ ·{" "}
          {duty.workload.called} đã gọi · {duty.workload.consulting} đang khám ·{" "}
          {duty.workload.pending} chỉ định chờ
        </p>
      )}
      {duty && !duty.ready && (
        <button
          className="rounded-xl bg-blue-700 p-3 text-white"
          onClick={async () => {
            try {
              const res = await portalFetch(
                "/rooms/shifts/" + duty.shift + "/check-in",
                { method: "POST" },
              );
              if (!res.ok) throw Error();
              reload((n) => n + 1);
            } catch {
              setError("Không nhận được ca. Hãy kiểm tra lại phân công.");
            }
          }}
        >
          Nhận ca
        </button>
      )}
      <button className="p-3 underline" onClick={() => reload((n) => n + 1)}>
        Làm mới
      </button>
      <button
        className="p-3 underline"
        onClick={() => {
          signOutPortalSession();
          router.replace("/login/staff");
        }}
      >
        Đăng xuất
      </button>
    </main>
  );
}
