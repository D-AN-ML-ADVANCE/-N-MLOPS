"use client";
import { useDuty } from "@/lib/DutyGate";
import { useEffect, useState } from "react";
import { portalFetch } from "@/lib/auth";
import { completeClinicalStep } from "@/lib/rooms";

type Step = {
  id: number;
  token: number;
  visit: number;
  name: string;
  type: string;
  note: string | null;
};

export default function RoomOrders() {
  const duty = useDuty();
  const [items, setItems] = useState<Step[]>([]);
  const [status, setStatus] = useState("");
  const [pending, setPending] = useState<number | null>(null);
  const [revision, refresh] = useState(0);
  useEffect(() => {
    let stopped = false;
    async function load() {
      try {
        const res = await portalFetch("/operations/orders", {
          cache: "no-store",
        });
        if (!res.ok) throw Error();
        const data = await res.json();
        if (!stopped) setItems(data);
      } catch {
        if (!stopped) {
          setItems([]);
          setStatus("Không tải được chỉ định tại phòng.");
        }
      }
    }
    void load();
    const timer = setInterval(load, 15000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [revision]);
  return (
    <section className="mb-5 rounded-2xl border border-border bg-surface p-5">
      <h2 className="font-semibold">Chỉ định tại phòng · {items.length}</h2>
      <p role="status">{status}</p>
      {items.map((s) => (
        <div
          key={s.id}
          className="my-3 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3"
        >
          <span>
            #{s.token} · {s.name} · ID {s.visit} · {s.type} {s.note}
          </span>
          <button
            className="min-h-11 rounded-xl bg-blue-700 px-3 text-white"
            disabled={pending !== null || duty?.blocked.includes("return")}
            onClick={async () => {
              if (
                !window.confirm(
                  "Đã đối chiếu người bệnh và có kết quả cho chỉ định #" +
                    s.id +
                    "?",
                )
              )
                return;
              setPending(s.id);
              try {
                await completeClinicalStep(s.id);
                setStatus("Đã trả kết quả #" + s.id);
              } catch {
                setStatus(
                  "Không thể trả kết quả. Kiểm tra phân công và tải lại.",
                );
              } finally {
                setPending(null);
                refresh((v) => v + 1);
              }
            }}
          >
            Xác nhận kết quả
          </button>
        </div>
      ))}
    </section>
  );
}
