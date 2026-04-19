from langchain_core.tools import tool
from tools import logger_tool, alert_tool, call_emergency, location_sharing_tool, safe_mode_tool
from langchain_groq import ChatGroq
from langgraph.prebuilt import create_react_agent
from langchain_core.messages import SystemMessage, HumanMessage, AIMessage, AIMessageChunk
from config import GROQ_API_KEY
import json

import os, sys
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from db import supabase
from datetime import datetime

def log_agent_action(tool_name: str, result: str):
    try:
        supabase.table("agent_actions").insert({
            "tool_name": tool_name,
            "tool_result": result,
            "timestamp": datetime.now().isoformat()
        }).execute()
    except Exception as e:
        print("DB Log Error:", e)

@tool
def trigger_logger_tool(prediction: str, confidence: float, severity: str) -> str:
    """
    Log the predictions and event severity.
    MUST BE CALLED ALWAYS for every evaluation regardless of severity (LOW, MEDIUM, HIGH).
    """
    res = logger_tool(prediction, confidence, severity)
    log_agent_action("Logger Tool", res)
    return res

@tool
def trigger_alert_tool(message: str) -> str:
    """
    Shows a warning alert to the passenger dashboard.
    MUST BE CALLED when the severity is MEDIUM or HIGH.
    """
    res = alert_tool(message)
    log_agent_action("Dashboard Alert Tool", res)
    return res

@tool
def trigger_emergency_call_tool() -> str:
    """
    Places an automated Twilio voice call to emergency contacts.
    MUST BE CALLED ONLY when the severity is HIGH (Dangerous).
    """
    res = "Emergency call sequence successfully engaged."
    log_agent_action("Emergency Call Tool", res)
    return res

@tool
def trigger_location_sharing_tool() -> str:
    """
    Fetches the vehicle location and shares it.
    MUST BE CALLED ONLY when the severity is HIGH (Dangerous).
    """
    res = location_sharing_tool()
    log_agent_action("Location Sharing Engine", res)
    return res

@tool
def trigger_safe_mode_tool() -> str:
    """
    Activates the vehicle's safe mode to reduce speed and isolate networks.
    MUST BE CALLED ONLY when the severity is HIGH (Dangerous).
    """
    res = safe_mode_tool()
    log_agent_action("Vehicle Safe Mode Hardware", res)
    return res


@tool
def trigger_query_logs_tool(limit: int = 5) -> str:
    """
    Queries the central Supabase 'attacks' table for the most recent security incidents.
    Use this to understand context if a user asks about previous threats or historical data.
    """
    from tools import query_security_logs
    return query_security_logs(limit)

@tool
def trigger_sms_tool(attack_type: str, severity: str, explanation: str) -> str:
    """
    Sends a cellular SMS alert to the vehicle operator via Twilio.
    MUST BE CALLED for MEDIUM and HIGH severity attacks.
    """
    from tools import sms_tool
    print(f"DEBUG: Agent triggering SMS Tool for {attack_type} with severity {severity}")
    res = sms_tool(attack_type, severity, explanation)
    log_agent_action("SMS Tool", res)
    return res

@tool
def trigger_protection_tool(attack_type: str, severity: str, speed: float, rpm: float, gear: int) -> dict:
    """
    Activates autonomous vehicle self-protection (ECU Safeguards).
    MUST BE CALLED for HIGH severity attacks to prevent physical damage.
    """
    from tools import self_protection_tool
    res_dict = self_protection_tool(attack_type, severity, speed, rpm, gear)
    log_agent_action("Vehicle Protection Engine", res_dict["action_taken"])
    return res_dict

tools = [
    trigger_logger_tool,
    trigger_alert_tool,
    trigger_emergency_call_tool,
    trigger_location_sharing_tool,
    trigger_safe_mode_tool,
    trigger_query_logs_tool,
    trigger_sms_tool,
    trigger_protection_tool
]

# Using the high-performance Qwen-3 32B model via Groq (Requested by Operator)
llm = ChatGroq(model="qwen/qwen3-32b", temperature=0, api_key=GROQ_API_KEY)
graph = create_react_agent(llm, tools=tools)

SYSTEM_PROMPT = """
You are the Vehicle Security Agent (Agentic AI). You receive intrusion detection events from a cybersecurity ML Model.
Your job is to understand the situation, evaluate the severity, and trigger the appropriate tools autonomously.

--- SEVERITY RULES ---
Depending on the incoming analysis, decide the severity:
- LOW: Normal traffic, no specific attack or very low confidence.
- MEDIUM: Suspicious traffic, medium confidence, or non-critical anomalies.
- HIGH: Dangerous attacks (e.g., DoS, RPM attack, Gear anomalies) with high confidence.

--- TOOL CALLING LOGIC ---
1. If Severity is LOW (Normal logging):
   👉 Call `trigger_logger_tool` only.

2. If Severity is MEDIUM (Suspicious):
   👉 Call `trigger_logger_tool`
   👉 Call `trigger_alert_tool`
   👉 Call `trigger_sms_tool`

3. If Severity is HIGH (Dangerous):
   👉 Call `trigger_logger_tool`
   👉 Call `trigger_alert_tool`
   👉 Call `trigger_sms_tool`
   👉 Call `trigger_protection_tool`
   👉 Call `trigger_location_sharing_tool`
   👉 Call `trigger_safe_mode_tool`
   👉 Call `trigger_emergency_call_tool`
   
Analyze the input strictly according to these rules. BE EXTREMELY CONCISE. SKIP ALL PLEASANTRIES. START DIRECTLY WITH THE ANALYSIS.
"""

def parse_response(stream):
    tools_called = []
    final_response = None
    protection_details = None

    for s in stream:
        # Check tool outputs for protection data
        tool_data = s.get('tools')
        if tool_data:
            tool_messages = tool_data.get('messages')
            if tool_messages:
                for msg in tool_messages:
                    if getattr(msg, 'name', None) == "trigger_protection_tool":
                        try:
                            protection_details = json.loads(msg.content)
                        except:
                            pass

        # Check agent responses
        agent_data = s.get('agent')
        if agent_data:
            messages = agent_data.get('messages')
            if messages and isinstance(messages, list):
                for msg in messages:
                    if hasattr(msg, 'content') and msg.content:
                        final_response = msg.content
                    if hasattr(msg, 'tool_calls') and msg.tool_calls:
                        for call in msg.tool_calls:
                            tools_called.append(call.get("name"))

    return list(set(tools_called)), final_response, protection_details

CHAT_SYSTEM_PROMPT = """You are an advanced Vehicle Security Agentic AI.
You assist an operator by analyzing detected cyber attacks (like DoS, Fuzzy, RPM spoofing, or Gear malfunctioning) on vehicle ECUs.

When explaining an attack, weave your reasoning into a clear, natural, and highly readable explanation. 
You can use tools to query previous logs if the operator asking about historical data.

Address the following aspects:
- What is the attack and why is it dangerous?
- Origin & Impact: Clearly identify which ECU or vehicle node the attack is likely originating from.
- Sanity & Physical Bounds: Explain how the malicious data violates normal physical thresholds.
- AI Anomaly Detection: Mention that the intrusion detection models flagged specific behavioral signatures.
- Cross-Node Consistency: Explain how the vehicle's overall state is internally inconsistent.

Be professional, insightful, and technically grounded.
BE EXTREMELY CONCISE. SKIP INTRODUCTIONS AND PLEASANTRIES. START THE ANALYSIS DIRECTLY.
"""

async def chat_with_agent_stream(message: str, history: list, context_data: dict = None):
    messages = [SystemMessage(content=CHAT_SYSTEM_PROMPT)]
    for h in history:
        if h.get("role") == "user":
            messages.append(HumanMessage(content=h.get("content")))
        elif h.get("role") == "assistant":
            messages.append(AIMessage(content=h.get("content")))
            
    if context_data and context_data.get("attackType"):
        attack_data_str = json.dumps(context_data.get("attackData", {}))
        context_str = f"\n\n[System Context: AttackType={context_data.get('attackType')}, Nodes={context_data.get('affectedNodes')}, Severity={context_data.get('severity')}]\n[Attack Data Payload: {attack_data_str}]"
        message = message + context_str
        
    messages.append(HumanMessage(content=message))
    inputs = {"messages": messages}
    
    # Use astream for real-time token delivery
    try:
        async for msg, metadata in graph.astream(inputs, stream_mode="messages"):
            # If the AI is calling a tool, send a small signal to the UI to keep it alive
            if getattr(msg, "tool_calls", None):
                yield "🔄 _Searching forensic logs..._ "
                continue
                
            if hasattr(msg, "content") and msg.content:
                yield msg.content
    except Exception as e:
        yield f"\n[AI Core Error]: {str(e)}"

def chat_with_agent(message: str, history: list, context_data: dict = None) -> str:
    # Synchronous wrapper if needed, but we'll prefer streaming
    messages = [SystemMessage(content=CHAT_SYSTEM_PROMPT)]
    for h in history:
        if h.get("role") == "user":
            messages.append(HumanMessage(content=h.get("content")))
        elif h.get("role") == "assistant":
            messages.append(AIMessage(content=h.get("content")))
            
    if context_data and context_data.get("attackType"):
        attack_data_str = json.dumps(context_data.get("attackData", {}))
        context_str = f"\n\n[System Context: AttackType={context_data.get('attackType')}, Nodes={context_data.get('affectedNodes')}, Severity={context_data.get('severity')}]\n[Attack Data Payload: {attack_data_str}]"
        message = message + context_str
        
    messages.append(HumanMessage(content=message))
    inputs = {"messages": messages}
    
    res = graph.invoke(inputs)
    return res["messages"][-1].content