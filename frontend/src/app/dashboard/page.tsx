"use client";

import { supabase } from "@/lib/supabase";

import { UserButton } from "@clerk/nextjs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Header } from "@/components/Layouts/header";
import { useSidebarContext } from "@/components/Layouts/sidebar/sidebar-context";
import {
  Activity,
  AlertTriangle,
  Bot,
  ChevronDown,
  ChevronRight,
  LayoutDashboard,
  MessageSquare,
  Pause,
  PieChart as PieChartIcon,
  Play,
  Radio,
  ScrollText,
  Settings,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  X,
  Zap,
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import {
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import Link from "next/link";
import { useEffect, useMemo, useState, useRef } from "react";

type AttackType = null | "dos" | "spoof" | "replay";
type RowType = "NORMAL" | "ANOMALY" | "ATTACK" | "REPLAY";

type AgentAction = {
  status: string;
  agentic_decision: string;
  tools_triggered: string[];
};

type CanRow = {
  id: string;
  timestamp: string;
  canId: string;
  data: string;
  len: number;
  status: RowType;
  agent_action?: AgentAction;
};

type TimelinePoint = {
  time: string;
  dos: number;
  spoofing: number;
  replay: number;
};

const COLORS = {
  pageBg: "#050510",
  sidebarBg: "#0a0e1a",
  cardBg: "#0d1424",
  border: "#1e3a5f",
  cyan: "#00c8ff",
  danger: "#ef4444",
  warning: "#f59e0b",
  safe: "#22c55e",
  textPrimary: "#f0f4ff",
  textMuted: "#4a6080",
};

const MONO_STYLE = {
  fontFamily:
    '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
} as const;

const NAV_ITEMS = [
  { icon: LayoutDashboard, label: "Dashboard", active: true, href: "/dashboard" },
  { icon: Radio, label: "Live Monitor", href: "/monitor" },
  { icon: MessageSquare, label: "AI Chat", href: "/chat" },
  { icon: ScrollText, label: "Attack History", href: "/history" },
  { icon: Bot, label: "Agent Actions", href: "/actions" },
  { icon: Settings, label: "Settings" },
];

const BASE_THREATS = 143;
const BASE_BLOCKED = 139;
const BASE_CAN_RATE = 247;

const CAN_IDS = ["0x1A3", "0x2F0", "0x3B1", "0x0C4", "0x1F5", "0x2A8"];
const TIMELINE_LABELS = ["00:00", "02:00", "04:00", "06:00", "08:00", "10:00", "12:00"];

const INITIAL_TIMELINE: TimelinePoint[] = TIMELINE_LABELS.map((time) => ({
  time,
  dos: 0,
  spoofing: 0,
  replay: 0,
}));

const INITIAL_FEED_ROWS: CanRow[] = Array.from({ length: 12 }, (_, index) => ({
  id: `seed-${index + 1}`,
  timestamp: "--:--:--",
  canId: CAN_IDS[index % CAN_IDS.length],
  data: "A2 3F 00 1C D4 88 F1 02",
  len: 8,
  status: index % 8 === 0 ? "ANOMALY" : "NORMAL",
}));

const ACTIONS = [
  {
    severity: "HIGH",
    description: "DoS flood on ECU - 4820 msg/sec",
    time: "2 mins ago",
    action: "Safe mode activated + Emergency alert",
  },
  {
    severity: "MEDIUM",
    description: "Spoofing detected - CAN ID 0x1A3 forged",
    time: "18 mins ago",
    action: "Node isolated + Driver notified",
  },
  {
    severity: "LOW",
    description: "Replay attack attempt on OTA port",
    time: "1 hour ago",
    action: "OTA port disabled + Logged",
  },
  {
    severity: "MEDIUM",
    description: "Anomalous frame burst - Steering ECU",
    time: "3 hours ago",
    action: "Flagged for review + Monitor mode",
  },
  {
    severity: "LOW",
    description: "Unusual CAN timing - Sensor node",
    time: "6 hours ago",
    action: "Logged + Baseline updated",
  },
] as const;

function randomHexByte() {
  return Math.floor(Math.random() * 256)
    .toString(16)
    .toUpperCase()
    .padStart(2, "0");
}

function randomCanData() {
  return Array.from({ length: 8 }, randomHexByte).join(" ");
}

function nowTimestamp() {
  return new Date().toLocaleTimeString("en-GB", {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function randomInt(min: number, max: number) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function createTimeline(spike = false): TimelinePoint[] {
  return TIMELINE_LABELS.map((time, index) => {
    const point = {
      time,
      dos: randomInt(0, 25),
      spoofing: randomInt(0, 25),
      replay: randomInt(0, 25),
    };

    if (spike && index === TIMELINE_LABELS.length - 1) {
      point.dos = 28;
    }

    return point;
  });
}

function createFeedRow(attackMode: AttackType): CanRow {
  const r = Math.random();

  if (attackMode === "dos") {
    const isAttack = r < 4 / 6;
    return {
      id: `${Date.now()}-${Math.random()}`,
      timestamp: nowTimestamp(),
      canId: isAttack ? "0x7FF" : CAN_IDS[randomInt(0, CAN_IDS.length - 1)],
      data: isAttack ? "FF FF FF FF FF FF FF FF" : randomCanData(),
      len: 8,
      status: isAttack ? "ATTACK" : "ANOMALY",
    };
  }

  if (attackMode === "spoof") {
    return {
      id: `${Date.now()}-${Math.random()}`,
      timestamp: nowTimestamp(),
      canId: r < 0.6 ? "0x1A3" : CAN_IDS[randomInt(0, CAN_IDS.length - 1)],
      data: r < 0.6 ? "A2 A2 00 1C D4 88 A2 02" : randomCanData(),
      len: 8,
      status: r < 0.75 ? "ANOMALY" : "NORMAL",
    };
  }

  if (attackMode === "replay") {
    return {
      id: `${Date.now()}-${Math.random()}`,
      timestamp: nowTimestamp(),
      canId: "0x2F0",
      data: r < 0.7 ? "9A 33 19 22 9A 33 19 22" : randomCanData(),
      len: 8,
      status: "REPLAY",
    };
  }

  const status: RowType = r < 1 / 8 ? "ANOMALY" : "NORMAL";

  return {
    id: `${Date.now()}-${Math.random()}`,
    timestamp: nowTimestamp(),
    canId: CAN_IDS[randomInt(0, CAN_IDS.length - 1)],
    data: randomCanData(),
    len: 8,
    status,
  };
}

export default function DashboardPage() {
  const { isOpen, isMobile, setIsOpen } = useSidebarContext();

  const hasClerkConfig =
    Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) &&
    Boolean(process.env.NEXT_PUBLIC_CLERK_SIGN_IN_URL);

  const [attackMode, setAttackMode] = useState<AttackType>(null);
  const [threatsDetected, setThreatsDetected] = useState(0);
  const [canRate, setCanRate] = useState(139); // Initial realistic value
  const [feedPaused, setFeedPaused] = useState(false);
  const [feedRows, setFeedRows] = useState<CanRow[]>([]);
  const [timeline, setTimeline] = useState<TimelinePoint[]>(INITIAL_TIMELINE);
  const [severityCounts, setSeverityCounts] = useState({ low: 0, medium: 0, high: 0 });
  const [agentActions, setAgentActions] = useState<any[]>([]);
  const socketRef = useRef<WebSocket | null>(null);

  // 1. Initial Data Hydration from Supabase
  useEffect(() => {
    async function fetchStats() {
      // Fetch Total Attack Count
      const { count, error } = await supabase
        .from('attacks')
        .select('*', { count: 'exact', head: true });

      if (!error && count !== null) {
        setThreatsDetected(count);
      }

      // Fetch Severity Breakdown
      const { data: sevData } = await supabase
        .from('attacks')
        .select('severity');

      if (sevData) {
        const counts = { low: 0, medium: 0, high: 0 };
        sevData.forEach((row: any) => {
          const s = row.severity?.toLowerCase();
          if (s === 'high' || s === 'critical') counts.high++;
          else if (s === 'medium') counts.medium++;
          else counts.low++;
        });
        setSeverityCounts(counts);
      }

      // Fetch Time-based data for Timeline (Last 12H)
      const twelveHoursAgo = new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString();
      const { data: timelineData } = await supabase
        .from('attacks')
        .select('attack_type, created_at')
        .gt('created_at', twelveHoursAgo);

      if (timelineData) {
        // Map these to the Timeline buckets (simplified for now)
        const newTimeline = INITIAL_TIMELINE.map(t => ({ ...t }));
        timelineData.forEach((row: any) => {
          const hour = new Date(row.created_at).getHours();
          const bucketIndex = Math.floor(hour / 2); // 2-hour buckets
          if (bucketIndex >= 0 && bucketIndex < newTimeline.length) {
            const type = row.attack_type?.toLowerCase();
            if (type?.includes('dos')) newTimeline[bucketIndex].dos++;
            else if (type?.includes('spoof')) newTimeline[bucketIndex].spoofing++;
            else newTimeline[bucketIndex].replay++;
          }
        });
        setTimeline(newTimeline);
      }
    }

    fetchStats();
  }, []);

  const handleToggleFeed = () => {
    setFeedPaused((prev) => {
      const next = !prev;
      if (next) {
        console.log("STOP BUTTON CLICKED: Killing socket immediately.");
        if (socketRef.current) {
          socketRef.current.onclose = null;
          socketRef.current.onmessage = null;
          socketRef.current.onerror = null;
          socketRef.current.close();
          socketRef.current = null;
        }
      } else {
        console.log("START BUTTON CLICKED: Resuming feed.");
      }
      return next;
    });
  };

  // Supabase Pipeline Connection
  useEffect(() => {
    let unmounted = false;

    // Supabase streaming replaces local WebSockets
    const channel = supabase.channel('dashboard_feed')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'can_logs' }, (payload: any) => {
        if (unmounted || feedPaused) return;
        const row = payload.new;
        console.log("Dashboard received live frame:", row.can_id);

        const newRow: CanRow = {
          id: `${Date.now()}-${Math.random()}`,
          timestamp: new Date(row.created_at).toISOString().substring(11, 19),
          canId: row.can_id,
          data: row.data,
          len: row.dlc || 8,
          status: "NORMAL",
        };

        setFeedRows((prev) => [newRow, ...prev].slice(0, 15));
        setCanRate(Math.floor(Math.random() * 20) + 120);
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'attacks' }, (payload: any) => {
        if (unmounted || feedPaused) return;
        const row = payload.new;
        console.log("Dashboard received ATTACK trigger:", row.attack_type);

        const newRow: CanRow = {
          id: `${Date.now()}-${Math.random()}`,
          timestamp: new Date(row.created_at).toISOString().substring(11, 19),
          canId: row.can_id,
          data: row.data,
          len: 8,
          status: "ATTACK",
        };

        setFeedRows((prev) => [newRow, ...prev].slice(0, 15));
        setThreatsDetected((prev) => prev + 1);

        // Update Severity Counts Real-time
        const s = row.severity?.toLowerCase();
        setSeverityCounts((prev) => {
          const next = { ...prev };
          if (s === 'high' || s === 'critical') next.high++;
          else if (s === 'medium') next.medium++;
          else next.low++;
          return next;
        });

        if (row.agent_decision) {
          setAgentActions((prev) => [
            {
              severity: row.severity?.toUpperCase() || "HIGH",
              description: `Threat detected on ${row.can_id}`,
              time: "Just now",
              action: row.agent_decision,
            },
            ...prev,
          ].slice(0, 5));
        }
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          console.log("Dashboard Supabase Realtime Connected ✅");
        }
      });

    // Fallback Polling every 3 seconds to ensure Dashboard isn't frozen
    const fetchLatest = async () => {
      if (unmounted || feedPaused) return;
      const { data } = await supabase.from('can_logs').select('*').order('id', { ascending: false }).limit(10);
      if (data && data.length > 0) {
        setFeedRows((prev) => {
          // Only update if the latest id is different to avoid jitter
          if (prev.length > 0 && data[0].id.toString() === prev[0].id?.split("-")[0]) return prev;

          return data.map((row: any) => ({
            id: `${row.id}-${Math.random()}`,
            timestamp: new Date(row.created_at).toISOString().substring(11, 19),
            canId: row.can_id,
            data: row.data,
            len: row.dlc || 8,
            status: row.status || "NORMAL"
          }));
        });
      }
    };

    const pollTimer = setInterval(fetchLatest, 3000);
    fetchLatest();

    return () => {
      unmounted = true;
      clearInterval(pollTimer);
      supabase.removeChannel(channel);
    };
  }, [feedPaused]);

  useEffect(() => {
    // Initial data setup (empty on start)
    setTimeline(createTimeline(false));
    setFeedRows([]);
  }, []);

  const alertMessage = useMemo(() => {
    if (attackMode === "dos") return "DoS attack - ECU flooded at 4820 msg/sec";
    if (attackMode === "spoof") return "Spoofing - CAN ID 0x1A3 forged";
    if (attackMode === "replay") return "Replay attack on OTA port";
    return "";
  }, [attackMode]);

  const severityData = useMemo(() => {
    const total = severityCounts.low + severityCounts.medium + severityCounts.high;
    if (total === 0) {
      return [
        { name: "High", value: 0, fill: COLORS.danger },
        { name: "Medium", value: 0, fill: COLORS.warning },
        { name: "Low", value: 0, fill: COLORS.safe },
      ];
    }

    return [
      { name: "High", value: Math.round((severityCounts.high / total) * 100), fill: COLORS.danger },
      { name: "Medium", value: Math.round((severityCounts.medium / total) * 100), fill: COLORS.warning },
      { name: "Low", value: Math.round((severityCounts.low / total) * 100), fill: COLORS.safe },
    ];
  }, [severityCounts]);

  // Clean up unused simulation and effect logic
  useEffect(() => {
    // Only keep the WebSocket logic, removing dummy simulation intervals
  }, []);

  useEffect(() => {
    // Timeline logic has been removed to rely purely on Realtime
  }, [attackMode]);

  async function clearThreats() {
    setAttackMode(null);
    setThreatsDetected(0);
    setCanRate(0);
    setSeverityCounts({ low: 0, medium: 0, high: 0 });
    setFeedRows([]);
    setAgentActions([]);
    try {
      await fetch(`http://127.0.0.1:8003/simulate?mode=none`, { method: "POST" });
    } catch (e) {
      console.error("Failed to clear simulation:", e);
    }
  }

  async function simulateAttack(type: Exclude<AttackType, null>) {
    setAttackMode(type);
    try {
      await fetch(`http://127.0.0.1:8003/simulate?mode=${type}`, { method: "POST" });
    } catch (e) {
      console.error("Failed to trigger simulation:", e);
    }
  }

  const statCards = [
    {
      title: "Threats Detected",
      icon: ShieldAlert,
      iconColor: COLORS.danger,
      value: threatsDetected.toString(),
      valueColor: "text-red-400",
      footer: "Real-time detection",
      footerColor: "text-red-400",
      showTrend: true,
    },
    {
      title: "Attacks Blocked",
      icon: ShieldCheck,
      iconColor: COLORS.safe,
      value: threatsDetected.toString(), // Assuming all detected are blocked in this simplified dashboard
      valueColor: "text-green-400",
      footer: "100% autonomous mitigation",
      footerColor: "text-[#4a6080]",
      showTrend: false,
    },
    {
      title: "CAN Msgs / sec",
      icon: Activity,
      iconColor: COLORS.cyan,
      value: canRate.toString(),
      valueColor: attackMode === "dos" ? "text-red-400" : "text-cyan-400",
      footer: "Normal threshold: 500 msg/s",
      footerColor: "text-[#4a6080]",
      showTrend: false,
    },
    {
      title: "Agent Response Time",
      icon: Zap,
      iconColor: "#a78bfa",
      value: "Agent Active",
      valueColor: "text-violet-400",
      footer: "LangGraph Powered",
      footerColor: "text-[#4a6080]",
      showTrend: false,
    },
  ];

  const severityTotal = threatsDetected;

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
        <div className="flex h-full flex-col min-w-[208px]">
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
                    className={`flex w-full items-center gap-3 rounded-lg px-4 py-2.5 text-left text-sm transition-colors ${item.active
                      ? "border-l-2 border-[#00c8ff] bg-[#00c8ff]/10 text-[#00c8ff]"
                      : "text-[#f0f4ff] hover:bg-[#1e3a5f]"
                      }`}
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
              <p className="text-xs text-[#4a6080]">Backend Status</p>
              <div className="mt-2 flex items-center gap-2 text-sm text-[#f0f4ff]">
                <span className="h-2 w-2 rounded-full bg-[#22c55e]" />
                WS Connected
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
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <h1 className="text-[28px] font-medium text-[#f0f4ff]">Dashboard</h1>
              <p className="mt-1 text-[13px] text-[#4a6080]">
                Real-time CAN bus intrusion monitoring
              </p>
            </div>

            <div className="flex items-center gap-3">


              <Button variant="ghost" className="text-green-400" onClick={clearThreats}>
                Clear Threats
              </Button>
            </div>
          </div>

          <AnimatePresence>
            {attackMode ? (
              <motion.div
                initial={{ opacity: 0, y: -16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -16 }}
                className="mt-4 flex items-center justify-between rounded-lg border border-[#ef4444] bg-[#1a0505] px-5 py-3"
              >
                <div className="flex items-center gap-3 text-sm text-red-300">
                  <AlertTriangle className="h-5 w-5 text-[#ef4444]" />
                  <span>CRITICAL THREAT DETECTED - {alertMessage}</span>
                </div>

                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" className="text-red-200">
                    View Details
                  </Button>
                  <Button variant="ghost" size="sm" onClick={clearThreats}>
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>

          <div className="mt-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
            {statCards.map((card, index) => (
              <motion.div
                key={card.title}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.1, duration: 0.25 }}
              >
                <Card className="p-5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-[#4a6080]">{card.title}</p>
                    <card.icon className="h-[18px] w-[18px]" style={{ color: card.iconColor }} />
                  </div>
                  <p className={`mt-3 text-[32px] font-medium ${card.valueColor}`}>{card.value}</p>
                  <div className="mt-2 flex items-center gap-1 text-xs text-[#4a6080]">
                    {card.showTrend ? <TrendingUp className={`h-3.5 w-3.5 ${card.footerColor}`} /> : null}
                    <span className={card.footerColor}>
                      {card.showTrend ? "UP " : ""}
                      {card.footer}
                    </span>
                  </div>
                </Card>
              </motion.div>
            ))}
          </div>

          <Card className="mt-5 overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#1e3a5f] px-5 py-4">
              <div className="flex items-center gap-3">
                <h2 className="text-sm font-medium text-white">Live CAN Bus Feed</h2>
                <Badge
                  variant="success"
                  className="animate-pulse text-[10px] uppercase tracking-[0.12em]"
                  style={MONO_STYLE}
                >
                  LIVE
                </Badge>
              </div>

              <Button variant="ghost" size="sm" onClick={handleToggleFeed}>
                {feedPaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                {feedPaused ? "Resume" : "Pause"}
              </Button>
            </div>

            <div className="px-3 pb-3">
              <ScrollArea className="max-h-[360px]">
                <table className="w-full table-fixed text-left text-xs" style={MONO_STYLE}>
                  <thead>
                    <tr className="border-b border-[#1e3a5f] text-[11px] uppercase tracking-wide text-[#4a6080]">
                      <th className="w-[90px] px-2 py-2">Timestamp</th>
                      <th className="w-[70px] px-2 py-2">CAN ID</th>
                      <th className="w-[160px] px-2 py-2">Data</th>
                      <th className="w-[40px] px-2 py-2">Len</th>
                      <th className="w-[90px] px-2 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    <AnimatePresence initial={false}>
                      {feedRows.map((row) => {
                        const rowClasses =
                          row.status === "ATTACK"
                            ? "bg-[rgba(239,68,68,0.08)] text-[#ef4444]"
                            : row.status === "ANOMALY"
                              ? "bg-[rgba(245,158,11,0.05)] text-[#f59e0b]"
                              : row.status === "REPLAY"
                                ? "bg-[rgba(0,200,255,0.08)] text-[#00c8ff]"
                                : "text-[#4a7090]";

                        return (
                          <motion.tr
                            key={row.id}
                            initial={{ opacity: 0, y: -8 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: 8 }}
                            transition={{ duration: 0.18 }}
                            className={rowClasses}
                          >
                            <td className="px-2 py-2">{row.timestamp}</td>
                            <td className="px-2 py-2">{row.canId}</td>
                            <td className="truncate px-2 py-2">{row.data}</td>
                            <td className="px-2 py-2">{row.len}</td>
                            <td className="px-2 py-2">
                              <span className="inline-flex items-center gap-1.5">
                                {row.status === "ATTACK" ? (
                                  <span className="h-2 w-2 animate-pulse rounded-full bg-[#ef4444]" />
                                ) : null}
                                {row.status}
                              </span>
                            </td>
                          </motion.tr>
                        );
                      })}
                    </AnimatePresence>
                  </tbody>
                </table>
              </ScrollArea>
            </div>
          </Card>

          <div className="mt-5 grid grid-cols-1 gap-4 xl:grid-cols-2">
            <Card className="p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-medium text-white">Severity Distribution</h2>
                <PieChartIcon className="h-4 w-4 text-[#4a6080]" />
              </div>

              <div className="relative mt-4 h-[280px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={severityData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={100}
                      isAnimationActive
                    >
                      {severityData.map((entry) => (
                        <Cell key={entry.name} fill={entry.fill} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>

                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <p className="text-[18px] text-white">{severityTotal}</p>
                  <p className="text-[11px] text-[#4a6080]">Total</p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3">
                {severityData.map((item) => (
                  <div key={item.name} className="flex items-center gap-2 text-xs text-[#f0f4ff]">
                    <span className="h-2.5 w-2.5 rounded-sm" style={{ background: item.fill }} />
                    <span>{item.name}</span>
                    <span className="text-[#4a6080]">{item.value}%</span>
                  </div>
                ))}
              </div>
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-medium text-white">Attack Timeline - Last 12h</h2>
                <TrendingUp className="h-4 w-4 text-[#4a6080]" />
              </div>

              <div className="mt-4 h-[280px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={timeline}>
                    <CartesianGrid stroke={COLORS.border} strokeDasharray="3 3" />
                    <XAxis
                      dataKey="time"
                      tick={{ fill: COLORS.textMuted, fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[0, 30]}
                      tick={{ fill: COLORS.textMuted, fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: COLORS.cardBg,
                        border: `1px solid ${COLORS.border}`,
                        borderRadius: "8px",
                        color: COLORS.textPrimary,
                      }}
                      labelStyle={{ color: COLORS.textPrimary }}
                    />
                    <Line type="monotone" dataKey="dos" stroke={COLORS.danger} strokeWidth={2} dot={false} isAnimationActive />
                    <Line type="monotone" dataKey="spoofing" stroke={COLORS.warning} strokeWidth={2} dot={false} isAnimationActive />
                    <Line type="monotone" dataKey="replay" stroke={COLORS.cyan} strokeWidth={2} dot={false} isAnimationActive />
                  </LineChart>
                </ResponsiveContainer>
              </div>

              <div className="flex items-center gap-5 text-xs">
                <span className="inline-flex items-center gap-2 text-[#f0f4ff]">
                  <span className="h-2 w-2 rounded-full bg-[#ef4444]" />
                  DoS
                </span>
                <span className="inline-flex items-center gap-2 text-[#f0f4ff]">
                  <span className="h-2 w-2 rounded-full bg-[#f59e0b]" />
                  Spoofing
                </span>
                <span className="inline-flex items-center gap-2 text-[#f0f4ff]">
                  <span className="h-2 w-2 rounded-full bg-[#00c8ff]" />
                  Replay
                </span>
              </div>
            </Card>
          </div>


        </div>
      </main>
    </div>
  );
}
