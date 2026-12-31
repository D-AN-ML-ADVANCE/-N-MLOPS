"use client";

import { HOSPITAL_TIME_ZONE } from "@/lib/format";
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
  employee_name: string;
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
  const [masked, setMasked] = useState(false);
  const [error, setError] = useState("");
  const [revision, reload] = useState(0);
  useEffect(() => {
    let cancelled = false;
    let request: AbortController | undefined;
    let last = "";
    let delay = 1000;
    let timer: ReturnType<typeof setTimeout>;
    function resume() {
      clearTimeout(timer);
      if (document.hidden) {
        setMasked(true);
        request?.abort();
        request = undefined;
        return;
      }
      if (!request) void refresh();
    }
    async function refresh() {
      if (document.hidden || cancelled) return;
      const active = new AbortController();
      request = active;
      const timeout = setTimeout(() => active.abort(), 2500);
      try {
        const res = await portalFetch("/operations/me", {
          cache: "no-store",
          signal: request.signal,
        });
        if (!res.ok) throw Error();
        const { duty: current }: { duty: Duty | null } = await res.json();
        if (cancelled || request !== active) return;
        setMasked(false);
        setError("");
        delay = current?.ready ? 1000 : 2500;
        const signature = JSON.stringify(current);
        if (signature === last) return;
        last = signature;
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
        if (!cancelled && request === active) {
          last = "";
          setDuty(null);
          setError("Không tải được phân công ca.");
        }
      } finally {
        clearTimeout(timeout);
        if (request === active) {
          request = undefined;
          if (!cancelled) timer = setTimeout(refresh, delay);
        }
      }
    }
    void refresh();
    window.addEventListener("focus", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      cancelled = true;
      request?.abort();
      clearTimeout(timer);
      window.removeEventListener("focus", resume);
      document.removeEventListener("visibilitychange", resume);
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
          {new Date(duty.end).toLocaleTimeString("vi-VN", {
            timeZone: HOSPITAL_TIME_ZONE,
          })}
        </p>
        <div hidden={masked} className={masked ? "hidden" : "contents"}>
          {children}
        </div>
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
