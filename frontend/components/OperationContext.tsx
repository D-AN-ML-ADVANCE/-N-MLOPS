"use client";

import { useEffect, useState } from "react";
import { portalFetch, usePortalSession } from "@/lib/auth";
import type { Locale } from "@/lib/i18n";

export type OperationContext = {
  enabled: boolean;
  preparing?: boolean;
  role: string;
  doctor_id: number | null;
  department_id: number | null;
  department_code?: string | null;
  user_id: number;
  capabilities: string[];
};

export const operationCopy: Record<Locale, { conflict: string; link: string }> = {
  en: { conflict: "Availability changed. Check the latest status before trying again.", link: "No linked doctor. Contact your hospital manager." },
  vi: { conflict: "Trạng thái đã thay đổi. Kiểm tra trạng thái mới trước khi thử lại.", link: "Chưa liên kết bác sĩ. Hãy liên hệ quản lý bệnh viện." },
  hi: { conflict: "उपलब्धता बदल गई है। दोबारा प्रयास से पहले नई स्थिति देखें।", link: "कोई डॉक्टर लिंक नहीं है। अस्पताल प्रबंधक से संपर्क करें।" },
  fr: { conflict: "La disponibilité a changé. Vérifiez le statut avant de réessayer.", link: "Aucun médecin associé. Contactez la direction de l’hôpital." },
  es: { conflict: "La disponibilidad cambió. Revise el estado antes de volver a intentarlo.", link: "No hay médico vinculado. Contacte con la dirección del hospital." },
  zh: { conflict: "出诊状态已更改，请检查最新状态后重试。", link: "尚未关联医生，请联系医院管理员。" },
};

export function useOperationContext() {
  const session = usePortalSession();
  const [result, setResult] = useState<{token: string; context: OperationContext | null}>();
  useEffect(() => {
    if (!session) return;
    let active = true;
    let pending = false;
    async function load() {
      if (!session || pending) return;
      pending = true;
      try {
        const response = await portalFetch("/operations/me");
        if (!response.ok) throw new Error();
        const context: OperationContext = await response.json();
        if (context.role !== session.role || typeof context.enabled !== "boolean" || !Array.isArray(context.capabilities)) throw new Error();
        if (active) setResult({token: session.token, context});
      } catch {
        if (active) setResult({token: session.token, context: null});
      } finally {
        pending = false;
      }
    }
    void load();
    window.addEventListener("queueless:forbidden", load);
    window.addEventListener("focus", load);
    return () => {
      active = false;
      window.removeEventListener("queueless:forbidden", load);
      window.removeEventListener("focus", load);
    };
  }, [session]);
  return result && result.token === session?.token ? result.context : undefined;
}
