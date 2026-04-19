import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";

type AttackType = "dos" | "spoof" | "replay" | null;
type Severity = "low" | "medium" | "high";

type ChatContext = {
  attackType: AttackType;
  affectedNodes: string[];
  severity: Severity;
  recentLogs: string[];
};

type HistoryMessage = {
  role: "user" | "assistant";
  content: string;
};

type ChatBody = {
  message?: string;
  context?: ChatContext;
  history?: HistoryMessage[];
};

export const runtime = "nodejs";

function buildLocalReply(question: string, context: ChatContext) {
  const attackLabel = context.attackType ? context.attackType.toUpperCase() : "NONE";
  const affected = context.affectedNodes.length ? context.affectedNodes.join(", ") : "None";

  const coreReasoning = [
    `Attack Type: ${attackLabel}`,
    `Severity: ${context.severity.toUpperCase()}`,
    `Affected Nodes: ${affected}`,
    "Reasoning: We evaluate message frequency spikes, known attack signatures, and anomaly score behavior from recent CAN frames.",
  ];

  const q = question.toLowerCase();

  if (q.includes("replay")) {
    coreReasoning.push(
      "Replay attacks resend previously valid packets to bypass trust checks. This can re-trigger commands or authentication events out of context.",
    );
  }

  if (q.includes("spoof")) {
    coreReasoning.push(
      "Spoofing attacks forge CAN identities, making malicious packets appear as legitimate ECU traffic.",
    );
  }

  if (q.includes("dos") || q.includes("flood")) {
    coreReasoning.push(
      "DoS attacks flood the bus with excessive frames, delaying safety-critical messages and overwhelming ECU processing.",
    );
  }

  if (q.includes("high") || q.includes("critical") || q.includes("severity")) {
    coreReasoning.push(
      "Severity rises when multiple critical nodes are impacted, traffic surges beyond baseline, and control-system risk is immediate.",
    );
  }

  coreReasoning.push(
    "Recommended Action: Reduce speed, avoid aggressive maneuvers, and follow system guidance while diagnostics complete.",
    "System Decision Summary: Safety mode and node isolation are triggered to preserve control and limit lateral impact.",
  );

  return coreReasoning.join("\n");
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as ChatBody;
    const message = (body.message || "").trim();

    if (!message) {
      return NextResponse.json({ error: "Message is required." }, { status: 400 });
    }

    const context: ChatContext = {
      attackType: body.context?.attackType ?? null,
      affectedNodes: body.context?.affectedNodes ?? [],
      severity: body.context?.severity ?? "low",
      recentLogs: body.context?.recentLogs ?? [],
    };

    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      return NextResponse.json({
        reply: buildLocalReply(message, context),
        source: "local-fallback",
      });
    }

    const anthropic = new Anthropic({ apiKey });

    const history = (body.history ?? []).slice(-10).map((msg) => ({
      role: msg.role === "assistant" ? "assistant" : "user",
      content: msg.content,
    }));

    const systemPrompt = [
      "You are VehicleIDS AI Security Assistant.",
      "Goal: explain intrusion detection decisions in clear, practical language.",
      "Always include concise sections when relevant:",
      "- Attack Type",
      "- Severity",
      "- Affected Nodes",
      "- Why Detected",
      "- Recommended Action",
      "Keep answers grounded in provided context and avoid hallucinating unknown vehicle state.",
      "Context:",
      `Current Attack Type: ${context.attackType ?? "none"}`,
      `Affected Nodes: ${context.affectedNodes.length ? context.affectedNodes.join(", ") : "none"}`,
      `Severity: ${context.severity}`,
      `Recent Logs: ${context.recentLogs.length ? context.recentLogs.join(" | ") : "none"}`,
    ].join("\n");

    const response = await anthropic.messages.create({
      model: "claude-3-5-sonnet-latest",
      max_tokens: 700,
      system: systemPrompt,
      messages: [...history, { role: "user", content: message }],
      temperature: 0.2,
    });

    const reply = response.content
      .filter((block) => block.type === "text")
      .map((block) => block.text)
      .join("\n")
      .trim();

    return NextResponse.json({
      reply: reply || "I could not generate a response. Please try rephrasing your question.",
      source: "anthropic",
    });
  } catch (error) {
    console.error("/api/chat error", error);
    return NextResponse.json(
      {
        error: "Unable to contact AI assistant right now.",
        fallback:
          "Attack Type: UNKNOWN\nSeverity: UNKNOWN\nWhy Detected: The assistant service is temporarily unavailable.\nRecommended Action: Keep monitoring logs, preserve evidence, and retry in a few seconds.",
      },
      { status: 500 },
    );
  }
}
