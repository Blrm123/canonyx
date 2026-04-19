"use client";

import { cn } from "@/lib/utils";
import Link from "next/link";
import React, {
  createContext,
  useState,
  useContext,
  useCallback,
  useRef,
  useEffect,
} from "react";
import { AnimatePresence, motion } from "motion/react";

const MouseEnterContext = createContext<
  [boolean, React.Dispatch<React.SetStateAction<boolean>>] | undefined
>(undefined);

export const CardContainer = ({
  children,
  className,
  containerClassName,
}: {
  children?: React.ReactNode;
  className?: string;
  containerClassName?: string;
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isMouseEntered, setIsMouseEntered] = useState(false);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!containerRef.current) return;
    const { left, top, width, height } =
      containerRef.current.getBoundingClientRect();
    const x = (e.clientX - left - width / 2) / 25;
    const y = (e.clientY - top - height / 2) / 25;
    containerRef.current.style.transform = `rotateY(${x}deg) rotateX(${y}deg)`;
  };

  const handleMouseEnter = () => {
    setIsMouseEntered(true);
  };

  const handleMouseLeave = () => {
    if (!containerRef.current) return;
    setIsMouseEntered(false);
    containerRef.current.style.transform = "rotateY(0deg) rotateX(0deg)";
  };

  return (
    <MouseEnterContext.Provider value={[isMouseEntered, setIsMouseEntered]}>
      <div
        className={cn("flex items-center justify-center py-20", containerClassName)}
        style={{
          perspective: "1000px",
        }}
      >
        <div
          ref={containerRef}
          onMouseEnter={handleMouseEnter}
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          className={cn(
            "relative flex items-center justify-center transition-all duration-200 ease-linear",
            className,
          )}
          style={{
            transformStyle: "preserve-3d",
          }}
        >
          {children}
        </div>
      </div>
    </MouseEnterContext.Provider>
  );
};

export const CardBody = ({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) => {
  return (
    <div
      className={cn(
        "h-96 w-96 [transform-style:preserve-3d] [&>*]:[transform-style:preserve-3d]",
        className,
      )}
    >
      {children}
    </div>
  );
};

export const CardItem = ({
  as: Tag = "div",
  children,
  className,
  translateX = 0,
  translateY = 0,
  translateZ = 0,
  rotateX = 0,
  rotateY = 0,
  rotateZ = 0,
  ...rest
}: {
  as?: React.ElementType;
  children: React.ReactNode;
  className?: string;
  translateX?: number | string;
  translateY?: number | string;
  translateZ?: number | string;
  rotateX?: number | string;
  rotateY?: number | string;
  rotateZ?: number | string;
  [key: string]: unknown;
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [isMouseEntered] = useMouseEnter();

  useEffect(() => {
    if (!ref.current) return;

    if (isMouseEntered) {
      ref.current.style.transform = `translateX(${translateX}px) translateY(${translateY}px) translateZ(${translateZ}px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) rotateZ(${rotateZ}deg)`;
    } else {
      ref.current.style.transform =
        "translateX(0px) translateY(0px) translateZ(0px) rotateX(0deg) rotateY(0deg) rotateZ(0deg)";
    }
  }, [isMouseEntered, rotateX, rotateY, rotateZ, translateX, translateY, translateZ]);

  return (
    <Tag
      ref={ref}
      className={cn("w-fit transition duration-200 ease-linear", className)}
      {...rest}
    >
      {children}
    </Tag>
  );
};

export const useMouseEnter = () => {
  const context = useContext(MouseEnterContext);
  if (context === undefined) {
    throw new Error("useMouseEnter must be used within a MouseEnterProvider");
  }
  return context;
};

export const FlipWords = ({
  words,
  duration = 3000,
  className,
}: {
  words: string[];
  duration?: number;
  className?: string;
}) => {
  const [currentWord, setCurrentWord] = useState(words[0]);
  const [isAnimating, setIsAnimating] = useState(false);
  const timeoutRef = useRef<number | null>(null);

  const startAnimation = useCallback(() => {
    const word = words[words.indexOf(currentWord) + 1] || words[0];
    setCurrentWord(word);
    setIsAnimating(true);
  }, [currentWord, words]);

  useEffect(() => {
    if (!isAnimating) {
      timeoutRef.current = window.setTimeout(() => {
        startAnimation();
      }, duration);
    }

    return () => {
      if (timeoutRef.current) {
        window.clearTimeout(timeoutRef.current);
      }
    };
  }, [isAnimating, duration, startAnimation]);

  return (
    <AnimatePresence
      mode="wait"
      onExitComplete={() => {
        setIsAnimating(false);
      }}
    >
      <motion.span
        initial={{
          opacity: 0,
          y: 10,
        }}
        animate={{
          opacity: 1,
          y: 0,
        }}
        transition={{
          type: "spring",
          stiffness: 100,
          damping: 10,
        }}
        exit={{
          opacity: 0,
          y: -40,
          x: 40,
          filter: "blur(8px)",
          scale: 1.6,
          position: "absolute",
        }}
        className={cn(
          "relative z-10 inline-block px-2 text-left text-cyan-100",
          className,
        )}
        key={currentWord}
      >
        {currentWord.split(" ").map((word, wordIndex) => (
          <motion.span
            key={word + wordIndex}
            initial={{ opacity: 0, y: 10, filter: "blur(8px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            transition={{
              delay: wordIndex * 0.3,
              duration: 0.3,
            }}
            className="inline-block whitespace-nowrap"
          >
            {word.split("").map((letter, letterIndex) => (
              <motion.span
                key={word + letterIndex}
                initial={{ opacity: 0, y: 10, filter: "blur(8px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                transition={{
                  delay: wordIndex * 0.3 + letterIndex * 0.05,
                  duration: 0.2,
                }}
                className="inline-block"
              >
                {letter}
              </motion.span>
            ))}
            <span className="inline-block">&nbsp;</span>
          </motion.span>
        ))}
      </motion.span>
    </AnimatePresence>
  );
};

const FEATURE_SECTIONS = [
  {
    title: "Landing / Auth Page",
    tag: "Gate",
    signal: "Identity mesh synced",
    latency: "42 ms",
    description:
      "Minimal welcome with brand story and Clerk sign in/sign up as the secure entry point.",
  },
  {
    title: "Dashboard (Main)",
    tag: "Judge View",
    signal: "Telemetry fusion active",
    latency: "28 ms",
    description:
      "Live CAN stream, active attack detection, severity indicators, and one-click agent actions in one command center.",
  },
  {
    title: "Live Attack Monitor",
    tag: "Incident Mode",
    signal: "Escalation lane armed",
    latency: "19 ms",
    description:
      "Full-screen, high-visibility monitoring mode built for fast response during ongoing attack scenarios.",
  },
  {
    title: "Chat Area",
    tag: "Explainable AI",
    signal: "Reasoning channel open",
    latency: "61 ms",
    description:
      "Claude API-powered assistant to explain risk scoring, justify flags, and guide immediate mitigation steps.",
  },
  {
    title: "Attack History / Logs",
    tag: "Forensics",
    signal: "Event ledger indexed",
    latency: "33 ms",
    description:
      "Searchable and filterable logs with timestamp, attack type, severity, and agent response. Export-ready.",
  },
  {
    title: "Agent Actions Center",
    tag: "Autonomy",
    signal: "Policy executor ready",
    latency: "24 ms",
    description:
      "Timeline of autonomous actions with decision reason, trigger context, and execution status.",
  },
  {
    title: "Settings / Profile",
    tag: "Control",
    signal: "Fail-safe profile locked",
    latency: "39 ms",
    description:
      "Clerk profile, notification preferences, alert thresholds, safe mode, and emergency contacts.",
  },
];

const QUICK_STATS = [
  { label: "Packets Analyzed", value: "1.2M", trend: "+14.8%" },
  { label: "Threats Neutralized", value: "347", trend: "+21 today" },
  { label: "Avg Response Time", value: "41 ms", trend: "-9 ms" },
  { label: "Fleet Uptime", value: "99.992%", trend: "Stable" },
];

const LIVE_TICKER = [
  "CAN bus integrity check: PASS",
  "Adaptive firewall policy: tuned +2.1%",
  "Anomaly classifier confidence: 98.4%",
  "Emergency lane simulation: ready",
  "Operator decision latency: 0.9s",
  "Edge gateway handshake: stable",
];

const INCIDENT_FEED = [
  {
    title: "Spoofing burst blocked",
    time: "04s ago",
    severity: "High",
    action: "Route isolated + fallback profile enforced",
  },
  {
    title: "Suspicious ECU replay detected",
    time: "22s ago",
    severity: "Medium",
    action: "Challenge-response triggered",
  },
  {
    title: "Policy drift warning",
    time: "47s ago",
    severity: "Low",
    action: "Auto-correct queued for operator review",
  },
];

const FLOATING_BEACONS = [
  { top: "12%", left: "8%", size: "h-2 w-2", delay: "[animation-delay:0ms]" },
  { top: "20%", left: "84%", size: "h-1.5 w-1.5", delay: "[animation-delay:600ms]" },
  { top: "42%", left: "18%", size: "h-2.5 w-2.5", delay: "[animation-delay:1100ms]" },
  { top: "54%", left: "78%", size: "h-1.5 w-1.5", delay: "[animation-delay:1400ms]" },
  { top: "76%", left: "10%", size: "h-2 w-2", delay: "[animation-delay:300ms]" },
  { top: "82%", left: "72%", size: "h-2.5 w-2.5", delay: "[animation-delay:950ms]" },
];

const HERO_FLIP_WORDS = [
  "a mission console",
  "a live defense grid",
  "an autonomous SOC cockpit",
  "an AI co-pilot interface",
];

export default function LandingPage() {
  const [mousePosition, setMousePosition] = useState({ x: 50, y: 50 });
  const [activeModule, setActiveModule] = useState(FEATURE_SECTIONS[0].title);
  const [packetRate, setPacketRate] = useState(18240);
  const [riskScore, setRiskScore] = useState(23);
  const [incidentIndex, setIncidentIndex] = useState(0);

  const handlePointerMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const { left, top, width, height } =
      e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - left) / width) * 100;
    const y = ((e.clientY - top) / height) * 100;

    setMousePosition({
      x: Number.isFinite(x) ? x : 50,
      y: Number.isFinite(y) ? y : 50,
    });
  };

  useEffect(() => {
    const telemetryTimer = window.setInterval(() => {
      setPacketRate((prev) => {
        const drift = Math.floor(Math.random() * 640) - 320;
        return Math.max(16000, Math.min(24000, prev + drift));
      });

      setRiskScore((prev) => {
        const drift = Math.floor(Math.random() * 7) - 3;
        return Math.max(12, Math.min(38, prev + drift));
      });
    }, 1400);

    const incidentTimer = window.setInterval(() => {
      setIncidentIndex((prev) => (prev + 1) % INCIDENT_FEED.length);
    }, 3000);

    return () => {
      window.clearInterval(telemetryTimer);
      window.clearInterval(incidentTimer);
    };
  }, []);

  return (
    <div
      className="relative isolate min-h-screen overflow-hidden bg-[#020714] px-6 py-14 text-white md:px-10 lg:px-16"
      onMouseMove={handlePointerMove}
    >
      <div className="pointer-events-none absolute left-1/2 top-[10%] z-20 h-[44rem] w-[44rem] -translate-x-[72%] -translate-y-[62%] scale-50 rounded-full bg-gradient-to-br from-cyan-100/45 via-cyan-300/35 to-transparent opacity-0 blur-3xl mix-blend-screen [animation:spotlight_2s_ease_0.75s_1_forwards]" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(8,15,40,0.4),rgba(2,7,20,0.95))]" />
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(148,163,184,0.08)_1px,transparent_1px),linear-gradient(to_bottom,rgba(148,163,184,0.08)_1px,transparent_1px)] bg-[size:64px_64px] [mask-image:radial-gradient(circle_at_center,black,transparent_78%)]" />
      <div
        className="pointer-events-none absolute inset-0 opacity-80 transition duration-300"
        style={{
          background: `radial-gradient(600px circle at ${mousePosition.x}% ${mousePosition.y}%, rgba(34,211,238,0.24), transparent 45%)`,
        }}
      />
      <div className="pointer-events-none absolute -top-44 left-1/2 h-[34rem] w-[34rem] -translate-x-1/2 rounded-full bg-cyan-500/25 blur-[140px]" />
      <div className="pointer-events-none absolute -bottom-36 right-10 h-80 w-80 rounded-full bg-blue-500/20 blur-[120px]" />
      {FLOATING_BEACONS.map((beacon) => (
        <span
          key={`${beacon.top}-${beacon.left}`}
          className={cn(
            "pointer-events-none absolute animate-pulse rounded-full bg-cyan-200/90 shadow-[0_0_22px_rgba(34,211,238,0.95)]",
            beacon.size,
            beacon.delay,
          )}
          style={{ top: beacon.top, left: beacon.left }}
        />
      ))}

      <div className="relative mx-auto flex w-full max-w-6xl flex-col justify-between gap-16">
        <header className="flex items-center justify-between">
          <div>
            <p className="text-lg font-semibold tracking-wide text-cyan-200">
              VIDAR Shield
            </p>
            <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
              AI-powered in-vehicle cyber defense
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/sign-in"
              className="rounded-full border border-white/25 px-5 py-2 text-sm font-medium transition hover:border-white/50 hover:bg-white/10"
            >
              Log in
            </Link>
            <Link
              href="/sign-up"
              className="rounded-full bg-cyan-400 px-5 py-2 text-sm font-semibold text-slate-950 transition hover:bg-cyan-300"
            >
              Sign up
            </Link>
          </div>
        </header>

        <section className="space-y-8">
          <p className="inline-flex rounded-full border border-cyan-300/30 bg-cyan-300/10 px-4 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-cyan-100">
            Real-time automotive security platform
          </p>

          <div className="relative overflow-hidden rounded-xl border border-cyan-300/25 bg-cyan-300/5 py-2">
            <div className="pointer-events-none absolute inset-y-0 left-0 w-14 bg-gradient-to-r from-[#020714] to-transparent" />
            <div className="pointer-events-none absolute inset-y-0 right-0 w-14 bg-gradient-to-l from-[#020714] to-transparent" />
            <div className="ticker-track flex w-max items-center gap-8 px-4 text-xs font-semibold uppercase tracking-[0.14em] text-cyan-100/90">
              {[...LIVE_TICKER, ...LIVE_TICKER].map((item, index) => (
                <span key={`${item}-${index}`} className="flex items-center gap-2 whitespace-nowrap">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-cyan-200" />
                  {item}
                </span>
              ))}
            </div>
          </div>

          <div className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr] lg:items-end">
            <div className="space-y-6">
              <h1 className="max-w-3xl text-4xl font-bold leading-tight md:text-6xl">
                Autonomous cyber defense for vehicles, built like
                <span className="relative ml-2 inline-flex min-h-[1.2em] min-w-[16ch] align-baseline">
                  <FlipWords words={HERO_FLIP_WORDS} duration={2800} />
                </span>

              </h1>

              <p className="max-w-2xl text-base text-slate-300 md:text-lg">
                Experience a high-fidelity threat command center with explainable
                AI, live telemetry intelligence, and fast autonomous safeguards
                tuned for in-vehicle systems.
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <Link
                  href="/sign-up"
                  className="group relative overflow-hidden rounded-xl border border-cyan-200/40 bg-cyan-300 px-6 py-3 text-sm font-semibold text-slate-950 transition hover:-translate-y-0.5 hover:shadow-[0_12px_30px_-12px_rgba(34,211,238,0.8)]"
                >
                  <span className="relative z-10">Engage Platform</span>
                  <span className="absolute inset-0 z-0 bg-gradient-to-r from-cyan-100/70 to-white/0 opacity-0 transition group-hover:opacity-100" />
                </Link>
                <Link
                  href="/sign-in"
                  className="rounded-xl border border-white/30 px-6 py-3 text-sm font-semibold transition hover:border-white/60 hover:bg-white/10"
                >
                  Open Existing Session
                </Link>
              </div>
            </div>

            <div className="rounded-2xl border border-cyan-300/20 bg-slate-900/70 p-4 shadow-[0_20px_80px_-40px_rgba(6,182,212,0.9)] backdrop-blur-md">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-cyan-200">
                Live System Pulse
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <div className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2">
                  <p className="text-[10px] uppercase tracking-[0.14em] text-slate-400">Packet rate</p>
                  <p className="mt-1 text-sm font-semibold text-white">{packetRate.toLocaleString()} pkt/s</p>
                </div>
                <div className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2">
                  <p className="text-[10px] uppercase tracking-[0.14em] text-slate-400">Risk score</p>
                  <p className="mt-1 text-sm font-semibold text-white">{riskScore}/100</p>
                </div>
              </div>
              <p className="mt-2 text-sm text-slate-300">
                Active module:
                <span className="ml-2 font-semibold text-white">{activeModule}</span>
              </p>
              <div className="mt-4 space-y-3">
                {QUICK_STATS.map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-xl border border-white/10 bg-white/[0.03] p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs uppercase tracking-[0.12em] text-slate-400">
                        {stat.label}
                      </p>
                      <p className="text-xs font-semibold text-cyan-200">
                        {stat.trend}
                      </p>
                    </div>
                    <p className="mt-1 text-xl font-semibold text-white">{stat.value}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="text-2xl font-semibold text-white md:text-3xl">
              Platform modules
            </h2>
            <p className="text-sm text-slate-300">
              Everything below is designed around live detection, explainability,
              and rapid response.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURE_SECTIONS.map((feature) => (
              <CardContainer
                key={feature.title}
                containerClassName="w-full py-0"
                className="w-full"
              >
                <CardBody
                  className={cn(
                    "relative h-full w-full overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04] p-5 shadow-[0_10px_35px_-24px_rgba(34,211,238,0.7)] backdrop-blur-sm transition hover:border-cyan-300/50 hover:bg-white/[0.08]",
                    activeModule === feature.title &&
                    "border-cyan-300/55 shadow-[0_18px_45px_-26px_rgba(34,211,238,0.9)]",
                  )}
                >
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-300/70 to-transparent" />
                  <CardItem
                    translateZ={30}
                    className="mb-3 inline-flex rounded-full border border-cyan-300/30 bg-cyan-300/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.15em] text-cyan-100"
                  >
                    {feature.tag}
                  </CardItem>
                  <CardItem
                    as="h3"
                    translateZ={45}
                    className="text-base font-semibold text-white"
                  >
                    {feature.title}
                  </CardItem>
                  <CardItem
                    as="p"
                    translateZ={25}
                    className="mt-2 text-sm leading-6 text-slate-300"
                  >
                    {feature.description}
                  </CardItem>

                  <CardItem
                    as="div"
                    translateZ={35}
                    className="mt-5 flex items-center justify-between rounded-lg border border-white/10 bg-black/20 px-3 py-2"
                  >
                    <p className="text-[11px] uppercase tracking-[0.14em] text-slate-400">
                      {feature.signal}
                    </p>
                    <p className="text-xs font-semibold text-cyan-200">{feature.latency}</p>
                  </CardItem>

                  <CardItem
                    as="button"
                    type="button"
                    translateZ={20}
                    onMouseEnter={() => setActiveModule(feature.title)}
                    className="mt-4 rounded-lg border border-white/20 px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-white transition hover:border-cyan-200/70 hover:bg-cyan-300/10"
                  >
                    Inspect module
                  </CardItem>
                </CardBody>
              </CardContainer>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-cyan-300/20 bg-gradient-to-r from-cyan-400/10 via-transparent to-blue-400/10 p-6 md:p-8">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-cyan-100">
            Demo flow
          </p>
          <div className="mt-3 grid gap-3 text-sm text-slate-200 md:grid-cols-4">
            <p className="rounded-lg border border-white/10 bg-black/20 px-3 py-2">
              1. Authenticate with Clerk
            </p>
            <p className="rounded-lg border border-white/10 bg-black/20 px-3 py-2">
              2. Open live dashboard command center
            </p>
            <p className="rounded-lg border border-white/10 bg-black/20 px-3 py-2">
              3. Investigate with monitor + AI chat
            </p>
            <p className="rounded-lg border border-white/10 bg-black/20 px-3 py-2">
              4. Review logs, actions, and settings
            </p>
          </div>
        </section>

        <section className="relative overflow-hidden rounded-2xl border border-white/10 bg-slate-900/70 p-6 backdrop-blur-md md:p-8">
          <div className="pointer-events-none absolute -right-24 -top-24 h-48 w-48 rounded-full bg-cyan-400/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-20 left-10 h-44 w-44 rounded-full bg-blue-400/20 blur-3xl" />
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-cyan-200">
            Mission Ready
          </p>
          <h3 className="mt-2 max-w-2xl text-2xl font-semibold text-white md:text-3xl">
            Move from detection to response in one continuous, explainable workflow.
          </h3>
          <p className="mt-3 max-w-3xl text-sm text-slate-300 md:text-base">
            VIDAR orchestrates telemetry, risk intelligence, and autonomous actions
            so operators can focus on final judgement instead of manual triage.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/dashboard"
              className="rounded-lg bg-cyan-300 px-4 py-2 text-sm font-semibold text-slate-900 transition hover:bg-cyan-200"
            >
              Launch Dashboard
            </Link>
            <Link
              href="/monitor"
              className="rounded-lg border border-white/25 px-4 py-2 text-sm font-semibold text-white transition hover:border-cyan-300/70 hover:bg-cyan-300/10"
            >
              Open Incident Monitor
            </Link>
          </div>

          <div className="mt-6 rounded-xl border border-cyan-300/20 bg-black/30 p-4">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-semibold uppercase tracking-[0.15em] text-cyan-200">
                Live incident feed
              </p>
              <span className="inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.13em] text-slate-300">
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-300" />
                Stream active
              </span>
            </div>

            <div className="mt-3 grid gap-2 md:grid-cols-3">
              {INCIDENT_FEED.map((incident, index) => (
                <article
                  key={incident.title}
                  className={cn(
                    "rounded-lg border px-3 py-2 transition",
                    incidentIndex === index
                      ? "border-cyan-300/60 bg-cyan-300/10"
                      : "border-white/10 bg-white/[0.03]",
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-white">{incident.title}</p>
                    <p className="text-[10px] uppercase tracking-[0.12em] text-slate-400">
                      {incident.time}
                    </p>
                  </div>
                  <p className="mt-1 text-[11px] uppercase tracking-[0.13em] text-cyan-200">
                    {incident.severity}
                  </p>
                  <p className="mt-1 text-xs leading-5 text-slate-300">{incident.action}</p>
                </article>
              ))}
            </div>
          </div>
        </section>
      </div>

      <style jsx global>{`
        @keyframes spotlight {
          0% {
            opacity: 0;
            transform: translate(-72%, -62%) scale(0.5);
          }
          100% {
            opacity: 1;
            transform: translate(-50%, -40%) scale(1);
          }
        }

        @keyframes ticker {
          0% {
            transform: translateX(0);
          }
          100% {
            transform: translateX(-50%);
          }
        }

        .ticker-track {
          animation: ticker 22s linear infinite;
        }
      `}</style>
    </div>
  );
}