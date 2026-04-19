"use client";

import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ShieldAlert, TriangleAlert, Info, X, Zap } from "lucide-react";
import { supabase } from "@/lib/supabase";

type AlertSeverity = "low" | "medium" | "high";

interface DriverAlert {
    id: string;
    attackType: string;
    severity: AlertSeverity;
    explanation: string;
    suggestedAction?: string;
}

const ACTION_MAP: Record<string, string> = {
    DOS: "Isolating network nodes and constraining packet frequency.",
    FUZZY: "Resetting CAN bus controllers and verifying message signatures.",
    RPM: "Engine speed governor activated. Pull over if steering becomes stiff.",
    GEAR: "Transmission lock engaged. Manual override disabled for safety.",
};

const SEVERITY_DATA: Record<AlertSeverity, { color: string; bg: string; icon: any }> = {
    low: { color: "text-[#00c8ff]", bg: "bg-[#00c8ff]/10", icon: Info },
    medium: { color: "text-[#f59e0b]", bg: "bg-[#f59e0b]/10", icon: TriangleAlert },
    high: { color: "text-[#ef4444]", bg: "bg-[#ef4444]/10", icon: ShieldAlert },
};

export const DriverAlertSystem = () => {
    const [alerts, setAlerts] = useState<DriverAlert[]>([]);

    // Function to speak the alert (Optional Enhancement)
    const speakAlert = (alert: DriverAlert) => {
        if (typeof window !== "undefined" && window.speechSynthesis) {
            window.speechSynthesis.cancel(); // Stop any current speaking
            const text = `${alert.severity === 'high' ? 'Critical Alert' : 'Warning'}. ${alert.attackType} attack detected. ${alert.explanation}`;
            const utterance = new SpeechSynthesisUtterance(text);
            utterance.rate = 0.9;
            utterance.pitch = 1.1;
            window.speechSynthesis.speak(utterance);
        }
    };

    useEffect(() => {
        // 1. Subscribe to real-time additions to the 'attacks' table
        const channel = supabase
            .channel("driver_alerts")
            .on(
                "postgres_changes",
                { event: "INSERT", schema: "public", table: "attacks" },
                (payload) => {
                    const newAttack = payload.new;

                    const rawSeverity = (newAttack.severity?.toLowerCase() || "low");
                    const normalizedSeverity: AlertSeverity = (rawSeverity === "critical" || rawSeverity === "high") ? "high" :
                        (rawSeverity === "medium" || rawSeverity === "warn") ? "medium" : "low";

                    const alert: DriverAlert = {
                        id: newAttack.id || Math.random().toString(),
                        attackType: newAttack.attack_type,
                        severity: normalizedSeverity,
                        explanation: newAttack.agent_decision || "Anomalous traffic detected.",
                        suggestedAction: ACTION_MAP[newAttack.attack_type.toUpperCase()] || "Monitor system logs."
                    };

                    // 2. Add to list
                    setAlerts((prev) => [alert, ...prev].slice(0, 3)); // Keep last 3

                    // 3. Audio alert for Med/High
                    if (alert.severity !== "low") {
                        speakAlert(alert);
                    }
                }
            )
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
        };
    }, []);

    const removeAlert = (id: string) => {
        setAlerts((prev) => prev.filter((a) => a.id !== id));
    };

    return (
        <div className="fixed top-20 right-4 z-[9999] flex flex-col gap-4 w-full max-w-sm pointer-events-none">
            <AnimatePresence>
                {alerts.map((alert) => {
                    const sevData = SEVERITY_DATA[alert.severity] || SEVERITY_DATA.low;
                    const { color, bg, icon: Icon } = sevData;
                    const isHigh = alert.severity === "high";

                    return (
                        <motion.div
                            key={alert.id}
                            initial={{ x: 300, opacity: 0, scale: 0.9 }}
                            animate={{ x: 0, opacity: 1, scale: 1 }}
                            exit={{ x: 300, opacity: 0, scale: 0.9 }}
                            className={`pointer-events-auto relative overflow-hidden rounded-xl border ${isHigh ? "border-red-500/50 shadow-[0_0_20px_rgba(239,68,68,0.3)]" : "border-[#1e3a5f]"} ${bg} backdrop-blur-md p-4`}
                        >
                            {isHigh && (
                                <motion.div
                                    animate={{ opacity: [0.1, 0.3, 0.1] }}
                                    transition={{ duration: 1.5, repeat: Infinity }}
                                    className="absolute inset-0 bg-red-500/20"
                                />
                            )}

                            <div className="relative z-10">
                                <div className="flex items-center justify-between mb-2">
                                    <div className="flex items-center gap-2">
                                        <div className={`p-1.5 rounded-lg ${bg} ${color}`}>
                                            <Icon className="h-5 w-5" />
                                        </div>
                                        <span className={`text-xs font-bold uppercase tracking-wider ${color}`}>
                                            {alert.severity} SECURITY ALERT
                                        </span>
                                    </div>
                                    <button
                                        onClick={() => removeAlert(alert.id)}
                                        className="text-[#4a6080] hover:text-white transition-colors"
                                    >
                                        <X className="h-4 w-4" />
                                    </button>
                                </div>

                                <h4 className="text-white font-bold mb-1">
                                    {alert.attackType.toUpperCase()} ATTACK DETECTED
                                </h4>
                                <p className="text-[#94a3b8] text-sm leading-relaxed mb-3">
                                    {alert.explanation}
                                </p>

                                {alert.suggestedAction && (
                                    <div className="flex items-start gap-2 bg-black/30 rounded-lg p-2.5 border border-white/5">
                                        <Zap className="h-3.5 w-3.5 text-cyan-400 mt-0.5" />
                                        <div>
                                            <p className="text-[10px] text-cyan-400 font-bold uppercase tracking-tighter">SUGGESTED ACTION</p>
                                            <p className="text-xs text-white/90">{alert.suggestedAction}</p>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </motion.div>
                    );
                })}
            </AnimatePresence>
        </div>
    );
};
