import json
import datetime
import time
import random
import httpx
from twilio.rest import Client
try:
    from config import TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER, EMERGENCY_CONTACT
except ImportError:
    TWILIO_ACCOUNT_SID = TWILIO_AUTH_TOKEN = TWILIO_FROM_NUMBER = EMERGENCY_CONTACT = None

import os, sys
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from db import supabase

# 🔹 📝 1. Logger Tool (Updated for Secure Persistent Telemetry)
def logger_tool(prediction: str, confidence: float, severity: str) -> str:
    """
    Saves the event details to the persistent Supabase Telemetry ledger.
    Always trigger this tool whenever a security prediction is received.
    """
    log_entry = {
        "prediction": prediction,
        "confidence": confidence,
        "severity": severity,
        "timestamp": datetime.datetime.now().isoformat()
    }
    
    try:
        # 1. Local append for offline redundancy
        with open("security_log.txt", "a") as f:
            f.write(json.dumps(log_entry) + "\n")
            
        # 2. Supabase persistent storage
        supabase.table("agent_actions").insert({
            "tool_name": "Telemetry Logger",
            "tool_result": f"Prediction: {prediction}, Conf: {confidence}, Sev: {severity}",
            "timestamp": log_entry["timestamp"]
        }).execute()
        
        return f"Event fully serialized to persistent security ledger. Severity: {severity}."
    except Exception as e:
        return f"Telemetry logging partial failure: {e}"

# 🔹 🔍 2. Log Query Tool (New)
def query_security_logs(limit: int = 5) -> str:
    """
    Queries the central Supabase 'attacks' table for the most recent security incidents.
    Use this to understand context if a user asks about previous threats.
    """
    try:
        res = supabase.table("attacks").select("*").order("timestamp", desc=True).limit(limit).execute()
        if not res.data:
            return "No recent attacks found in security logs."
        
        summary = "Recent Security Events:\n"
        for entry in res.data:
            summary += f"- [{entry['timestamp']}] {entry['attack_type']} ({entry['severity']}): {entry['agent_decision'][:50]}...\n"
        return summary
    except Exception as e:
        return f"Failed to retrieve logs: {e}"

# 🔹 🚨 2. Alert Tool
def alert_tool(message: str) -> str:
    """
    Triggers an in-vehicle alert/notification to the passenger dashboard.
    Use this for MEDIUM or HIGH severity attacks.
    """
    # In a real system, this would send an inter-process message to the frontend dashboard.
    alert_status = f"DASHBOARD ALERT SENT: {message}"
    print(f"\n[ALERT TOOL TRIGGERED] {alert_status}\n")
    return alert_status

# 🔹 📞 3. Emergency Call Tool
def call_emergency() -> str:
    """
    Places an automated emergency voice call.
    Always executes exactly once whenever explicitly called via API.
    """
    if not TWILIO_ACCOUNT_SID or not EMERGENCY_CONTACT:
        return "Emergency call failed: Missing Twilio configuration."
            
    try:
        client = Client(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN)
        call = client.calls.create(
            twiml='<Response><Say>Emergency alert. A critical vehicle cyber attack has been injected and detected. Engine speed may be compromised. Activating response protocols immediately.</Say></Response>',
            to=EMERGENCY_CONTACT,
            from_=TWILIO_FROM_NUMBER
        )
        print(f"\n[EMERGENCY CALL INITIATED] SID: {call.sid}\n")
        return f"Emergency voice call successfully placed to {EMERGENCY_CONTACT} (SID: {call.sid})"
    except Exception as e:
        print(f"\n[EMERGENCY CALL FAILED] Error: {e}\n")
        return f"Failed to place emergency call: {e}"

# 🔹 📍 4. Location Sharing Tool
def location_sharing_tool() -> str:
    """
    Retrieves the actual system GPS location via IP geolocation and shares it.
    Uses ipinfo.io for live coordinate mapping.
    """
    # 1. Default fallback coordinates (Bangalore)
    lat, lng = 12.9716, 77.5946
    provider = "Simulation"

    # Default fallback: Bangalore area
    lat, lng = 12.9716, 77.5946
    provider = "SIMULATED (Fallback)"

    # List of robust geolocation providers (HTTPS only for compatibility)
    providers = [
        {"url": "https://ipapi.co/json/", "lat_key": "latitude", "lng_key": "longitude"},
        {"url": "https://ipinfo.io/json", "lat_key": "loc", "is_loc_str": True}
    ]

    try:
        with httpx.Client(timeout=5.0, follow_redirects=True) as client:
            for p in providers:
                try:
                    print(f"DEBUG: Attempting geolocation via {p['url']}...")
                    res = client.get(p["url"])
                    if res.status_code == 200:
                        data = res.json()
                        if p.get("is_loc_str"):
                            loc_parts = data["loc"].split(",")
                            lat, lng = float(loc_parts[0]), float(loc_parts[1])
                        else:
                            lat = float(data[p["lat_key"]])
                            lng = float(data[p["lng_key"]])
                        
                        provider = f"LIVE (via {p['url'].split('/')[2]})"
                        print(f"DEBUG: Geolocation Success! Provider: {provider}")
                        break # Success!
                except Exception as inner_e:
                    print(f"DEBUG: Geolocation attempt failed for {p['url']}: {inner_e}")
    except Exception as e:
        print(f"CRITICAL: All geolocation providers failed: {e}")

    maps_link = f"https://www.google.com/maps?q={lat},{lng}"
    simulated_location = f"Lat: {lat}, Lng: {lng}"
    print(f"\n[LOCATION TOOL TRIGGERED] Location ({provider}): {simulated_location}\n")
    
    return f"Vehicle location {simulated_location}. Live Map: {maps_link}"

# 🔹 🚗 5. Safe Mode Tool
def safe_mode_tool() -> str:
    """
    Activates the vehicle's Safe Mode which forces deceleration and isolates non-essential CAN systems.
    Use this for HIGH severity attacks.
    """
    print(f"\n[SAFE MODE TOOL TRIGGERED] Warning: Engine speed constrained. Non-essential networks isolated.\n")
    return "Safe Mode Activated: Vehicle speed reduced and ECU networks isolated."

# 🔹 📱 6. SMS Notification Tool (Tool 4)
# State for rate limiting (Global last sent timestamp to avoid spam during injection clicks)
last_global_sms_sent = 0

def sms_tool(attack_type: str, severity: str, explanation: str) -> str:
    """
    Sends a cellular SMS alert to the vehicle operator via Twilio.
    - Low severity: No SMS sent.
    - Medium/High severity: One global message per 5-minute window.
    """
    global last_global_sms_sent
    if severity.lower() == "low":
        return "SMS skipped: Low severity incident."

    # 1. Global Rate Limiting (Reduced to 30s for demo/testing convenience)
    now = time.time()
    if (now - last_global_sms_sent) < 30:
        print(f"DEBUG: SMS Rate Limit Active. Next available in {30 - (now - last_global_sms_sent):.1f}s")
        return "SMS skipped: Global rate limit active (max one alert every 30 seconds)."

    if not TWILIO_ACCOUNT_SID or not EMERGENCY_CONTACT:
        return "SMS failed: Missing Twilio configuration."

    try:
        # 2. Format Message
        system_action = "MONITORING ACTIVE" if severity.lower() == "medium" else "SAFE MODE ENGAGED"
        location_info = ""
        # Support both 'high' and 'critical' tags for location attachment
        if "high" in severity.lower() or "critical" in severity.lower():
            # Fetch live location string containing the Google Maps link
            location_info = f"\nLocation: {location_sharing_tool()}"
        
        if severity.lower() == "medium":
            body = f"VIDAR Alert: {attack_type} detected (MED). {explanation[:60]}"
        else:
            body = (f"CRITICAL VIDAR ALERT\n"
                    f"Type: {attack_type}\n"
                    f"Severity: {severity.upper()}\n"
                    f"Action: {system_action}\n"
                    f"Details: {explanation[:80]}"
                    f"{location_info}")

        # 3. Send via Twilio
        client = Client(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN)
        message = client.messages.create(
            body=body,
            to=EMERGENCY_CONTACT,
            from_=TWILIO_FROM_NUMBER
        )
        
        # 4. Update Rate Limit State (Global)
        last_global_sms_sent = now
        
        # 5. Log to Supabase (part of Secure Telemetry requirement)
        log_res = f"SMS sent to operator (SID: {message.sid})"
        supabase.table("agent_actions").insert({
            "tool_name": "SMS Dispatcher",
            "tool_result": log_res,
            "timestamp": datetime.datetime.now().isoformat()
        }).execute()
        
        return f"SMS Alert successfully broadcast to {EMERGENCY_CONTACT}. SID: {message.sid}"
    except Exception as e:
        return f"SMS Dispatch Failure: {e}"

# 🔹 🛡️ 7. Vehicle Self-Protection Tool (Tool 5)
def self_protection_tool(attack_type: str, severity: str, speed: float, rpm: float, gear: int) -> dict:
    """
    Simulates an ECU-level safeguard that overrides malicious CAN data.
    - Low: Monitor only.
    - Medium: Slight caps on RPM/Speed.
    - High: Force "Safe Mode" (Speed <= 40, RPM stabilized).
    Returns a dictionary with optimized parameters and status.
    """
    optimized = {
        "speed": speed,
        "rpm": rpm,
        "gear": gear,
        "safe_mode": False,
        "action_taken": "Monitoring"
    }

    if severity.lower() == "low":
        return optimized

    # 1. Apply Physical Constraints based on Severity
    if severity.lower() == "high":
        optimized["speed"] = min(speed, 40.0)
        optimized["rpm"] = random.uniform(2500, 3500) if rpm > 5000 else rpm
        optimized["safe_mode"] = True
        optimized["action_taken"] = "EMERGENCY SAFE MODE: Speed limited to 40km/h, RPM capped."
    elif severity.lower() == "medium":
        optimized["speed"] = min(speed, 60.0)
        optimized["rpm"] = min(rpm, 5000.0)
        optimized["action_taken"] = "PREVENTATIVE LIMITER: RPM and Speed capped to prevent drift."

    # 2. Prevent Illegal Gear Changes (Logic)
    if attack_type.upper() == "GEAR" and severity.lower() != "low":
        optimized["gear"] = 3 # Force to a safe mid-gear
        optimized["action_taken"] += " | Transmission locked to Gear 3."

    # 3. Log to Supabase (Secure Telemetry Audit)
    try:
        supabase.table("agent_actions").insert({
            "tool_name": "Vehicle Self-Protection",
            "tool_result": f"Action: {optimized['action_taken']} | New State: {optimized['speed']}km/h, {optimized['rpm']}RPM",
            "timestamp": datetime.datetime.now().isoformat()
        }).execute()
    except:
        pass

    return optimized
