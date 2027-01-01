"use client";

import { useI18n } from "@/lib/i18n";
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";

export type AnalyticsData = {
  department_workload: { name: string; code: string; waiting: number; completed: number; total: number }[];
  priority_distribution: { priority: string; count: number }[];
  hourly_patient_flow: { hour: string; patients: number; capacity: number }[];
  doctor_utilization: {
    id: number;
    doctor: string;
    department: string;
    room: string;
    is_available: boolean;
    patients_served: number;
    pending_queue: number;
    utilization_pct: number;
  }[];
};

export type DemoWeek = {
  week: number;
  requested: number;
  admitted: number;
  refused: number;
  satisfaction: number;
  morale: number;
};

export function FlowChart({ data }: { data: AnalyticsData["hourly_patient_flow"] }) {
  const { t } = useI18n();
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }} title={t("admin.flowChartTitle")} desc={t("admin.flowChartDesc")} aria-label={t("admin.flowChartTitle")}>
        <defs>
          <linearGradient id="patientFlow" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#2563eb" stopOpacity={0.4} />
            <stop offset="95%" stopColor="#2563eb" stopOpacity={0.0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
        <XAxis dataKey="hour" tick={{ fontSize: 11, fill: "#64748b" }} />
        <YAxis tick={{ fontSize: 11, fill: "#64748b" }} />
        <Tooltip
          contentStyle={{
            backgroundColor: "#ffffff",
            borderRadius: "12px",
            border: "1px solid #e2e8f0",
            fontSize: "12px",
          }}
        />
        <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "10px" }} formatter={(value) => <span className="font-semibold text-ink-muted">{value}</span>} />
        <Area
          type="monotone"
          dataKey="patients"
          name={t("admin.seriesPatientIntake")}
          stroke="#2563eb"
          strokeWidth={3}
          fillOpacity={1}
          fill="url(#patientFlow)"
        />
        <Area
          type="monotone"
          dataKey="capacity"
          name={t("admin.seriesCapacity")}
          stroke="#94a3b8"
          strokeDasharray="4 4"
          fill="transparent"
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function PriorityChart({ data, colors }: { data: AnalyticsData["priority_distribution"]; colors: string[] }) {
  const { t } = useI18n();
  return (
    <ResponsiveContainer width="100%" height="100%">
      <PieChart title={t("admin.priorityChartTitle")} desc={t("admin.priorityChartDesc")} aria-label={t("admin.priorityChartTitle")}>
        <Pie
          data={data}
          dataKey="count"
          nameKey="priority"
          cx="50%"
          cy="50%"
          innerRadius={50}
          outerRadius={75}
          paddingAngle={3}
          rootTabIndex={-1}
        >
          {data.map((entry, index) => (
            <Cell key={`cell-${index}`} fill={colors[index % colors.length]} />
          ))}
        </Pie>
        <Tooltip
          contentStyle={{
            backgroundColor: "#ffffff",
            borderRadius: "12px",
            border: "1px solid #e2e8f0",
            fontSize: "12px",
          }}
        />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function WorkloadChart({ data, deptLabel }: { data: AnalyticsData["department_workload"]; deptLabel: (code: string, fallback: string) => string }) {
  const { t } = useI18n();
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart
        title={t("admin.workloadChartTitle")}
        desc={t("admin.workloadChartDesc")}
        aria-label={t("admin.workloadChartTitle")}
        data={data.map((d) => ({
          ...d,
          name: deptLabel(d.code, d.name),
        }))}
        margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
      >
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
        <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#64748b" }} />
        <YAxis tick={{ fontSize: 11, fill: "#64748b" }} />
        <Tooltip
          contentStyle={{
            backgroundColor: "#ffffff",
            borderRadius: "12px",
            border: "1px solid #e2e8f0",
            fontSize: "12px",
          }}
        />
        <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "10px" }} formatter={(value) => <span className="font-semibold text-ink-muted">{value}</span>} />
        <Bar dataKey="waiting" name={t("admin.statWaiting")} fill="#3b82f6" radius={[6, 6, 0, 0]} />
        <Bar dataKey="completed" name={t("admin.statCompleted")} fill="#10b981" radius={[6, 6, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function DemandChart({ data }: { data: DemoWeek[] }) {
  const { t } = useI18n();
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} title={t("admin.demandChartTitle")} desc={t("admin.demandChartDesc")} aria-label={t("admin.demandChartTitle")}>
        <defs>
          <linearGradient id="demoRequested" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.35} />
            <stop offset="100%" stopColor="#3b82f6" stopOpacity={0.02} />
          </linearGradient>
          <linearGradient id="demoAdmitted" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10b981" stopOpacity={0.35} />
            <stop offset="100%" stopColor="#10b981" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" />
        <XAxis dataKey="week" tick={{ fontSize: 11, fill: "#64748b" }} />
        <YAxis tick={{ fontSize: 11, fill: "#64748b" }} />
        <Tooltip
          contentStyle={{
            backgroundColor: "#ffffff",
            borderRadius: "12px",
            border: "1px solid #e2e8f0",
            fontSize: "12px",
          }}
        />
        <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "10px" }} formatter={(value) => <span className="font-semibold text-ink-muted">{value}</span>} />
        <Area
          type="monotone"
          dataKey="requested"
          name={t("admin.seriesRequested")}
          stroke="#3b82f6"
          fill="url(#demoRequested)"
          strokeWidth={2}
        />
        <Area
          type="monotone"
          dataKey="admitted"
          name={t("admin.seriesAdmitted")}
          stroke="#10b981"
          fill="url(#demoAdmitted)"
          strokeWidth={2}
        />
        <Area
          type="monotone"
          dataKey="refused"
          name={t("admin.seriesRefused")}
          stroke="#f59e0b"
          fill="transparent"
          strokeWidth={2}
          strokeDasharray="4 3"
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
