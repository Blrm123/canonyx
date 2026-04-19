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
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  Bot,
  CheckCircle2,
  ChevronDown,
  LayoutDashboard,
  Loader2,
  MessageSquare,
  Radio,
  ScrollText,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
  Terminal,
  XCircle,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState, useRef } from "react";

type AttackType = null | "dos" | "fuzzy" | "rpm" | "gear";
type ThreatLevel = "SECURE" | "ELEVATED" | "CRITICAL";
type NodeKey = string;
type AgentStepStatus = "pending" | "active" | "done" | "failed";
type LogSource = "SYSTEM" | "SENSOR" | "AGENT" | "ATTACK" | "WARN";

type LogEntry = {
  id: string;
  timestamp: string;
  source: LogSource;
  message: string;
};

const COLORS = {
  bg: "#050510",
  surface: "#0d1424",
  border: "#1e3a5f",
  cyan: "#00c8ff",
  red: "#ef4444",
  amber: "#f59e0b",
  green: "#22c55e",
  blue: "#3b82f6",
  text: "#f0f4ff",
  muted: "#4a6080",
};

const MONO_STYLE = {
  fontFamily:
    '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
} as const;

const NAV_ITEMS = [
  { icon: LayoutDashboard, label: "Dashboard", active: false, href: "/dashboard" },
  { icon: Radio, label: "Live Monitor", active: true, href: "/monitor" },
  { icon: MessageSquare, label: "AI Chat", href: "/chat" },
  { icon: ScrollText, label: "Attack History", href: "/history" },
  { icon: Bot, label: "Agent Actions", href: "/actions" },
  { icon: Settings, label: "Settings" },
];

const hasClerkConfig = !!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;

const NODE_META: Array<{ key: string; name: string; type: string }> = [
  { key: "dos", name: "DoS Engine", type: "Denial of Service" },
  { key: "fuzzy", name: "Fuzzy Logic", type: "Randomized ID Scan" },
  { key: "rpm", name: "RPM Monitor", type: "Engine Speed Data" },
  { key: "gear", name: "Gear Controller", type: "Transmission Unit" },
];

const AGENT_STEPS = [
  { step: "Model Detection", detail: "ML models analyzing frame patterns", doneDetail: "Traffic anomaly identified" },
  { step: "Agent Verification", detail: "Querying Llama-3 (Groq) for reasoning", doneDetail: "AI Reasoning confirmed threat" },
  { step: "Detailed Analysis", detail: "Click 'Consult AI' for full investigation", doneDetail: "Report ready in Chat" },
];

const NORMAL_LOGS: Array<Omit<LogEntry, "id" | "timestamp">> = [
  { source: "SYSTEM", message: "CAN bus nominal - 247 msg/s" },
  { source: "SENSOR", message: "Frame 0x1A3 received - 8 bytes" },
  { source: "SYSTEM", message: "Anomaly score: 0.02 (below threshold)" },
  { source: "SENSOR", message: "Frame 0x2F0 received - 8 bytes" },
  { source: "SYSTEM", message: "All nodes responding normally" },
];

const ATTACK_LOGS: Record<Exclude<AttackType, null>, Array<Omit<LogEntry, "id" | "timestamp">>> = {
  dos: [
    { source: "ATTACK", message: "FLOOD DETECTED - 0x7FF Dominating Bus" },
    { source: "AGENT", message: "Model 'dos.joblib' triggered" },
    { source: "WARN", message: "Bus occupancy > 95%" },
  ],
  fuzzy: [
    { source: "ATTACK", message: "FUZZY SCAN DETECTED - Random IDs observed" },
    { source: "AGENT", message: "Model 'fuzzy.joblib' triggered" },
    { source: "WARN", message: "Undefined CAN nodes responding" },
  ],
  rpm: [
    { source: "ATTACK", message: "RPM DATA ANOMALY - Out of range values" },
    { source: "AGENT", message: "Model 'rpm.joblib' triggered" },
    { source: "WARN", message: "Engine sync error detected" },
  ],
  gear: [
    { source: "ATTACK", message: "GEAR SHIFT CONFLICT - Invalid state" },
    { source: "AGENT", message: "Model 'gear.joblib' triggered" },
    { source: "WARN", message: "Transmission buffer overflow" },
  ],
};

const INITIAL_LOGS: LogEntry[] = [
  { id: "seed-1", timestamp: "12:04:33.102", source: "SYSTEM", message: "CAN bus nominal - 247 msg/s" },
  { id: "seed-2", timestamp: "12:04:33.891", source: "SENSOR", message: "Frame 0x1A3 received - 8 bytes" },
  { id: "seed-3", timestamp: "12:04:34.203", source: "SYSTEM", message: "Anomaly score: 0.02 (below threshold)" },
];

function formatClock(date: Date) {
  return date.toLocaleTimeString("en-GB", {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function formatLogTime(date: Date) {
  const hh = date.getHours().toString().padStart(2, "0");
  const mm = date.getMinutes().toString().padStart(2, "0");
  const ss = date.getSeconds().toString().padStart(2, "0");
  const ms = date.getMilliseconds().toString().padStart(3, "0");
  return `${hh}:${mm}:${ss}.${ms}`;
}

function getThreatLevel(attackType: AttackType): ThreatLevel {
  if (!attackType) return "SECURE";
  if (attackType === "dos" || attackType === "fuzzy") return "CRITICAL";
  return "ELEVATED";
}

function getAttackColor(attackType: AttackType) {
  if (attackType === "dos") return COLORS.red;
  if (attackType === "fuzzy") return COLORS.amber;
  if (attackType === "rpm" || attackType === "gear") return COLORS.blue;
  return COLORS.cyan;
}

function getAttackedNodes(attackType: AttackType): string[] {
  if (!attackType) return [];
  return [attackType]; // Map attack to specific node
}

function getNodeColor(attackType: AttackType, nodeKey: string) {
  if (!attackType) return COLORS.cyan;
  if (attackType === nodeKey) return COLORS.red;
  return COLORS.cyan;
}

export default function MonitorPage() {
  const { isOpen, isMobile, setIsOpen } = useSidebarContext();
  const [attackType, setAttackType] = useState<AttackType>(null);
  const [clock, setClock] = useState("00:00:00");
  const [agentProgress, setAgentProgress] = useState(0);
  const [logs, setLogs] = useState<LogEntry[]>(INITIAL_LOGS);
  const [packetsAnalyzed, setPacketsAnalyzed] = useState(12842);
  const [threatsDetected, setThreatsDetected] = useState(0);
  const [responseTime, setResponseTime] = useState(1.24);
  const [feedRows, setFeedRows] = useState<any[]>([]);
  const [rawParams, setRawParams] = useState<any>(null);
  const [optimizedParams, setOptimizedParams] = useState<any>(null);
  const socketRef = useRef<WebSocket | null>(null);

  const threatLevel = useMemo(() => getThreatLevel(attackType), [attackType]);
  const attackedNodes = useMemo(() => getAttackedNodes(attackType), [attackType]);

  // Supabase Connection for Real-time Monitoring
  useEffect(() => {
    let unmounted = false;

    // Connect to Supabase realtime channel instead of WebSocket
    const channel = supabase.channel('can_logs_monitor')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'can_logs' }, (payload: any) => {
        if (unmounted) return;
        const row = payload.new;

        // Count packets
        setPacketsAnalyzed((prev) => prev + 1);

        // Add to log feed as SYSTEM
        if (Math.random() < 0.1) {
          setLogs((prev) => [
            {
              id: `${Date.now()}-${Math.random()}`,
              timestamp: new Date(row.created_at || Date.now()).toISOString().substring(11, 19),
              source: "SYSTEM" as LogSource,
              message: `Frame ${row.can_id} processed by ML Core`,
            },
            ...prev
          ].slice(0, 8));
        }
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'attacks' }, (payload: any) => {
        if (unmounted) return;
        const row = payload.new;

        // Update basic metrics
        setPacketsAnalyzed((prev) => prev + 1);
        setThreatsDetected((prev) => prev + 1);

        // Capture protection parameters
        if (row.raw_parameters) setRawParams(row.raw_parameters);
        if (row.optimized_parameters) setOptimizedParams(row.optimized_parameters);

        // Add to log feed
        setLogs((prev) => [
          {
            id: `${Date.now()}-${Math.random()}`,
            timestamp: new Date(row.created_at || Date.now()).toISOString().substring(11, 19),
            source: "ATTACK" as LogSource,
            message: `${row.attack_type?.toUpperCase() || "THREAT"} DETECTED on ${row.can_id}`,
          },
          ...prev
        ].slice(0, 8));

        // Log Agent Action if present
        if (row.agent_decision) {
          setLogs((prev) => [
            {
              id: `${Date.now()}-agent`,
              timestamp: new Date(row.created_at || Date.now()).toISOString().substring(11, 19),
              source: "AGENT" as LogSource,
              message: row.agent_decision,
            },
            ...prev
          ].slice(0, 8));
        }
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          console.log("Monitor Supabase Realtime Connected ✅");
        }
      });

    const fetchInitialStats = async () => {
      if (unmounted) return;
      // Get counts for packets analyzed and threats detected
      const { count: canCount } = await supabase.from('can_logs').select('*', { count: 'exact', head: true });
      const { count: attackCount } = await supabase.from('attacks').select('*', { count: 'exact', head: true });

      if (canCount !== null) setPacketsAnalyzed(canCount);
      if (attackCount !== null) setThreatsDetected(attackCount);
    };

    fetchInitialStats();

    return () => {
      unmounted = true;
      supabase.removeChannel(channel);
    };
  }, []);

  useEffect(() => {
    setClock(formatClock(new Date()));
    const timer = setInterval(() => setClock(formatClock(new Date())), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!attackType) {
      setAgentProgress(0);
      return;
    }
    setAgentProgress(0);
    const timeouts = AGENT_STEPS.map((_, idx) =>
      setTimeout(() => setAgentProgress(idx + 1), (idx + 1) * 600),
    );
    return () => timeouts.forEach(clearTimeout);
  }, [attackType]);

  useEffect(() => {
    // Dummy interval removed
  }, [attackType]);

  useEffect(() => {
    // We removed the interval that generated fake logs
  }, [attackType]);

  async function handleSimulate(type: Exclude<AttackType, null>) {
    setAttackType(type);
    try {
      await fetch(`http://127.0.0.1:8003/simulate?mode=${type}`, { method: "POST" });

      // Explicitly hard-trigger the emergency tool from the frontend
      fetch("http://127.0.0.1:8001/trigger_emergency", { method: "POST" }).catch(e => console.error("Emergency call dispatch failed:", e));
    } catch (err) {
      console.error("Failed to trigger backend simulation:", err);
    }
  }

  async function handleClear() {
    setAttackType(null);
    setAgentProgress(0);
    setThreatsDetected(0);
    setResponseTime(1.24);
    try {
      await fetch(`http://127.0.0.1:8003/simulate?mode=none`, { method: "POST" });
    } catch (err) {
      console.error("Failed to clear backend simulation:", err);
    }
  }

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
              <h1 className="text-[28px] font-medium text-[#f0f4ff]">Live Monitor</h1>
              <p className="mt-1 text-[13px] text-[#4a6080]">
                Real-time incident mode dashboard
              </p>
            </div>
          </div>

          <div className="mt-6">
            <div className="flex h-[calc(100vh-160px)] min-h-0 flex-col overflow-hidden bg-[#050510] text-[#f0f4ff]">
              <TopBar attackType={attackType} clock={clock} onSimulate={handleSimulate} onClear={handleClear} />

              <div className="flex min-h-0 flex-1">
                <LeftPanel attackType={attackType} />
                <CenterMetrics attackType={attackType} packetsAnalyzed={packetsAnalyzed} threatsDetected={threatsDetected} responseTime={responseTime} attackedNodes={attackedNodes} />
                <RightPanel
                  attackType={attackType}
                  agentProgress={agentProgress}
                  rawParams={rawParams}
                  optimizedParams={optimizedParams}
                />
              </div>

              <BottomLogStrip logs={logs} attackType={attackType} />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

function TopBar({
  attackType,
  clock,
  onSimulate,
  onClear,
}: {
  attackType: AttackType;
  clock: string;
  onSimulate: (type: Exclude<AttackType, null>) => void;
  onClear: () => void;
}) {
  const threatLevel = getThreatLevel(attackType);

  return (
    <div className="relative flex h-16 items-center justify-between border-b border-[#1e3a5f] bg-[#0a0e1a] px-6">
      <div className="flex items-center gap-3">
        <Link href="/dashboard">
          <Button variant="ghost" size="sm" className="text-[#f0f4ff] hover:bg-[#1e3a5f]/40">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </Link>

        <div className="h-6 w-px bg-[#1e3a5f]" />

        <div className="flex items-center gap-2">
          <ShieldAlert className="h-5 w-5 text-[#00c8ff]" />
          <p className="text-[15px] font-medium text-white">VehicleIDS — Live Monitor</p>
        </div>
      </div>

      <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
        <ThreatBadge level={threatLevel} />
      </div>

      <div className="flex items-center gap-3">
        <span className="text-sm text-[#00c8ff]" style={MONO_STYLE}>
          {clock}
        </span>

        <div className="h-6 w-px bg-[#1e3a5f]" />

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" className="border-[#ef4444] text-[#ef4444] hover:bg-[#ef4444]/10">
              <Zap className="h-4 w-4" />
              Inject Attack
              <ChevronDown className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-[260px] bg-[#0d1424] border-[#1e3a5f]">
            <DropdownMenuItem className="focus:bg-[#1e3a5f]" onClick={() => onSimulate("dos")}>
              <div>
                <p className="text-sm text-[#f0f4ff]">⚡ DoS Attack</p>
                <p className="text-[11px] text-[#4a6080]">Inject 0x7FF Flood</p>
              </div>
            </DropdownMenuItem>
            <DropdownMenuItem className="focus:bg-[#1e3a5f]" onClick={() => onSimulate("fuzzy")}>
              <div>
                <p className="text-sm text-[#f0f4ff]">🌀 Fuzzy Attack</p>
                <p className="text-[11px] text-[#4a6080]">Inject Random CAN IDs</p>
              </div>
            </DropdownMenuItem>
            <DropdownMenuItem className="focus:bg-[#1e3a5f]" onClick={() => onSimulate("rpm")}>
              <div>
                <p className="text-sm text-[#f0f4ff]">📈 RPM Spoof</p>
                <p className="text-[11px] text-[#4a6080]">Anomalous speed data</p>
              </div>
            </DropdownMenuItem>
            <DropdownMenuItem className="focus:bg-[#1e3a5f]" onClick={() => onSimulate("gear")}>
              <div>
                <p className="text-sm text-[#f0f4ff]">⚙️ Gear Malfunction</p>
                <p className="text-[11px] text-[#4a6080]">Inject invalid shifts</p>
              </div>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <Button variant="outline" className="border-[#22c55e] text-[#22c55e] hover:bg-[#22c55e]/10" onClick={onClear}>
          <ShieldCheck className="h-4 w-4" />
          Clear / Secure
        </Button>
      </div>
    </div>
  );
}

function ThreatBadge({ level }: { level: ThreatLevel }) {
  const config = {
    CRITICAL: { icon: ShieldX, text: "🔴 CRITICAL THREAT", bg: "#1a0505", border: "#ef4444", color: "#ef4444" },
    ELEVATED: { icon: ShieldAlert, text: "⚠ ELEVATED", bg: "#1a1200", border: "#f59e0b", color: "#f59e0b" },
    SECURE: { icon: Shield, text: "● SECURE", bg: "#052010", border: "#22c55e", color: "#22c55e" },
  }[level];

  const Icon = config.icon;

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={level}
        initial={{ opacity: 0.4, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0.4, scale: 0.94 }}
        transition={{ type: "spring", stiffness: 220, damping: 20 }}
        className="inline-flex items-center gap-2 rounded-full border px-6 py-2 text-sm"
        style={{ backgroundColor: config.bg, borderColor: config.border, color: config.color, ...MONO_STYLE }}
      >
        <Icon className="h-4 w-4" />
        {config.text}
      </motion.div>
    </AnimatePresence>
  );
}

function LeftPanel({ attackType }: { attackType: AttackType }) {
  const attackedNodes = getAttackedNodes(attackType);

  const health = {
    msgRate: attackType === "dos" ? "4820 /s" : "247 /s",
    anomalyScore: attackType ? "0.97" : "0.02",
    busLoad: attackType === "dos" ? "94%" : "12%",
  };

  return (
    <aside className="w-[280px] shrink-0 border-r border-[#1e3a5f] bg-[#080c18] p-4">
      <ScrollArea className="h-full">
        <p className="mb-4 text-[11px] uppercase tracking-[0.2em] text-[#4a6080]">System Nodes</p>

        <div className="space-y-2">
          {NODE_META.map((node) => {
            const isUnderAttack = attackedNodes.includes(node.key);
            const attackColor = getNodeColor(attackType, node.key);
            const trafficValue = isUnderAttack ? 82 : 24;

            return (
              <NodeCard
                key={node.key}
                name={node.name}
                type={node.type}
                isUnderAttack={isUnderAttack}
                attackColor={attackColor}
                trafficValue={trafficValue}
              />
            );
          })}
        </div>

        <div className="my-4 h-px w-full bg-[#1e3a5f]" />

        <p className="mb-3 text-[11px] uppercase tracking-[0.2em] text-[#4a6080]">CAN Bus Health</p>
        <div className="space-y-2 text-xs" style={MONO_STYLE}>
          <div className="flex items-center justify-between">
            <span className="text-[#4a6080]">Msg Rate</span>
            <span className={attackType === "dos" ? "text-[#ef4444]" : "text-[#00c8ff]"}>{health.msgRate}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#4a6080]">Anomaly Score</span>
            <span className={attackType ? "text-[#ef4444]" : "text-[#22c55e]"}>{health.anomalyScore}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#4a6080]">Bus Load</span>
            <span className={attackType === "dos" ? "text-[#ef4444]" : "text-[#22c55e]"}>{health.busLoad}</span>
          </div>
        </div>
      </ScrollArea>
    </aside>
  );
}

function NodeCard({
  name,
  type,
  isUnderAttack,
  attackColor,
  trafficValue,
}: {
  name: string;
  type: string;
  isUnderAttack: boolean;
  attackColor: string;
  trafficValue: number;
}) {
  return (
    <div className="rounded-lg border bg-[#0d1424] p-3" style={{ borderColor: isUnderAttack ? attackColor : COLORS.border }}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className={`h-2.5 w-2.5 rounded-full ${isUnderAttack ? "animate-pulse" : ""}`} style={{ backgroundColor: isUnderAttack ? attackColor : COLORS.cyan }} />
          <span className="text-[13px] font-medium text-white">{name}</span>
        </div>
        <Badge variant={isUnderAttack ? "danger" : "cyan"} className="text-[10px]">
          {isUnderAttack ? "ALERT" : "OK"}
        </Badge>
      </div>

      <div className="mt-2 flex items-center gap-3">
        <p className="text-[11px] text-[#4a6080]">{type}</p>
      </div>

      <div className="mt-2 h-1.5 rounded-full bg-[#0a0e1a]">
        <motion.div
          className="h-full rounded-full"
          style={{ backgroundColor: isUnderAttack ? attackColor : COLORS.cyan }}
          initial={{ width: "0%" }}
          animate={{ width: `${trafficValue}%` }}
          transition={{ duration: 0.4 }}
        />
      </div>

      <AnimatePresence>
        {isUnderAttack ? (
          <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} className="mt-2 text-[10px] text-[#ef4444]" style={MONO_STYLE}>
            UNDER ATTACK
          </motion.p>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

function CenterMetrics({
  attackType,
  packetsAnalyzed,
  threatsDetected,
  responseTime,
  attackedNodes,
}: {
  attackType: AttackType;
  packetsAnalyzed: number;
  threatsDetected: number;
  responseTime: number;
  attackedNodes: NodeKey[];
}) {
  const systemStatus = attackedNodes.length > 0 ? `${attackedNodes.length} Nodes Under Attack` : "All Systems Normal";

  return (
    <section className="flex min-w-0 flex-1 flex-col items-center justify-center bg-[#050510] px-6">
      <div className="w-full max-w-[720px]">
        <div className="mb-8 rounded-xl border border-[#1e3a5f] bg-[#0d1424] p-8">
          <p className="mb-6 text-center text-sm uppercase tracking-[0.2em] text-[#4a6080]">System Status</p>

          <div className="mb-8 flex items-center justify-center">
            <div className="text-center">
              <p className="text-3xl font-bold text-[#f0f4ff]">{systemStatus}</p>
              {attackType && (
                <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-2 text-sm text-[#ef4444]">
                  Attack Type: <span className="font-semibold">{attackType.toUpperCase()}</span> | Severity:{" "}
                  <span className={attackType === "dos" ? "text-[#ef4444]" : "text-[#f59e0b]"}>
                    {attackType === "dos" ? "CRITICAL" : "ELEVATED"}
                  </span>
                </motion.p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div className="rounded-lg border border-[#1e3a5f] bg-[#0a0e1a] p-4 text-center">
              <p className="text-[11px] uppercase tracking-[0.14em] text-[#4a6080]">Packets Analyzed</p>
              <p className="mt-3 text-3xl font-bold text-[#00c8ff]" style={MONO_STYLE}>
                {packetsAnalyzed}
              </p>
            </div>

            <div className="rounded-lg border border-[#1e3a5f] bg-[#0a0e1a] p-4 text-center">
              <p className="text-[11px] uppercase tracking-[0.14em] text-[#4a6080]">Threats Detected</p>
              <p className={`mt-3 text-3xl font-bold ${threatsDetected > 0 ? "text-[#ef4444]" : "text-[#22c55e]"}`} style={MONO_STYLE}>
                {threatsDetected}
              </p>
            </div>

            <div className="rounded-lg border border-[#1e3a5f] bg-[#0a0e1a] p-4 text-center">
              <p className="text-[11px] uppercase tracking-[0.14em] text-[#4a6080]">Response Time</p>
              <p className="mt-3 text-3xl font-bold text-[#00c8ff]" style={MONO_STYLE}>
                {responseTime.toFixed(2)}s
              </p>
            </div>
          </div>

          {attackType && (
            <div className="mt-6 space-y-2">
              <p className="text-xs uppercase tracking-[0.14em] text-[#4a6080]">Affected Nodes</p>
              <div className="flex flex-wrap gap-2">
                {attackedNodes.map((nodeKey) => {
                  const node = NODE_META.find((n) => n.key === nodeKey);
                  return (
                    <Badge key={nodeKey} variant="danger" className="text-xs">
                      {node?.name}
                    </Badge>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="rounded-lg border border-[#1e3a5f] bg-[#0d1424] p-4">
          <p className="text-xs uppercase tracking-[0.2em] text-[#4a6080]">Data Flow</p>
          <div className="mt-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#4a6080]">CAN Bus Activity</span>
              <div className="flex gap-1">
                {Array.from({ length: 8 }).map((_, i) => (
                  <motion.div
                    key={i}
                    className="h-2 w-1 rounded-sm bg-[#00c8ff]"
                    animate={{ opacity: [0.3, 1, 0.3] }}
                    transition={{ duration: 0.8, delay: i * 0.1, repeat: Infinity }}
                  />
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#4a6080]">Node Health</span>
              <span className={attackType ? "text-[#ef4444]" : "text-[#22c55e]"}>
                {attackedNodes.length > 0 ? `${attackedNodes.length}/${NODE_META.length} nodes compromised` : "All nodes healthy"}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function RightPanel({
  attackType,
  agentProgress,
  rawParams,
  optimizedParams
}: {
  attackType: AttackType;
  agentProgress: number;
  rawParams: any;
  optimizedParams: any;
}) {
  const isComplete = agentProgress >= AGENT_STEPS.length;
  const showProtection = !!optimizedParams && attackType;

  return (
    <aside className="w-[280px] shrink-0 border-l border-[#1e3a5f] bg-[#080c18] p-4">
      <p className="mb-4 text-[11px] uppercase tracking-[0.2em] text-[#4a6080]">Agent Response</p>

      {!attackType ? (
        <div className="flex h-[calc(100%-24px)] flex-col items-center justify-center text-center">
          <ShieldCheck className="h-12 w-12 text-[#1e3a5f]" />
          <p className="mt-3 text-sm text-[#4a6080]">Agent standing by</p>
          <p className="mt-1 text-xs text-[#38506f]">Simulate an attack to see the response chain</p>
        </div>
      ) : (
        <ScrollArea className="h-[calc(100%-24px)]">
          <div className="space-y-4">
            <div className="space-y-2">
              {AGENT_STEPS.map((item, idx) => {
                let status: AgentStepStatus = "pending";
                if (idx < agentProgress - 1) status = "done";
                if (idx === agentProgress - 1 && agentProgress <= AGENT_STEPS.length - 1) status = "active";
                if (agentProgress >= AGENT_STEPS.length && idx === AGENT_STEPS.length - 1) status = "done";

                return (
                  <AgentStepCard
                    key={item.step}
                    step={item.step}
                    detail={status === "done" ? item.doneDetail : item.detail}
                    status={status}
                    visible={idx < Math.max(agentProgress, 1)}
                  />
                );
              })}
            </div>

            {/* Tool 5: Physical Protection UI */}
            {showProtection && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-lg border border-[#00c8ff]/30 bg-[#0d1424] p-3 shadow-[0_0_15px_rgba(0,200,255,0.1)]"
              >
                <div className="flex items-center gap-2 mb-3">
                  <ShieldCheck className="h-4 w-4 text-[#00c8ff]" />
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#00c8ff]">Physical Safeguards</p>
                </div>

                <div className="space-y-3">
                  <ProtectionRow
                    label="Speed"
                    raw={rawParams?.speed}
                    optimized={optimizedParams?.speed}
                    unit="km/h"
                  />
                  <ProtectionRow
                    label="Eng. RPM"
                    raw={rawParams?.rpm}
                    optimized={optimizedParams?.rpm}
                    unit=""
                  />

                  <div className="flex items-center justify-between pt-2 border-t border-[#1e3a5f]">
                    <span className="text-[10px] text-[#4a6080]">SAFE MODE</span>
                    <Badge className={optimizedParams?.safe_mode ? "bg-[#ef4444] text-white animate-pulse" : "bg-[#22c55e] text-white"}>
                      {optimizedParams?.safe_mode ? "ACTIVE" : "STANDBY"}
                    </Badge>
                  </div>
                </div>
              </motion.div>
            )}

            <AnimatePresence>
              {isComplete ? (
                <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className="rounded-lg border border-[#22c55e] bg-[#052010] p-4">
                  <p className="text-sm font-semibold text-[#22c55e]">✓ Threat Neutralized</p>
                  <p className="mt-2 text-xs text-[#4a6080]" style={MONO_STYLE}>
                    {optimizedParams?.action_taken || "Autonomous protection active."}
                  </p>
                  <Link
                    href={`/chat?message=${encodeURIComponent(`Analyze the ${attackType} attack. Raw speed was ${rawParams?.speed}km/h, but Protection Engine limited it to ${optimizedParams?.speed}km/h. Explain how this saved the vehicle.`)}`}
                    className="mt-4 flex items-center justify-center gap-2 w-full rounded-md bg-[#00c8ff] py-2 text-xs font-bold text-[#050510] hover:bg-[#00c8ff]/80 transition-all"
                  >
                    <Bot className="h-3 w-3" />
                    CONSULT AGENT AI
                  </Link>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>
        </ScrollArea>
      )}
    </aside>
  );
}

function ProtectionRow({ label, raw, optimized, unit }: { label: string, raw: number, optimized: number, unit: string }) {
  const isCapped = raw !== optimized;
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-[10px]">
        <span className="text-[#4a6080]">{label}</span>
        {isCapped && <span className="text-[#ef4444] font-bold">LIMITED</span>}
      </div>
      <div className="flex items-center gap-2">
        <div className="flex-1 h-1.5 bg-[#0a0e1a] rounded-full overflow-hidden flex">
          <div className="bg-[#ef4444]/30 h-full" style={{ width: `${Math.min((raw / 10000) * 100, 100)}%` }} />
          <div className="bg-[#00c8ff] h-full -ml-full" style={{ width: `${Math.min((optimized / 10000) * 100, 100)}%` }} />
        </div>
        <span className="text-[10px] tabular-nums" style={MONO_STYLE}>
          {Math.round(optimized)}{unit}
        </span>
      </div>
    </div>
  );
}

function AgentStepCard({
  step,
  detail,
  status,
  visible,
}: {
  step: string;
  detail: string;
  status: AgentStepStatus;
  visible: boolean;
}) {
  if (!visible) return null;

  const borderColor = status === "done" ? COLORS.green : status === "active" ? COLORS.cyan : status === "failed" ? COLORS.red : COLORS.border;

  return (
    <motion.div
      initial={{ opacity: 0, x: 18 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.25 }}
      className="rounded-r-lg border-l-[3px] bg-[#0d1424] px-3 py-2"
      style={{ borderLeftColor: borderColor, opacity: status === "pending" ? 0.7 : 1 }}
    >
      <div className="flex items-start gap-2">
        <span className="mt-0.5">
          {status === "active" ? (
            <Loader2 className="h-4 w-4 animate-spin text-[#00c8ff]" />
          ) : status === "done" ? (
            <CheckCircle2 className="h-4 w-4 text-[#22c55e]" />
          ) : status === "failed" ? (
            <XCircle className="h-4 w-4 text-[#ef4444]" />
          ) : (
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#1e3a5f]" />
          )}
        </span>

        <div className="min-w-0">
          <p className="text-[13px] text-[#f0f4ff]">{step}</p>
          <p className="mt-1 text-[11px] text-[#4a6080]">{detail}</p>
        </div>
      </div>
    </motion.div>
  );
}

function BottomLogStrip({ logs, attackType }: { logs: LogEntry[]; attackType: AttackType }) {
  return (
    <section className="flex h-40 flex-col border-t border-[#1e3a5f] bg-[#030810]">
      <div className="flex items-center justify-between border-b border-[#1e3a5f] px-4 py-2">
        <div className="flex items-center gap-2">
          <Terminal className="h-3.5 w-3.5 text-[#4a6080]" />
          <span className="text-[12px] uppercase tracking-[0.2em] text-[#4a6080]">Intrusion Log</span>
          <span className="inline-flex items-center gap-1 rounded-full border border-[#22c55e]/50 bg-[#22c55e]/10 px-2 py-0.5 text-[10px] text-[#22c55e]">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#22c55e]" />
            LIVE
          </span>
        </div>
      </div>

      <ScrollArea className="flex-1 px-4 py-1">
        <div className="space-y-0.5" style={MONO_STYLE}>
          <AnimatePresence initial={false}>
            {logs.map((log) => (
              <LogLine key={log.id} entry={log} />
            ))}
          </AnimatePresence>
        </div>
      </ScrollArea>
    </section>
  );
}

function LogLine({ entry }: { entry: LogEntry }) {
  const tagStyle =
    entry.source === "ATTACK"
      ? "border-[#ef4444]/50 text-[#ef4444] bg-[#ef4444]/10"
      : entry.source === "WARN"
        ? "border-[#f59e0b]/50 text-[#f59e0b] bg-[#f59e0b]/10"
        : entry.source === "AGENT"
          ? "border-[#00c8ff]/50 text-[#00c8ff] bg-[#00c8ff]/10"
          : entry.source === "SENSOR"
            ? "border-[#3b82f6]/50 text-[#3b82f6] bg-[#3b82f6]/10"
            : "border-[#4a6080]/50 text-[#4a6080] bg-[#1e3a5f]/30";

  const textColor =
    entry.source === "ATTACK"
      ? "text-[#ef4444]"
      : entry.source === "WARN"
        ? "text-[#f59e0b]"
        : entry.source === "AGENT"
          ? "text-[#00c8ff]"
          : "text-[#4a9080]";

  return (
    <motion.div
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 4 }}
      transition={{ duration: 0.15 }}
      className="flex items-center gap-3 py-[2px] text-[11px]"
    >
      <span className="w-[90px] shrink-0 text-[#00c8ff]">{entry.timestamp}</span>
      <span className={`inline-flex w-[70px] shrink-0 items-center justify-center rounded-full border px-2 py-0.5 text-[10px] ${tagStyle}`}>
        [{entry.source}]
      </span>
      <span className={`min-w-0 flex-1 ${textColor}`}>{entry.message}</span>
    </motion.div>
  );
}
