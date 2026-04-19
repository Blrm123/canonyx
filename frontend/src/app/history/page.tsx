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
  Download,
  LayoutDashboard,
  MessageSquare,
  Radio,
  ScrollText,
  Search,
  Settings,
  ShieldAlert,
  X,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { useRouter } from "next/navigation";

type AttackType = "dos" | "spoof" | "replay";
type Severity = "low" | "medium" | "high";
type IncidentStatus = "resolved" | "ongoing";
type DateRange = "all" | "today" | "last7" | "custom";
type SortOption = "newest" | "oldest" | "severity";

type Incident = {
  id: string;
  timestampISO: string;
  timestampLabel: string;
  attackType: AttackType;
  severity: Severity;
  affectedNodes: string[];
  reason: string;
  actions: string[];
  status: IncidentStatus;
  logs: string[];
  responseTime: string;
  timeline: string[];
  severityExplanation: string;
  outcome: "neutralized" | "escalated";
  raw_data: string;
  raw_parameters?: any;
  optimized_parameters?: any;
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
  { icon: ScrollText, label: "Attack History", href: "/history", active: true },
  { icon: Bot, label: "Agent Actions", href: "/actions" },
  { icon: Settings, label: "Settings" },
];

const hasClerkConfig = !!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;

const INITIAL_DUMMY_INCIDENTS: Incident[] = [];

const SEVERITY_RANK: Record<Severity, number> = {
  high: 3,
  medium: 2,
  low: 1,
};

const ATTACK_TYPE_LABEL: Record<AttackType, string> = {
  dos: "DoS",
  spoof: "Spoofing",
  replay: "Replay",
};

const ANCHOR_TIME = Date.now();

export default function HistoryPage() {
  const { isOpen, isMobile, setIsOpen } = useSidebarContext();

  const router = useRouter();
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function fetchAttacks(isSilent = false) {
      try {
        if (!isSilent) setIsLoading(true);
        const { data, error } = await supabase.from('attacks').select('*').order('id', { ascending: false });
        if (error) {
          console.error("History fetch error:", error.message);
          setIsLoading(false);
          return;
        }
        if (data) {
          console.log(`History fetched ${data.length} records`);
          const mapped: Incident[] = data.map((row: any) => ({
            id: `INC-${row.id.toString()}`,
            timestampISO: row.created_at,
            timestampLabel: row.timestamp || new Date(row.created_at).toLocaleTimeString(),
            attackType: (row.attack_type?.toLowerCase() as AttackType) || "dos",
            severity: (row.severity?.toLowerCase() as Severity) || "medium",
            affectedNodes: [`CAN ID: ${row.can_id || "Unknown"}`],
            reason: "Detected via Live ML Telemetry",
            actions: ["Agent Analysis Logged"],
            status: "resolved",
            logs: [row.agent_decision || "No decision"],
            responseTime: "0.0s",
            timeline: [row.agent_decision || "Tracking..."],
            severityExplanation: row.agent_decision || "",
            outcome: "neutralized",
            raw_data: row.data || "00 00 00",
            raw_parameters: row.raw_parameters,
            optimized_parameters: row.optimized_parameters
          }));
          setIncidents(mapped);
          setIsLoading(false);
        }
      } catch (e: any) {
        console.error("Supabase attacks fetch failed:", e);
        setIsLoading(false);
      }
    }
    fetchAttacks(false);

    const channel = supabase.channel('history_attacks_changes')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'attacks' }, (payload: any) => {
        console.log("History received realtime attack - refetching...");
        fetchAttacks(true);
      })
      .subscribe((status) => {
        console.log("History Realtime Subscription Status:", status);
      });

    // Fallback polling for network reliability
    const pollTimer = setInterval(() => fetchAttacks(true), 10000);

    return () => {
      clearInterval(pollTimer);
      supabase.removeChannel(channel);
    }
  }, []);

  const [search, setSearch] = useState("");
  const [attackTypeFilter, setAttackTypeFilter] = useState<"all" | AttackType>("all");
  const [severityFilter, setSeverityFilter] = useState<"all" | Severity>("all");
  const [nodeFilter, setNodeFilter] = useState<"all" | string>("all");
  const [dateRange, setDateRange] = useState<DateRange>("all");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [sortBy, setSortBy] = useState<SortOption>("newest");
  const [page, setPage] = useState(1);
  const [selectedIncident, setSelectedIncident] = useState<Incident | null>(null);

  const filteredIncidents = useMemo(() => {
    const searchTerm = search.trim().toLowerCase();

    const anchorDate = new Date(ANCHOR_TIME);
    const todayStart = Date.UTC(
      anchorDate.getUTCFullYear(),
      anchorDate.getUTCMonth(),
      anchorDate.getUTCDate(),
      0,
      0,
      0,
      0,
    );

    const fromCustom = customFrom ? Date.parse(`${customFrom}T00:00:00Z`) : null;
    const toCustom = customTo ? Date.parse(`${customTo}T23:59:59Z`) : null;

    const base = incidents.filter((incident) => {
      if (!searchTerm) return true;

      const haystack = [
        incident.id,
        ATTACK_TYPE_LABEL[incident.attackType],
        incident.attackType,
        incident.reason,
        incident.severity,
        incident.status,
        incident.affectedNodes.join(" "),
        incident.actions.join(" "),
        incident.logs.join(" "),
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(searchTerm);
    });

    return [...base].sort((a, b) => {
      if (sortBy === "oldest") return Date.parse(a.timestampISO) - Date.parse(b.timestampISO);
      if (sortBy === "severity") {
        const sevDiff = SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity];
        if (sevDiff !== 0) return sevDiff;
        return Date.parse(b.timestampISO) - Date.parse(a.timestampISO);
      }
      return Date.parse(b.timestampISO) - Date.parse(a.timestampISO);
    });
  }, [incidents, attackTypeFilter, customFrom, customTo, dateRange, nodeFilter, search, severityFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredIncidents.length / 8));
  const safePage = Math.min(page, totalPages);
  const paginatedIncidents = filteredIncidents.slice((safePage - 1) * 8, safePage * 8);

  const summary = useMemo(() => {
    const highCount = filteredIncidents.filter((item) => item.severity === "high").length;

    const nodeCounts = filteredIncidents.reduce<Record<string, number>>((acc, incident) => {
      incident.affectedNodes.forEach((node) => {
        acc[node] = (acc[node] || 0) + 1;
      });
      return acc;
    }, {});

    const typeCounts = filteredIncidents.reduce<Record<AttackType, number>>(
      (acc, incident) => {
        acc[incident.attackType] += 1;
        return acc;
      },
      { dos: 0, spoof: 0, replay: 0 },
    );

    const mostTargetedNode =
      Object.entries(nodeCounts).sort((a, b) => b[1] - a[1])[0]?.[0]?.toUpperCase() || "N/A";

    const mostCommonAttackType =
      Object.entries(typeCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || "dos";

    return {
      total: filteredIncidents.length,
      high: highCount,
      mostTargetedNode,
      mostCommonAttackType: ATTACK_TYPE_LABEL[mostCommonAttackType as AttackType],
    };
  }, [filteredIncidents]);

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
              <p className="text-xs text-[#4a6080]">Audit Store</p>
              <div className="mt-2 flex items-center gap-2 text-sm text-[#f0f4ff]">
                <span className="h-2 w-2 rounded-full bg-[#22c55e]" />
                Synced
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
          <HistoryHeader totalIncidents={incidents.length} />

          <SummaryStats
            total={summary.total}
            high={summary.high}
            mostTargetedNode={summary.mostTargetedNode}
            mostCommonAttackType={summary.mostCommonAttackType}
          />

          <FilterBar
            search={search}
            attackTypeFilter={attackTypeFilter}
            severityFilter={severityFilter}
            nodeFilter={nodeFilter}
            dateRange={dateRange}
            customFrom={customFrom}
            customTo={customTo}
            sortBy={sortBy}
            onSearchChange={(value) => {
              setSearch(value);
              setPage(1);
            }}
            onAttackTypeChange={(value) => {
              setAttackTypeFilter(value);
              setPage(1);
            }}
            onSeverityChange={(value) => {
              setSeverityFilter(value);
              setPage(1);
            }}
            onNodeChange={(value) => {
              setNodeFilter(value);
              setPage(1);
            }}
            onDateRangeChange={(value) => {
              setDateRange(value);
              setPage(1);
            }}
            onCustomFromChange={(value) => {
              setCustomFrom(value);
              setPage(1);
            }}
            onCustomToChange={(value) => {
              setCustomTo(value);
              setPage(1);
            }}
            onSortChange={(value) => {
              setSortBy(value);
              setPage(1);
            }}
            onReset={() => {
              setSearch("");
              setAttackTypeFilter("all");
              setSeverityFilter("all");
              setNodeFilter("all");
              setDateRange("all");
              setCustomFrom("");
              setCustomTo("");
              setSortBy("newest");
              setPage(1);
            }}
            filteredIncidents={filteredIncidents}
          />

          {isLoading ? (
            <div className="flex flex-col items-center justify-center p-20 text-[#4a6080]">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-t-[#00c8ff] mb-4" />
              <p>Fetching attack records from Supabase...</p>
            </div>
          ) : incidents.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-20 text-[#4a6080]">
              <ShieldAlert className="h-12 w-12 mb-4 opacity-50" />
              <p>No attacks found in database.</p>
              <Button
                variant="outline"
                className="mt-4 border-[#1e3a5f] text-white"
                onClick={() => window.location.reload()}
              >
                Retry Connection
              </Button>
            </div>
          ) : (
            <IncidentTable incidents={paginatedIncidents} onView={(incident) => {
              const prompt = `I am reviewing a historical ${incident.attackType.toUpperCase()} incident (ID: ${incident.id}). 
            
Details:
- Severity: ${incident.severity.toUpperCase()}
- Component: ${incident.affectedNodes[0]}
- Raw Data: ${incident.raw_data || "N/A"}
- Status: ${incident.status}
- Self Protection: ${incident.optimized_parameters ? `ACTIVE (Safe state enforced)` : "Inactive"}
- Speed Delta: ${incident.raw_parameters?.speed} -> ${incident.optimized_parameters?.speed} km/h
- RPM Delta: ${incident.raw_parameters?.rpm} -> ${incident.optimized_parameters?.rpm}

Please explain this detection and provide a post-mortem security analysis focusing on how the Protection Engine prevented physical damage.`;

              router.push(`/chat?attack=${incident.attackType}&message=${encodeURIComponent(prompt)}`);
            }} />
          )}

          <div className="mt-4 flex items-center justify-between text-sm text-[#4a6080]" style={MONO_STYLE}>
            <p>
              Showing {paginatedIncidents.length} of {filteredIncidents.length} filtered incidents
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                className="border-[#1e3a5f] text-[#f0f4ff] hover:bg-[#1e3a5f]/30"
                disabled={safePage <= 1}
                onClick={() => setPage((prev) => Math.max(1, prev - 1))}
              >
                Prev
              </Button>
              <span>
                Page {safePage} / {totalPages}
              </span>
              <Button
                variant="outline"
                className="border-[#1e3a5f] text-[#f0f4ff] hover:bg-[#1e3a5f]/30"
                disabled={safePage >= totalPages}
                onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
              >
                Next
              </Button>
            </div>
          </div>
        </div>

        <AnimatePresence>
          {selectedIncident ? (
            <IncidentDetailModal
              incident={selectedIncident}
              onClose={() => setSelectedIncident(null)}
            />
          ) : null}
        </AnimatePresence>
      </main>
    </div>
  );
}

function HistoryHeader({ totalIncidents }: { totalIncidents: number }) {
  return (
    <div className="rounded-xl border border-[#1e3a5f] bg-[#0d1424] p-4">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-3">
          <Link href="/dashboard">
            <Button variant="ghost" size="sm" className="text-[#f0f4ff] hover:bg-[#1e3a5f]/40">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>

          <div>
            <h1 className="text-[28px] font-medium text-[#f0f4ff]">Attack History & Logs</h1>
            <p className="mt-1 text-[13px] text-[#4a6080]">
              Audit trail of detected intrusions and AI responses
            </p>
          </div>
        </div>

        <Badge className="border-[#1e3a5f] bg-[#050510] px-3 py-1 text-[#00c8ff]" style={MONO_STYLE}>
          {totalIncidents} Incidents Recorded
        </Badge>
      </div>
    </div>
  );
}

function SummaryStats({
  total,
  high,
  mostTargetedNode,
  mostCommonAttackType,
}: {
  total: number;
  high: number;
  mostTargetedNode: string;
  mostCommonAttackType: string;
}) {
  const stats = [
    { label: "Total Attacks", value: `${total}`, color: COLORS.cyan },
    { label: "High Severity", value: `${high}`, color: COLORS.red },
    { label: "Most Targeted Node", value: mostTargetedNode, color: COLORS.amber },
    { label: "Most Common Attack", value: mostCommonAttackType, color: COLORS.green },
  ];

  return (
    <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
      {stats.map((item) => (
        <Card key={item.label} className="p-4">
          <p className="text-xs uppercase tracking-[0.14em] text-[#4a6080]">{item.label}</p>
          <p className="mt-2 text-2xl font-semibold" style={{ color: item.color, ...MONO_STYLE }}>
            {item.value}
          </p>
        </Card>
      ))}
    </div>
  );
}

function FilterBar({
  search,
  attackTypeFilter,
  severityFilter,
  nodeFilter,
  dateRange,
  customFrom,
  customTo,
  sortBy,
  onSearchChange,
  onAttackTypeChange,
  onSeverityChange,
  onNodeChange,
  onDateRangeChange,
  onCustomFromChange,
  onCustomToChange,
  onSortChange,
  onReset,
  filteredIncidents,
}: {
  search: string;
  attackTypeFilter: "all" | AttackType;
  severityFilter: "all" | Severity;
  nodeFilter: "all" | string;
  dateRange: DateRange;
  customFrom: string;
  customTo: string;
  sortBy: SortOption;
  onSearchChange: (value: string) => void;
  onAttackTypeChange: (value: "all" | AttackType) => void;
  onSeverityChange: (value: "all" | Severity) => void;
  onNodeChange: (value: "all" | string) => void;
  onDateRangeChange: (value: DateRange) => void;
  onCustomFromChange: (value: string) => void;
  onCustomToChange: (value: string) => void;
  onSortChange: (value: SortOption) => void;
  onReset: () => void;
  filteredIncidents: Incident[];
}) {
  return (
    <Card className="mt-4 p-4">
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <SearchInput value={search} onChange={onSearchChange} />
          <div className="flex items-center gap-2">
            <ExportButton format="csv" data={filteredIncidents} />
            <ExportButton format="json" data={filteredIncidents} />
            <Button
              variant="outline"
              className="border-[#1e3a5f] text-[#f0f4ff] hover:bg-[#1e3a5f]/30"
              onClick={onReset}
            >
              Reset
            </Button>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <SelectControl
            label="Attack Type"
            value={attackTypeFilter}
            onChange={(value) => onAttackTypeChange(value as "all" | AttackType)}
            options={[
              { value: "all", label: "All" },
              { value: "dos", label: "DoS" },
              { value: "spoof", label: "Spoofing" },
              { value: "replay", label: "Replay" },
            ]}
          />

          <SelectControl
            label="Severity"
            value={severityFilter}
            onChange={(value) => onSeverityChange(value as "all" | Severity)}
            options={[
              { value: "all", label: "All" },
              { value: "low", label: "Low" },
              { value: "medium", label: "Medium" },
              { value: "high", label: "High" },
            ]}
          />

          <SelectControl
            label="Date Range"
            value={dateRange}
            onChange={(value) => onDateRangeChange(value as DateRange)}
            options={[
              { value: "all", label: "All Time" },
              { value: "today", label: "Today" },
              { value: "last7", label: "Last 7 days" },
              { value: "custom", label: "Custom" },
            ]}
          />

          <SelectControl
            label="Node Affected"
            value={nodeFilter}
            onChange={(value) => onNodeChange(value)}
            options={[
              { value: "all", label: "All" },
              { value: "ecu", label: "ECU" },
              { value: "brake", label: "Brake" },
              { value: "steering", label: "Steering" },
              { value: "sensors", label: "Sensors" },
              { value: "ota", label: "OTA" },
            ]}
          />

          <SelectControl
            label="Sort"
            value={sortBy}
            onChange={(value) => onSortChange(value as SortOption)}
            options={[
              { value: "newest", label: "Newest First" },
              { value: "oldest", label: "Oldest First" },
              { value: "severity", label: "Highest Severity" },
            ]}
          />

          {dateRange === "custom" ? (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs text-[#4a6080]">From</label>
                <input
                  type="date"
                  value={customFrom}
                  onChange={(event) => onCustomFromChange(event.target.value)}
                  className="w-full rounded-md border border-[#1e3a5f] bg-[#050510] px-2 py-2 text-sm text-[#f0f4ff] outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#4a6080]">To</label>
                <input
                  type="date"
                  value={customTo}
                  onChange={(event) => onCustomToChange(event.target.value)}
                  className="w-full rounded-md border border-[#1e3a5f] bg-[#050510] px-2 py-2 text-sm text-[#f0f4ff] outline-none"
                />
              </div>
            </div>
          ) : (
            <div className="rounded-md border border-[#1e3a5f] bg-[#050510] px-3 py-2 text-xs text-[#4a6080]">
              Custom date inputs appear when "Custom" is selected.
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}

function SearchInput({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="relative block w-full md:max-w-lg">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4a6080]" />
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Search by ID, attack type, node, reason, actions, or logs"
        className="w-full rounded-lg border border-[#1e3a5f] bg-[#050510] py-2 pl-10 pr-3 text-sm text-[#f0f4ff] outline-none placeholder:text-[#4a6080] focus:border-[#00c8ff]"
      />
    </label>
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
  options: Array<{ value: string; label: string }>;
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

function IncidentTable({
  incidents,
  onView,
}: {
  incidents: Incident[];
  onView: (incident: Incident) => void;
}) {
  return (
    <Card className="mt-4 overflow-hidden p-0">
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-[#050510] text-left text-xs uppercase tracking-[0.14em] text-[#4a6080]">
            <tr>
              <th className="px-4 py-3">Incident ID</th>
              <th className="px-4 py-3">Timestamp</th>
              <th className="px-4 py-3">Attack Type</th>
              <th className="px-4 py-3">Severity</th>
              <th className="px-4 py-3">Affected Nodes</th>
              <th className="px-4 py-3">Detection Reason</th>
              <th className="px-4 py-3">Agent Actions Taken</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">View Details</th>
            </tr>
          </thead>
          <tbody>
            {incidents.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-8 text-center text-[#4a6080]">
                  No incidents match current filters.
                </td>
              </tr>
            ) : (
              incidents.map((incident) => (
                <IncidentRow key={incident.id} incident={incident} onView={() => onView(incident)} />
              ))
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function IncidentRow({
  incident,
  onView,
}: {
  incident: Incident;
  onView: () => void;
}) {
  return (
    <tr className="border-t border-[#1e3a5f]/60 align-top hover:bg-[#050510]/60">
      <td className="px-4 py-3 text-[#00c8ff]" style={MONO_STYLE}>
        {incident.id}
      </td>
      <td className="px-4 py-3 text-[#f0f4ff]" style={MONO_STYLE}>
        {incident.timestampLabel}
      </td>
      <td className="px-4 py-3 text-[#f0f4ff]">{ATTACK_TYPE_LABEL[incident.attackType]}</td>
      <td className="px-4 py-3">
        <Badge
          className={
            incident.severity === "high"
              ? "border-[#ef4444]/60 bg-[#ef4444]/15 text-[#ef4444]"
              : incident.severity === "medium"
                ? "border-[#f59e0b]/60 bg-[#f59e0b]/15 text-[#f59e0b]"
                : "border-[#22c55e]/60 bg-[#22c55e]/15 text-[#22c55e]"
          }
        >
          {incident.severity.toUpperCase()}
        </Badge>
      </td>
      <td className="px-4 py-3 text-[#f0f4ff]">{incident.affectedNodes.map((node) => node.toUpperCase()).join(", ")}</td>
      <td className="max-w-[220px] px-4 py-3 text-[#f0f4ff]">{incident.reason}</td>
      <td className="max-w-[260px] px-4 py-3 text-[#f0f4ff]">{incident.actions.join(" | ")}</td>
      <td className="px-4 py-3">
        <Badge
          className={
            incident.status === "resolved"
              ? "border-[#22c55e]/60 bg-[#22c55e]/15 text-[#22c55e]"
              : "border-[#ef4444]/60 bg-[#ef4444]/15 text-[#ef4444]"
          }
        >
          {incident.status.toUpperCase()}
        </Badge>
      </td>
      <td className="px-4 py-3">
        <Button
          variant="outline"
          className="border-[#00c8ff]/60 text-[#00c8ff] hover:bg-[#00c8ff]/10"
          onClick={onView}
        >
          View
        </Button>
      </td>
    </tr>
  );
}

function IncidentDetailModal({
  incident,
  onClose,
}: {
  incident: Incident;
  onClose: () => void;
}) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[70] bg-black/60 px-4 py-6"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 16, scale: 0.98 }}
        className="mx-auto h-full w-full max-w-4xl overflow-hidden rounded-xl border border-[#1e3a5f] bg-[#0d1424]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#1e3a5f] px-5 py-4">
          <div>
            <h2 className="text-xl text-[#f0f4ff]">Incident Detail {incident.id}</h2>
            <p className="mt-1 text-xs text-[#4a6080]" style={MONO_STYLE}>
              {incident.timestampLabel}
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
              <p className="text-xs uppercase tracking-[0.14em] text-[#4a6080]">Full Incident Summary</p>
              <div className="mt-3 grid gap-3 md:grid-cols-2" style={MONO_STYLE}>
                <InfoLine label="Attack Type" value={ATTACK_TYPE_LABEL[incident.attackType]} />
                <InfoLine label="Severity" value={incident.severity.toUpperCase()} />
                <InfoLine label="Status" value={incident.status.toUpperCase()} />
                <InfoLine label="Response Time" value={incident.responseTime} />
              </div>
            </Card>

            <Card className="p-4">
              <p className="text-xs uppercase tracking-[0.14em] text-[#4a6080]">Affected Components</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {incident.affectedNodes.map((node) => (
                  <Badge key={node} className="border-[#1e3a5f] bg-[#050510] text-[#f0f4ff]">
                    {node.toUpperCase()}
                  </Badge>
                ))}
              </div>
            </Card>

            <Card className="p-4">
              <p className="text-xs uppercase tracking-[0.14em] text-[#4a6080]">Severity Explanation</p>
              <p className="mt-2 text-sm text-[#f0f4ff]">{incident.severityExplanation}</p>
            </Card>

            <Card className="p-4">
              <p className="text-xs uppercase tracking-[0.14em] text-[#4a6080]">Attack Timeline</p>
              <ul className="mt-3 space-y-2" style={MONO_STYLE}>
                {incident.timeline.map((step) => (
                  <li key={step} className="rounded-md bg-[#050510] px-3 py-2 text-xs text-[#00c8ff]">
                    {step}
                  </li>
                ))}
              </ul>
            </Card>

            <Card className="p-4">
              <p className="text-xs uppercase tracking-[0.14em] text-[#4a6080]">Logs Related To This Attack</p>
              <ul className="mt-3 space-y-2" style={MONO_STYLE}>
                {incident.logs.map((log) => (
                  <li key={log} className="rounded-md border border-[#1e3a5f] bg-[#050510] px-3 py-2 text-xs text-[#f0f4ff]">
                    {log}
                  </li>
                ))}
              </ul>
            </Card>

            <Card className="p-4">
              <p className="text-xs uppercase tracking-[0.14em] text-[#4a6080]">Agent Decision Breakdown</p>
              <ul className="mt-3 space-y-2">
                {incident.actions.map((action) => (
                  <li key={action} className="rounded-md border border-[#1e3a5f] bg-[#050510] px-3 py-2 text-sm text-[#f0f4ff]">
                    {action}
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-sm text-[#4a6080]">
                Actions were selected to minimize control-path risk and preserve driver safety.
              </p>
            </Card>

            <Card className="p-4">
              <p className="text-xs uppercase tracking-[0.14em] text-[#4a6080]">Final Outcome</p>
              <p className="mt-2 text-sm text-[#f0f4ff]">
                {incident.outcome === "neutralized" ? "Threat Neutralized" : "Threat Escalated For Manual Response"}
              </p>
            </Card>
          </div>
        </ScrollArea>
      </motion.div>
    </motion.div>
  );
}

function InfoLine({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-md border border-[#1e3a5f] bg-[#050510] px-3 py-2">
      <p className="text-[10px] uppercase tracking-[0.14em] text-[#4a6080]">{label}</p>
      <p className="mt-1 text-sm text-[#f0f4ff]">{value}</p>
    </div>
  );
}

function ExportButton({
  format,
  data,
}: {
  format: "csv" | "json";
  data: Incident[];
}) {
  function exportData() {
    const fileName = `attack-history-${format}.${format}`;

    if (format === "json") {
      const json = JSON.stringify(data, null, 2);
      downloadBlob(fileName, json, "application/json");
      return;
    }

    const csvHeader = [
      "id",
      "timestamp",
      "attackType",
      "severity",
      "affectedNodes",
      "reason",
      "actions",
      "status",
      "responseTime",
      "outcome",
      "logs",
      "timeline",
      "severityExplanation",
    ];

    const csvRows = data.map((item) =>
      [
        item.id,
        item.timestampISO,
        item.attackType,
        item.severity,
        item.affectedNodes.join(";"),
        item.reason,
        item.actions.join(";"),
        item.status,
        item.responseTime,
        item.outcome,
        item.logs.join(";"),
        item.timeline.join(";"),
        item.severityExplanation,
      ]
        .map((value) => `"${String(value).replace(/"/g, '""')}"`)
        .join(","),
    );

    const csv = [csvHeader.join(","), ...csvRows].join("\n");
    downloadBlob(fileName, csv, "text/csv;charset=utf-8;");
  }

  return (
    <Button
      variant="outline"
      className="border-[#1e3a5f] text-[#f0f4ff] hover:bg-[#1e3a5f]/30"
      onClick={exportData}
    >
      <Download className="h-4 w-4" />
      Export {format.toUpperCase()}
    </Button>
  );
}

function downloadBlob(fileName: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
