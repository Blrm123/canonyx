"use client";

import { UserButton } from "@clerk/nextjs";
import { Header } from "@/components/Layouts/header";
import { useSidebarContext } from "@/components/Layouts/sidebar/sidebar-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  Bot,
  LayoutDashboard,
  MessageSquare,
  Radio,
  ScrollText,
  Settings,
  ShieldAlert,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";

type AttackType = "dos" | "spoof" | "replay";
type Severity = "low" | "medium" | "high";
type ActionCategory = "alerts" | "safety" | "network";
type ActionStatus = "success" | "failed" | "in-progress";
type TimeRange = "all" | "today" | "last24" | "last7";

type TimelineAction = {
  id: string;
  time: string;
  action: string;
  reason: string;
  nodes: string[];
  status: ActionStatus;
  category: ActionCategory;
  explanation: string;
  logs: string[];
  beforeState: string;
  afterState: string;
  responseTime: string;
};

type IncidentBlock = {
  incidentId: string;
  attackType: AttackType;
  severity: Severity;
  startedAtISO: string;
  timeline: TimelineAction[];
};

type ActionDetail = {
  incident: IncidentBlock;
  item: TimelineAction;
};

const COLORS = {
  bg: "#050510",
  card: "#0d1424",
  border: "#1e3a5f",
  cyan: "#00c8ff",
  red: "#ef4444",
  amber: "#f59e0b",
  green: "#22c55e",
  text: "#f0f4ff",
  muted: "#4a6080",
};

const MONO_STYLE = {
  fontFamily:
    '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
} as const;

const NAV_ITEMS = [
  { icon: LayoutDashboard, label: "Dashboard", href: "/dashboard" },
  { icon: Radio, label: "Live Monitor", href: "/monitor" },
  { icon: MessageSquare, label: "AI Chat", href: "/chat" },
  { icon: ScrollText, label: "Attack History", href: "/history" },
  { icon: Bot, label: "Agent Actions", href: "/actions", active: true },
  { icon: Settings, label: "Settings" },
];

const INITIAL_INCIDENTS: IncidentBlock[] = [];

const SEVERITY_RANK: Record<Severity, number> = {
  low: 1,
  medium: 2,
  high: 3,
};

const hasClerkConfig = !!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
const ANCHOR_TIME = Date.parse("2026-04-18T23:59:59Z");

function nowClock() {
  const d = new Date();
  const hh = d.getHours().toString().padStart(2, "0");
  const mm = d.getMinutes().toString().padStart(2, "0");
  const ss = d.getSeconds().toString().padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

export default function ActionsPage() {
  const { isOpen, isMobile, setIsOpen } = useSidebarContext();

  const [incidents, setIncidents] = useState<IncidentBlock[]>(INITIAL_INCIDENTS);
  const [attackTypeFilter, setAttackTypeFilter] = useState<"all" | AttackType>("all");
  const [severityFilter, setSeverityFilter] = useState<"all" | Severity>("all");
  const [actionTypeFilter, setActionTypeFilter] = useState<"all" | ActionCategory>("all");
  const [timeRange, setTimeRange] = useState<TimeRange>("all");
  const [selectedDetail, setSelectedDetail] = useState<ActionDetail | null>(null);

  useEffect(() => {
    async function fetchActions() {
      try {
        const { data, error } = await supabase.from('agent_actions').select('*').order('id', { ascending: false });
        if (data) {
          // Group individual actions into mock incident blocks for UI
          const blocks: Record<string, IncidentBlock> = {};

          data.forEach((row: any) => {
            // We generate a grouped date key to cluster them logically
            const ts = row.timestamp || new Date().toISOString();
            const dateKey = ts.split("T")[0];

            if (!blocks[dateKey]) {
              blocks[dateKey] = {
                incidentId: `ACT-SESSION-${dateKey}`,
                attackType: "dos",
                severity: "high",
                startedAtISO: ts,
                timeline: []
              };
            }

            blocks[dateKey].timeline.push({
              id: row.id.toString(),
              time: ts.split("T")[1]?.substring(0, 8) || "00:00:00",
              action: row.tool_name,
              reason: "Autonomous Agent Tool Executed",
              nodes: ["System Bus", "Agent Controller"],
              status: "success",
              category: row.tool_name.toLowerCase().includes("alert") ? "alerts" : "safety",
              explanation: row.tool_result,
              logs: [row.tool_result],
              beforeState: "Pending Context",
              afterState: "Tool Executed",
              responseTime: "Agent Response"
            });
          });

          setIncidents(Object.values(blocks));
        }
      } catch (e: any) {
        console.error("Supabase Actions Fetch Error:", e);
      }
    }

    fetchActions();

    const channel = supabase.channel('actions_changes')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'agent_actions' }, (payload: any) => {
        fetchActions();
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); }
  }, []);

  const filteredIncidents = useMemo(() => {
    return incidents
      .filter((incident) => {
        if (attackTypeFilter !== "all" && incident.attackType !== attackTypeFilter) return false;
        if (severityFilter !== "all" && incident.severity !== severityFilter) return false;

        if (timeRange === "today") {
          const todayStart = Date.parse("2026-04-18T00:00:00Z");
          const ts = Date.parse(incident.startedAtISO);
          if (ts < todayStart || ts > ANCHOR_TIME) return false;
        }

        if (timeRange === "last24") {
          const since = ANCHOR_TIME - 24 * 60 * 60 * 1000;
          const ts = Date.parse(incident.startedAtISO);
          if (ts < since || ts > ANCHOR_TIME) return false;
        }

        if (timeRange === "last7") {
          const since = ANCHOR_TIME - 7 * 24 * 60 * 60 * 1000;
          const ts = Date.parse(incident.startedAtISO);
          if (ts < since || ts > ANCHOR_TIME) return false;
        }

        return true;
      })
      .map((incident) => {
        const timeline =
          actionTypeFilter === "all"
            ? incident.timeline
            : incident.timeline.filter((item) => item.category === actionTypeFilter);

        return {
          ...incident,
          timeline,
        };
      })
      .filter((incident) => incident.timeline.length > 0)
      .sort((a, b) => {
        const sev = SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity];
        if (sev !== 0) return sev;
        return Date.parse(b.startedAtISO) - Date.parse(a.startedAtISO);
      });
  }, [actionTypeFilter, attackTypeFilter, incidents, severityFilter, timeRange]);

  const systemStatus = useMemo(() => {
    const hasActive = incidents.some((incident) =>
      incident.timeline.some((item) => item.status === "in-progress"),
    );
    return hasActive ? "Under Attack" : "Secure";
  }, [incidents]);

  return (
    <div className="ids-page min-h-screen bg-[#050510] text-[#f0f4ff]">
      {isMobile && isOpen ? (
        <div
          className="fixed inset-0 z-40 bg-black/50"
          onClick={() => setIsOpen(false)}
          aria-hidden="true"
        />
      ) : null}

      <aside
        className={`fixed left-0 top-0 h-screen overflow-hidden border-r border-[#1e3a5f] bg-[#0a0e1a] transition-all duration-200 ${isOpen ? "w-[240px] p-4" : "w-0 p-0"
          } ${isMobile ? "z-50" : "z-30"}`}
      >
        <div className="flex h-full min-w-[208px] flex-col">
          <div>
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-6 w-6 text-[#00c8ff]" />
              <span className="text-lg font-bold text-white">VehicleIDS</span>
            </div>

            <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-[#1e3a5f] bg-[#0d1424] px-3 py-1 text-xs text-[#f0f4ff]">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#22c55e] opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[#22c55e]" />
              </span>
              System Active
            </div>

            <nav className="mt-6 space-y-2">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                if (item.href) {
                  return (
                    <Link
                      key={item.label}
                      href={item.href}
                      className={`flex w-full items-center gap-3 rounded-lg px-4 py-2.5 text-left text-sm transition-colors ${item.active
                        ? "border-l-2 border-[#00c8ff] bg-[#00c8ff]/10 text-[#00c8ff]"
                        : "text-[#f0f4ff] hover:bg-[#1e3a5f]"
                        }`}
                    >
                      <Icon className="h-4 w-4" />
                      {item.label}
                    </Link>
                  );
                }

                return (
                  <button
                    key={item.label}
                    className="flex w-full items-center gap-3 rounded-lg px-4 py-2.5 text-left text-sm text-[#f0f4ff] transition-colors hover:bg-[#1e3a5f]"
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="mt-auto space-y-3">
            <Card className="p-3">
              <p className="text-xs text-[#4a6080]">Orchestrator</p>
              <div className="mt-2 flex items-center gap-2 text-sm text-[#f0f4ff]">
                <span className="h-2 w-2 rounded-full bg-[#22c55e]" />
                Active
              </div>
            </Card>

            <div className="rounded-lg border border-[#1e3a5f] bg-[#0d1424] p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#4a6080]">Operator</span>
                {hasClerkConfig ? (
                  <UserButton />
                ) : (
                  <div className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#1e3a5f] bg-[#050510] text-xs font-semibold text-[#00c8ff]">
                    OP
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </aside>

      <main
        className={`min-h-screen overflow-y-auto transition-[margin] duration-200 ${isMobile ? "ml-0" : isOpen ? "ml-[240px]" : "ml-0"
          }`}
      >
        <Header />

        <div className="p-6">
          <ActionsHeader systemStatus={systemStatus} />

          <FilterBar
            attackTypeFilter={attackTypeFilter}
            severityFilter={severityFilter}
            actionTypeFilter={actionTypeFilter}
            timeRange={timeRange}
            onAttackTypeChange={setAttackTypeFilter}
            onSeverityChange={setSeverityFilter}
            onActionTypeChange={setActionTypeFilter}
            onTimeRangeChange={setTimeRange}
            onReset={() => {
              setAttackTypeFilter("all");
              setSeverityFilter("all");
              setActionTypeFilter("all");
              setTimeRange("all");
            }}
          />

          <div className="mt-4 space-y-4">
            {filteredIncidents.length === 0 ? (
              <Card className="p-6 text-center text-[#4a6080]">
                No action flows match current filters.
              </Card>
            ) : (
              filteredIncidents.map((incident) => (
                <IncidentCard
                  key={incident.incidentId}
                  incident={incident}
                  onSelect={(item) => setSelectedDetail({ incident, item })}
                />
              ))
            )}
          </div>
        </div>

        <AnimatePresence>
          {selectedDetail ? (
            <ActionDetailModal
              detail={selectedDetail}
              onClose={() => setSelectedDetail(null)}
            />
          ) : null}
        </AnimatePresence>
      </main>
    </div>
  );
}

function ActionsHeader({ systemStatus }: { systemStatus: "Secure" | "Under Attack" }) {
  const statusClass =
    systemStatus === "Secure"
      ? "border-[#22c55e]/60 bg-[#22c55e]/15 text-[#22c55e]"
      : "border-[#ef4444]/60 bg-[#ef4444]/15 text-[#ef4444]";

  return (
    <div className="rounded-xl border border-[#1e3a5f] bg-[#0d1424] p-4">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-3">
          <Link href="/monitor">
            <Button variant="ghost" size="sm" className="text-[#f0f4ff] hover:bg-[#1e3a5f]/40">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>

          <div>
            <h1 className="text-[28px] font-medium text-[#f0f4ff]">Agent Actions Center</h1>
            <p className="mt-1 text-[13px] text-[#4a6080]">
              Autonomous decisions and system responses
            </p>
          </div>
        </div>

        <Badge className={statusClass}>{systemStatus}</Badge>
      </div>
    </div>
  );
}

function FilterBar({
  attackTypeFilter,
  severityFilter,
  actionTypeFilter,
  timeRange,
  onAttackTypeChange,
  onSeverityChange,
  onActionTypeChange,
  onTimeRangeChange,
  onReset,
}: {
  attackTypeFilter: "all" | AttackType;
  severityFilter: "all" | Severity;
  actionTypeFilter: "all" | ActionCategory;
  timeRange: TimeRange;
  onAttackTypeChange: (value: "all" | AttackType) => void;
  onSeverityChange: (value: "all" | Severity) => void;
  onActionTypeChange: (value: "all" | ActionCategory) => void;
  onTimeRangeChange: (value: TimeRange) => void;
  onReset: () => void;
}) {
  return (
    <Card className="mt-4 p-4">
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
        <SelectControl
          label="Attack Type"
          value={attackTypeFilter}
          onChange={(value) => onAttackTypeChange(value as "all" | AttackType)}
          options={[
            { label: "All", value: "all" },
            { label: "DoS", value: "dos" },
            { label: "Spoof", value: "spoof" },
            { label: "Replay", value: "replay" },
          ]}
        />

        <SelectControl
          label="Severity"
          value={severityFilter}
          onChange={(value) => onSeverityChange(value as "all" | Severity)}
          options={[
            { label: "All", value: "all" },
            { label: "Low", value: "low" },
            { label: "Medium", value: "medium" },
            { label: "High", value: "high" },
          ]}
        />

        <SelectControl
          label="Action Type"
          value={actionTypeFilter}
          onChange={(value) => onActionTypeChange(value as "all" | ActionCategory)}
          options={[
            { label: "All", value: "all" },
            { label: "Alerts", value: "alerts" },
            { label: "Safety Actions", value: "safety" },
            { label: "Network Controls", value: "network" },
          ]}
        />

        <SelectControl
          label="Time Range"
          value={timeRange}
          onChange={(value) => onTimeRangeChange(value as TimeRange)}
          options={[
            { label: "All Time", value: "all" },
            { label: "Today", value: "today" },
            { label: "Last 24h", value: "last24" },
            { label: "Last 7 days", value: "last7" },
          ]}
        />

        <div className="flex items-end">
          <Button
            variant="outline"
            className="w-full border-[#1e3a5f] text-[#f0f4ff] hover:bg-[#1e3a5f]/30"
            onClick={onReset}
          >
            Reset Filters
          </Button>
        </div>
      </div>
    </Card>
  );
}

function SelectControl({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ label: string; value: string }>;
}) {
  return (
    <div>
      <label className="mb-1 block text-xs text-[#4a6080]">{label}</label>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-md border border-[#1e3a5f] bg-[#050510] px-3 py-2 text-sm text-[#f0f4ff] outline-none"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function IncidentCard({
  incident,
  onSelect,
}: {
  incident: IncidentBlock;
  onSelect: (item: TimelineAction) => void;
}) {
  const attackLabel =
    incident.attackType === "dos"
      ? "DoS"
      : incident.attackType === "spoof"
        ? "Spoof"
        : "Replay";

  const severityClass =
    incident.severity === "high"
      ? "border-[#ef4444]/60 bg-[#ef4444]/15 text-[#ef4444]"
      : incident.severity === "medium"
        ? "border-[#f59e0b]/60 bg-[#f59e0b]/15 text-[#f59e0b]"
        : "border-[#22c55e]/60 bg-[#22c55e]/15 text-[#22c55e]";

  return (
    <Card className="p-4">
      <div className="mb-4 flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <Badge className="border-[#1e3a5f] bg-[#050510] text-[#00c8ff]" style={MONO_STYLE}>
            {incident.incidentId}
          </Badge>
          <Badge className="border-[#1e3a5f] bg-[#050510] text-[#f0f4ff]">{attackLabel}</Badge>
          <Badge className={severityClass}>{incident.severity.toUpperCase()}</Badge>
        </div>

        <span className="text-xs text-[#4a6080]" style={MONO_STYLE}>
          Started: {incident.startedAtISO.replace("T", " ").replace("Z", "")}
        </span>
      </div>

      <Timeline incident={incident} onSelect={onSelect} />
    </Card>
  );
}

function Timeline({
  incident,
  onSelect,
}: {
  incident: IncidentBlock;
  onSelect: (item: TimelineAction) => void;
}) {
  return (
    <div className="space-y-3">
      {incident.timeline.map((item, index) => (
        <TimelineItem
          key={item.id}
          item={item}
          isLast={index === incident.timeline.length - 1}
          onClick={() => onSelect(item)}
        />
      ))}
    </div>
  );
}

function TimelineItem({
  item,
  isLast,
  onClick,
}: {
  item: TimelineAction;
  isLast: boolean;
  onClick: () => void;
}) {
  const dotColor =
    item.status === "success"
      ? COLORS.green
      : item.status === "failed"
        ? COLORS.red
        : COLORS.amber;

  const statusClass =
    item.status === "success"
      ? "border-[#22c55e]/60 bg-[#22c55e]/15 text-[#22c55e]"
      : item.status === "failed"
        ? "border-[#ef4444]/60 bg-[#ef4444]/15 text-[#ef4444]"
        : "border-[#f59e0b]/60 bg-[#f59e0b]/15 text-[#f59e0b]";

  return (
    <div className="flex gap-3">
      <div className="flex w-6 shrink-0 flex-col items-center">
        <span className="mt-1 h-3 w-3 rounded-full" style={{ backgroundColor: dotColor }} />
        {!isLast ? <span className="mt-1 h-full w-px bg-[#1e3a5f]" /> : null}
      </div>

      <button
        type="button"
        onClick={onClick}
        className="mb-1 w-full rounded-lg border border-[#1e3a5f] bg-[#050510] p-3 text-left transition-colors hover:border-[#00c8ff]/60"
      >
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-xs text-[#4a6080]" style={MONO_STYLE}>
              [{item.time}]
            </p>
            <p className="mt-1 text-sm font-medium text-[#f0f4ff]">{item.action}</p>
          </div>
          <Badge className={statusClass}>{item.status.toUpperCase()}</Badge>
        </div>

        <p className="mt-2 text-sm text-[#f0f4ff]">
          <span className="text-[#4a6080]">Trigger Reason: </span>
          {item.reason}
        </p>

        <p className="mt-1 text-sm text-[#f0f4ff]">
          <span className="text-[#4a6080]">Affected Components: </span>
          {item.nodes.join(", ")}
        </p>

        <p className="mt-1 text-sm text-[#00c8ff]">{item.explanation}</p>
      </button>
    </div>
  );
}

function ActionDetailModal({
  detail,
  onClose,
}: {
  detail: ActionDetail;
  onClose: () => void;
}) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[80] bg-black/60 px-4 py-6"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 16, scale: 0.98 }}
        className="mx-auto h-full w-full max-w-3xl overflow-hidden rounded-xl border border-[#1e3a5f] bg-[#0d1424]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#1e3a5f] px-5 py-4">
          <div>
            <h2 className="text-lg text-[#f0f4ff]">{detail.item.action}</h2>
            <p className="mt-1 text-xs text-[#4a6080]" style={MONO_STYLE}>
              {detail.incident.incidentId} | {detail.item.time}
            </p>
          </div>

          <button
            onClick={onClose}
            className="rounded-md border border-[#1e3a5f] p-2 text-[#f0f4ff] transition-colors hover:bg-[#1e3a5f]/40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <ScrollArea className="h-[calc(100%-73px)] p-5">
          <div className="space-y-4">
            <Card className="p-4">
              <p className="text-xs uppercase tracking-[0.14em] text-[#4a6080]">Full Explanation</p>
              <p className="mt-2 text-sm text-[#f0f4ff]">{detail.item.explanation}</p>
              <p className="mt-2 text-sm text-[#f0f4ff]">
                <span className="text-[#4a6080]">Trigger Reason: </span>
                {detail.item.reason}
              </p>
            </Card>

            <Card className="p-4">
              <p className="text-xs uppercase tracking-[0.14em] text-[#4a6080]">System State Before / After</p>
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                <div className="rounded-md border border-[#1e3a5f] bg-[#050510] p-3">
                  <p className="text-[10px] uppercase tracking-[0.14em] text-[#4a6080]">Before</p>
                  <p className="mt-1 text-sm text-[#f0f4ff]">{detail.item.beforeState}</p>
                </div>
                <div className="rounded-md border border-[#1e3a5f] bg-[#050510] p-3">
                  <p className="text-[10px] uppercase tracking-[0.14em] text-[#4a6080]">After</p>
                  <p className="mt-1 text-sm text-[#f0f4ff]">{detail.item.afterState}</p>
                </div>
              </div>
            </Card>

            <Card className="p-4">
              <p className="text-xs uppercase tracking-[0.14em] text-[#4a6080]">Related Logs</p>
              <ul className="mt-3 space-y-2" style={MONO_STYLE}>
                {detail.item.logs.map((log) => (
                  <li key={log} className="rounded-md border border-[#1e3a5f] bg-[#050510] px-3 py-2 text-xs text-[#f0f4ff]">
                    {log}
                  </li>
                ))}
              </ul>
            </Card>

            <Card className="p-4">
              <p className="text-xs uppercase tracking-[0.14em] text-[#4a6080]">Response Metrics</p>
              <p className="mt-2 text-sm text-[#f0f4ff]" style={MONO_STYLE}>
                Response Time: {detail.item.responseTime}
              </p>
            </Card>
          </div>
        </ScrollArea>
      </motion.div>
    </motion.div>
  );
}
