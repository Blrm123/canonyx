import asyncio
import json
import random
import time
from datetime import datetime
from pathlib import Path
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
import pandas as pd
import joblib
import httpx
from pydantic import BaseModel
from db import supabase

# Initialize FastAPI
app = FastAPI(title="Vehicle IDS Integrated Backend")

# Add CORS middleware to allow requests from the frontend (Next.js)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Constants & Paths
BASE_DIR = Path(__file__).parent
MODELS_DIR = BASE_DIR / "models"
DATA_FILE = MODELS_DIR / "normal_run_data.txt"
AGENT_API_URL = "http://127.0.0.1:8001/analyze_event"

# Load Models
models = {}
MODEL_NAMES = ['dos', 'fuzzy', 'rpm', 'gear']

for mname in MODEL_NAMES:
    path = MODELS_DIR / f"{mname}.joblib"
    if path.exists():
        try:
            models[mname] = joblib.load(path)
            print(f"✓ {mname} model loaded.")
        except Exception as e:
            print(f"Error loading {mname}: {e}")
    else:
        print(f"✗ Model file {path} not found.")

# Simulation State
simulation_state = {"attack_mode": None}

def parse_can_line(line):
    try:
        parts = line.split()
        if "ID:" not in parts: return None
        
        id_idx = parts.index("ID:")
        can_id = parts[id_idx + 1]
        
        dlc_idx = parts.index("DLC:")
        dlc = int(parts[dlc_idx + 1])
        
        data_parts = parts[dlc_idx + 2:]
        data_hex = "".join(data_parts).strip()
        
        decoded_bytes = bytes.fromhex(data_hex)
        raw_bytes = list(decoded_bytes)
        
        while len(raw_bytes) < 8:
            raw_bytes.append(0)
            
        return {
            "can_id": can_id,
            "data": " ".join([f"{b:02X}" for b in raw_bytes[:8]]),
            "dlc": dlc,
            "raw_bytes": raw_bytes[:8]
        }
    except Exception as e:
        return None

async def get_agent_decision(prediction, data, vehicle_params=None):
    try:
        async with httpx.AsyncClient() as client:
            agent_data = {}
            if isinstance(data, dict):
                for k, v in data.items():
                    try:
                        agent_data[k] = float(v)
                    except:
                        agent_data[k] = 0.0
            
            payload = {
                "prediction": f"{prediction} detected",
                "confidence": 0.98,
                "data": agent_data,
                "vehicle_params": vehicle_params or {"speed": 60, "rpm": 3000, "gear": 4} # Fallback
            }
            response = await client.post(AGENT_API_URL, json=payload, timeout=15.0)
            if response.status_code == 200:
                res_json = response.json()
                # Ensure we return both the decision and the protection result
                return res_json
            else:
                return None
    except Exception as e:
        print(f"Failed to reach Agentic Decision API: {e}")
        return None

def predict_status(features_df, current_mode):
    if not current_mode:
        return "NORMAL", None
    
    if current_mode in models:
        try:
            pred = models[current_mode].predict(features_df)[0]
            if pred == 1:
                return "ATTACK", current_mode.upper()
        except:
            pass
            
    return "ATTACK", current_mode.upper()

# Global data stream state
can_stream_data = {
    "latest": None
}

async def can_data_streamer():
    """
    Background task to read CAN data and push to Supabase.
    Runs independently of connected users.
    """
    print("Background CAN streamer started.")
    try:
        if not DATA_FILE.exists():
            print(f"Data file not found at {DATA_FILE}")
            return

        with open(DATA_FILE, "r") as f:
            all_lines = []
            for _ in range(20000):
                line = f.readline()
                if not line: break
                if "Timestamp:" in line:
                    all_lines.append(line.strip())
        
        if not all_lines:
            print("No CAN frames found in data file.")
            return

        print(f"Streaming {len(all_lines)} frames to Supabase...")
        idx = 0
        attack_frame_count = 0
        while True:
            current_mode = simulation_state["attack_mode"]
            
            if current_mode and current_mode != "none":
                attack_frame_count += 1
                if attack_frame_count > 5:
                    print("Auto-stopping attack feed.")
                    simulation_state["attack_mode"] = None
                    current_mode = None
                    attack_frame_count = 0
            else:
                attack_frame_count = 0
                
            line = all_lines[idx % len(all_lines)]
            parsed = parse_can_line(line)
            
            if parsed:
                input_data = {
                    "Data0": parsed["raw_bytes"][0], "Data1": parsed["raw_bytes"][1],
                    "Data2": parsed["raw_bytes"][2], "Data3": parsed["raw_bytes"][3],
                    "Data4": parsed["raw_bytes"][4], "Data5": parsed["raw_bytes"][5],
                    "Data6": parsed["raw_bytes"][6], "Data7": parsed["raw_bytes"][7],
                    "Time_Delta": 0.0001, "Time_Delta_per_ID": 0.0001,
                    "dos_intensity_1ms": 50.0 if current_mode == "dos" else 0.0
                }
                
                features_df = pd.DataFrame([input_data])
                status, attack_type = predict_status(features_df, current_mode)
                
                display_can_id = f"0x{parsed['can_id']}"
                display_data = parsed["data"]
                
                if current_mode == "dos" and status == "ATTACK":
                    display_can_id = "0x7FF"
                    display_data = "FF FF FF FF FF FF FF FF"
                
                # 4. Extract/Mock current vehicle params for the protection tool
                current_vparams = {"speed": 60, "rpm": 3000, "gear": 4}
                if current_mode == "rpm":
                    current_vparams["rpm"] = 8500 # Maliciously high
                elif current_mode == "dos":
                    current_vparams["speed"] = 95 # Dangerously fast for situation
                elif current_mode == "gear":
                    current_vparams["gear"] = 1 # Sudden downshift attempt

                agent_action = None
                if status == "ATTACK":
                    agent_action = await get_agent_decision(attack_type, input_data, current_vparams)
                    
                timestamp_str = datetime.now().strftime("%H:%M:%S.%f")[:-3]
                
                # Push to Supabase (PERSISTENT LOGGING)
                try:
                    # 1. Log to generic stream
                    supabase.table("can_logs").insert({
                        "timestamp": timestamp_str,
                        "can_id": display_can_id,
                        "data": display_data,
                        "dlc": parsed["dlc"],
                        "status": status
                    }).execute()
                    
                    # 2. Log attacks with Protection Details
                    if status == "ATTACK":
                        severity = "CRITICAL" if attack_type in ["DOS", "FUZZY"] else "HIGH"
                        decision_text = agent_action.get("agentic_decision") if agent_action else "Analysis pending..."
                        protection_res = agent_action.get("protection_details") if agent_action else None
                        
                        supabase.table("attacks").insert({
                            "timestamp": timestamp_str,
                            "attack_type": attack_type,
                            "can_id": display_can_id,
                            "data": display_data,
                            "severity": severity,
                            "agent_decision": decision_text,
                            "raw_parameters": current_vparams,
                            "optimized_parameters": protection_res
                        }).execute()
                except Exception as e:
                    print(f"Supabase Insert Error: {e}")

                # Update global state for WebSockets
                can_stream_data["latest"] = {
                    "timestamp": timestamp_str,
                    "canId": display_can_id,
                    "data": display_data,
                    "len": parsed["dlc"],
                    "status": status,
                    "attack_type": attack_type,
                    "agent_action": agent_action,
                    "rate": (4800 if current_mode == "dos" else 247) + random.randint(-5, 5)
                }
            
            idx += 1
            await asyncio.sleep(0.1 if current_mode == "dos" else 1.0)
    except Exception as e:
        print(f"Background Streamer Loop Failed: {e}")

@app.on_event("startup")
async def startup_event():
    asyncio.create_task(can_data_streamer())

@app.websocket("/ws/can")
async def websocket_can_endpoint(websocket: WebSocket):
    await websocket.accept()
    print("Dashboard Frontend connected.")
    try:
        last_sent_ts = None
        while True:
            current = can_stream_data["latest"]
            if current and current["timestamp"] != last_sent_ts:
                await websocket.send_json(current)
                last_sent_ts = current["timestamp"]
            await asyncio.sleep(0.1)
    except WebSocketDisconnect:
        print("Dashboard Frontend disconnected.")

@app.post("/simulate")
async def simulate(mode: str):
    simulation_state["attack_mode"] = mode if mode != "none" else None
    return {"status": "success", "mode": simulation_state["attack_mode"]}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=8003)
