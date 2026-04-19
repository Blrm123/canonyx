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
  Circle,
  LayoutDashboard,
  MessageSquare,
  Radio,
  RefreshCw,
  ScrollText,
  Send,
  Settings,
  ShieldAlert,
  Sparkles,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";

type AttackType = "dos" | "fuzzy" | "rpm" | "gear" | null;
type Severity = "low" | "medium" | "high";
type Role = "user" | "assistant" | "system";

type ChatMessageType = {
  id: string;
  role: Role;
  text: string;
  timestamp: string;
};

type ChatContext = {
  attackType: AttackType;
  affectedNodes: string[];
  severity: Severity;
  recentLogs: string[];
  attackData?: any;
};

const COLORS = {
  bg: "#050510",
  panel: "#0a0e1a",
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
  { icon: MessageSquare, label: "AI Chat", href: "/chat", active: true },
  { icon: ScrollText, label: "Attack History", href: "/history" },
  { icon: Bot, label: "Agent Actions", href: "/actions" },
  { icon: Settings, label: "Settings" },
];



const ATTACK_CONTEXT_MAP: Record<Exclude<AttackType, null>, { affectedNodes: string[]; severity: Severity }> = {
  dos: { affectedNodes: ["ECU", "Brake System", "Sensors"], severity: "high" },
  fuzzy: { affectedNodes: ["Steering", "Sensors"], severity: "medium" },
  rpm: { affectedNodes: ["Engine Controller"], severity: "medium" },
  gear: { affectedNodes: ["Transmission Unit"], severity: "medium" },
};

const LOG_POOLS: Record<Exclude<AttackType, null>, string[]> = {
  dos: [
    "FLOOD DETECTED - 0x7FF Dominating Bus",
    "Model 'dos.joblib' triggered High Severity",
    "Bus latency spike: 42ms",
  ],
  fuzzy: [
    "FUZZY SCAN DETECTED - Random IDs observed",
    "Model 'fuzzy.joblib' triggered",
    "Undefined CAN nodes responding",
  ],
  rpm: [
    "RPM DATA ANOMALY - Out of range values",
    "Model 'rpm.joblib' triggered",
    "Engine sync error detected",
  ],
  gear: [
    "GEAR SHIFT CONFLICT - Invalid state",
    "Model 'gear.joblib' triggered",
    "Transmission buffer overflow",
  ],
};

const NORMAL_LOGS = [
  "CAN bus stable at 247 msg/s",
  "Anomaly score maintained at 0.02",
  "All nodes reporting nominal heartbeat",
  "No malicious signatures detected",
];

const hasClerkConfig = !!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
const hasAnthropicKey = !!process.env.NEXT_PUBLIC_ANTHROPIC_ENABLED;
const INITIAL_TIMESTAMP = "--:--:--";

function nowTime() {
  const now = new Date();
  const hh = now.getHours().toString().padStart(2, "0");
  const mm = now.getMinutes().toString().padStart(2, "0");
  const ss = now.getSeconds().toString().padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

function getSeverityColor(severity: Severity) {
  if (severity === "high") return COLORS.red;
  if (severity === "medium") return COLORS.amber;
  return COLORS.green;
}

function ChatCore() {
  const { isOpen, isMobile, setIsOpen } = useSidebarContext();
  const searchParams = useSearchParams();
  const attackParam = searchParams.get("attack") as AttackType;
  const initialMessage = searchParams.get("message");

  const [attackType, setAttackType] = useState<AttackType>(attackParam || null);
  const [recentLogs, setRecentLogs] = useState<string[]>([
    "FLOOD DETECTED - 0x7FF Dominating Bus",
    "Model 'dos.joblib' triggered High Severity",
  ]);
  const [messages, setMessages] = useState<ChatMessageType[]>([]);
  const [isHistoryLoaded, setIsHistoryLoaded] = useState(false);

  // Load history from localStorage on mount
  useEffect(() => {
    const saved = localStorage.getItem("ids_chat_history");
    if (saved) {
      try {
        setMessages(JSON.parse(saved));
      } catch (e) {
        console.error("Failed to parse chat history:", e);
      }
    } else {
      setMessages([
        {
          id: "initial-assistant",
          role: "assistant",
          text: "Context synced from IDS monitor. AI Agent ready for deep reasoning.",
          timestamp: INITIAL_TIMESTAMP,
        },
      ]);
    }
    setIsHistoryLoaded(true);
  }, []);

  // Save history to localStorage whenever messages change
  useEffect(() => {
    if (isHistoryLoaded && messages.length > 0) {
      localStorage.setItem("ids_chat_history", JSON.stringify(messages));
    }
  }, [messages, isHistoryLoaded]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const bottomAnchorRef = useRef<HTMLDivElement | null>(null);

  const context = useMemo<ChatContext>(() => {
    if (!attackType) {
      return {
        attackType: null,
        affectedNodes: [],
        severity: "low",
        recentLogs,
      };
    }

    // Mapping for new model-based nodes
    const NODE_MAP: Record<string, { nodes: string[]; severity: Severity }> = {
      dos: { nodes: ["DoS Engine", "ECU"], severity: "high" },
      fuzzy: { nodes: ["Fuzzy Logic", "CAN Nodes"], severity: "high" },
      rpm: { nodes: ["RPM Monitor", "Engine Speed"], severity: "medium" },
      gear: { nodes: ["Gear Controller", "Transmission"], severity: "medium" },
    };

    const details = NODE_MAP[attackType] || { nodes: [attackType], severity: "medium" };

    // Attack payload signatures
    const ATTACK_DATA_MAP: Record<string, any> = {
      dos: { canId: "0x7FF", payload: "FF FF FF FF FF FF FF FF", frequency: "4820 msg/sec", anomaly: "Bus load > 95%" },
      fuzzy: { canId: "Multiple/Random", payload: "A2 3F 00 1C D4 88 F1 02", frequency: "High burst", anomaly: "Undefined nodes responding" },
      rpm: { canId: "0x1A3", payload: "00 C8 0A 1B 00 00 00 00", anomaly: "Speed sensor values mathematically impossible given gear state" },
      gear: { canId: "0x2F0", payload: "00 00 00 01 00 00 00 00", anomaly: "Reverse gear requested while vehicle moving at 60km/h" }
    };

    return {
      attackType,
      affectedNodes: details.nodes,
      severity: details.severity,
      recentLogs,
      attackData: attackType ? ATTACK_DATA_MAP[attackType] : null,
    };
  }, [attackType, recentLogs]);

  const hasAutoFired = useRef(false);

  useEffect(() => {
    if (initialMessage && !hasAutoFired.current) {
      hasAutoFired.current = true;
      void sendMessage(initialMessage);
    }
  }, [initialMessage, context]);

  useEffect(() => {
    const timer = setInterval(() => {
      const pool = attackType ? LOG_POOLS[attackType] : NORMAL_LOGS;
      const next = pool[Math.floor(Math.random() * pool.length)];
      setRecentLogs((prev) => [next, ...prev].slice(0, 6));
    }, 1100);

    return () => clearInterval(timer);
  }, [attackType]);

  function clearChat() {
    localStorage.removeItem("ids_chat_history");
    setMessages([
      {
        id: "initial-assistant",
        role: "assistant",
        text: "Context synced from IDS monitor. AI Agent ready for deep reasoning.",
        timestamp: INITIAL_TIMESTAMP,
      },
    ]);
  }

  useEffect(() => {
    bottomAnchorRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  async function sendMessage(rawText: string) {
    const text = rawText.trim();
    if (!text || isLoading) return;

    // 1. Add User Message
    const userMsg: ChatMessageType = {
      id: `user-${Date.now()}`,
      role: "user",
      text,
      timestamp: nowTime(),
    };

    // 2. Add System Context Message if this is the first message with context
    const messagesToAdd: ChatMessageType[] = [userMsg];
    if (context.attackType && messages.length <= 1) {
      messagesToAdd.unshift({
        id: `system-${Date.now()}`,
        role: "system",
        text: `Forensic Context Linked: ${context.attackType.toUpperCase()} Attack detected on [${context.affectedNodes.join(", ")}]. Severity: ${context.severity.toUpperCase()}.`,
        timestamp: nowTime(),
      });
    }

    setMessages((prev) => [...prev, ...messagesToAdd]);
    setInput("");
    setIsLoading(true);

    try {
      const history = messages
        .filter((m) => m.role !== "system")
        .slice(-8)
        .map((m) => ({
          role: m.role === "assistant" ? "assistant" : "user",
          content: m.text,
        }));

      const res = await fetch("http://127.0.0.1:8001/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, context, history }),
      });

      if (!res.ok || !res.body) throw new Error("Stream connection failed");

      // 3. Create placeholder for Assistant message
      const assistantId = `assistant-${Date.now()}`;
      setMessages((prev) => [
        ...prev,
        { id: assistantId, role: "assistant", text: "", timestamp: nowTime() }
      ]);

      // 4. Read the Stream
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let cumulativeText = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        cumulativeText += chunk;

        // Update the last message in real-time
        setMessages((prev) => {
          const next = [...prev];
          const target = next.find(m => m.id === assistantId);
          if (target) target.text = cumulativeText;
          return next;
        });
      }
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: `assistant-error-${Date.now()}`,
          role: "assistant",
          text: `[Stream Error]: Connection to Agent interrupted. ${err.message}`,
          timestamp: nowTime(),
        },
      ]);
    } finally {
      setIsLoading(false);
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
              <p className="text-xs text-[#4a6080]">Assistant Status</p>
              <div className="mt-2 flex items-center gap-2 text-sm text-[#f0f4ff]">
                <span className="h-2 w-2 rounded-full bg-[#22c55e]" />
                Connected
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
          <ChatHeader
            context={context}
            attackType={attackType}
            onAttackTypeChange={setAttackType}
            onClearChat={clearChat}
            aiConnected={hasAnthropicKey}
          />

          <div className="mt-6 grid gap-4 lg:grid-cols-[1fr_300px]">
            <section className="rounded-xl border border-[#1e3a5f] bg-[#0d1424]">
              <ChatWindow messages={messages}>
                <AnimatePresence>
                  {isLoading ? <LoadingIndicator /> : null}
                </AnimatePresence>
                <div ref={bottomAnchorRef} />
              </ChatWindow>



              <div className="border-t border-[#1e3a5f] p-4">
                <ChatInput
                  value={input}
                  disabled={isLoading}
                  onChange={setInput}
                  onSend={() => {
                    void sendMessage(input);
                  }}
                />
              </div>
            </section>

            <aside className="space-y-4">
              <Card className="p-4">
                <p className="text-xs uppercase tracking-[0.16em] text-[#4a6080]">Live Context</p>
                <div className="mt-3 space-y-2 text-sm">
                  <ContextRow label="Attack Type" value={context.attackType ? context.attackType.toUpperCase() : "NONE"} color={context.attackType ? COLORS.cyan : COLORS.green} />
                  <ContextRow label="Severity" value={context.severity.toUpperCase()} color={getSeverityColor(context.severity)} />
                  <ContextRow label="Affected" value={context.affectedNodes.length ? context.affectedNodes.join(", ") : "None"} color={COLORS.text} />
                </div>
              </Card>

              <Card className="p-4">
                <p className="text-xs uppercase tracking-[0.16em] text-[#4a6080]">Recent Logs</p>
                <div className="mt-3 space-y-2" style={MONO_STYLE}>
                  {context.recentLogs.map((log, index) => (
                    <p key={`${log}-${index}`} className="rounded-md bg-[#050510] px-2 py-1 text-[11px] text-[#00c8ff]">
                      {log}
                    </p>
                  ))}
                </div>
              </Card>
            </aside>
          </div>
        </div>
      </main>
    </div>
  );
}

function ChatHeader({
  context,
  attackType,
  onAttackTypeChange,
  onClearChat,
  aiConnected,
}: {
  context: ChatContext;
  attackType: AttackType;
  onAttackTypeChange: (next: AttackType) => void;
  onClearChat: () => void;
  aiConnected: boolean;
}) {
  return (
    <div className="rounded-xl border border-[#1e3a5f] bg-[#0d1424] p-4">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <Link href="/dashboard">
              <Button variant="ghost" size="sm" className="text-[#f0f4ff] hover:bg-[#1e3a5f]/40">
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </Link>

            <div>
              <h1 className="text-[28px] font-medium text-[#f0f4ff]">AI Security Assistant</h1>
              <p className="mt-1 text-[13px] text-[#4a6080]">
                Explainable insights for vehicle intrusion detection
              </p>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Badge variant="cyan" className="gap-2">
              <Circle className="h-2.5 w-2.5 fill-current" />
              {aiConnected ? "Connected to AI" : "Local AI Fallback"}
            </Badge>
            <Badge className="border-[#1e3a5f] bg-[#050510] text-[#f0f4ff]" style={MONO_STYLE}>
              Severity: {context.severity.toUpperCase()}
            </Badge>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-[#1e3a5f] bg-[#050510] p-1">
            <AttackToggleButton
              label="No Attack"
              active={!attackType}
              onClick={() => onAttackTypeChange(null)}
            />
            <AttackToggleButton
              label="DoS"
              active={attackType === "dos"}
              onClick={() => onAttackTypeChange("dos")}
            />
            <AttackToggleButton
              label="Fuzzy"
              active={attackType === "fuzzy"}
              onClick={() => onAttackTypeChange("fuzzy")}
            />
            <AttackToggleButton
              label="RPM"
              active={attackType === "rpm"}
              onClick={() => onAttackTypeChange("rpm")}
            />
            <AttackToggleButton
              label="Gear"
              active={attackType === "gear"}
              onClick={() => onAttackTypeChange("gear")}
            />
          </div>

          <Button variant="outline" className="border-[#ef4444] text-[#ef4444] hover:bg-[#ef4444]/10" onClick={onClearChat}>
            <Trash2 className="h-4 w-4" />
            Clear Chat
          </Button>
        </div>
      </div>
    </div>
  );
}

function AttackToggleButton({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      className={`rounded-md px-3 py-1.5 text-xs transition-colors ${active ? "bg-[#00c8ff]/20 text-[#00c8ff]" : "text-[#4a6080] hover:bg-[#1e3a5f]/60"
        }`}
      onClick={onClick}
      type="button"
    >
      {label}
    </button>
  );
}

function ChatWindow({
  messages,
  children,
}: {
  messages: ChatMessageType[];
  children?: React.ReactNode;
}) {
  return (
    <ScrollArea className="h-[56vh] min-h-[420px] p-4">
      <div className="space-y-3">
        {messages.map((msg) => (
          <ChatMessage key={msg.id} message={msg} />
        ))}
        {children}
      </div>
    </ScrollArea>
  );
}

function ChatMessage({ message }: { message: ChatMessageType }) {
  const isUser = message.role === "user";
  const isSystem = message.role === "system";

  const containerClass = isUser
    ? "ml-auto max-w-[80%] bg-[#00c8ff]/15 border-[#00c8ff]/50"
    : isSystem
      ? "mx-auto max-w-[90%] bg-[#1e3a5f]/40 border-[#1e3a5f]"
      : "mr-auto max-w-[90%] bg-[#050510] border-[#1e3a5f]";

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className={`rounded-lg border px-3 py-2 ${containerClass}`}
    >
      <div className="mb-1 flex items-center justify-between gap-3">
        <span className="text-[11px] uppercase tracking-[0.14em] text-[#4a6080]">
          {message.role === "assistant" ? "AI Assistant" : message.role}
        </span>
        <span className="text-[10px] text-[#4a6080]" style={MONO_STYLE}>
          {message.timestamp}
        </span>
      </div>

      <div className="space-y-1 text-sm leading-relaxed text-[#f0f4ff]">
        {message.text.split("\n").map((line, idx) => (
          <HighlightedLine key={`${message.id}-${idx}`} line={line} />
        ))}
      </div>
    </motion.div>
  );
}

function HighlightedLine({ line }: { line: string }) {
  const keyPrefixes = [
    "Attack Type:",
    "Severity:",
    "Affected Nodes:",
    "Why Detected:",
    "Recommended Action:",
    "System Decision Summary:",
    "Reasoning:",
  ];

  const matched = keyPrefixes.find((prefix) => line.startsWith(prefix));

  if (!matched) {
    return <p>{line}</p>;
  }

  const value = line.slice(matched.length).trim();

  return (
    <p>
      <span className="font-semibold text-[#00c8ff]">{matched}</span> <span>{value}</span>
    </p>
  );
}



function ChatInput({
  value,
  disabled,
  onChange,
  onSend,
}: {
  value: string;
  disabled: boolean;
  onChange: (next: string) => void;
  onSend: () => void;
}) {
  return (
    <div>
      <div className="flex gap-2">
        <textarea
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              onSend();
            }
          }}
          placeholder="Ask the assistant why an attack was flagged, what actions were taken, or what to do next..."
          className="min-h-[80px] flex-1 resize-none rounded-lg border border-[#1e3a5f] bg-[#050510] px-3 py-2 text-sm text-[#f0f4ff] outline-none placeholder:text-[#4a6080] focus:border-[#00c8ff]"
        />

        <Button
          onClick={onSend}
          disabled={disabled || !value.trim()}
          className="h-auto border border-[#00c8ff] bg-[#00c8ff]/10 text-[#00c8ff] hover:bg-[#00c8ff]/20"
        >
          {disabled ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        </Button>
      </div>

      <p className="mt-2 text-[11px] text-[#4a6080]">Press Enter to send, Shift+Enter for a new line.</p>
    </div>
  );
}

function LoadingIndicator() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 6 }}
      className="mr-auto max-w-[80%] rounded-lg border border-[#1e3a5f] bg-[#050510] px-3 py-2"
    >
      <div className="mb-1 flex items-center gap-2 text-[11px] uppercase tracking-[0.14em] text-[#4a6080]">
        <Sparkles className="h-3.5 w-3.5 text-[#00c8ff]" />
        AI Assistant
      </div>
      <p className="text-sm text-[#00c8ff]" style={MONO_STYLE}>
        AI is analyzing...
      </p>
    </motion.div>
  );
}

function ContextRow({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color: string;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="text-xs text-[#4a6080]">{label}</span>
      <span className="text-right text-xs" style={{ color, ...MONO_STYLE }}>
        {value}
      </span>
    </div>
  );
}

export default function ChatPage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center bg-[#050510] text-[#00c8ff]">Loading Agent...</div>}>
      <ChatCore />
    </Suspense>
  );
}
