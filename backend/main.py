from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
import pandas as pd
import joblib
import uvicorn
import httpx
from pathlib import Path

# Initialize FastAPI app
app = FastAPI(title="Multi-Model Detection API", version="1.0.0")

# Agentic AI URL
AGENT_API_URL = "http://localhost:8001/analyze_event"

# Get the models directory path
BASE_DIR = Path(__file__).parent
MODELS_DIR = BASE_DIR / "models"

# Load all trained models
models = {}
try:
    models['dos'] = joblib.load(MODELS_DIR / 'dos.joblib')
    models['fuzzy'] = joblib.load(MODELS_DIR / 'fuzzy.joblib')
    models['rpm'] = joblib.load(MODELS_DIR / 'rpm.joblib')
    models['gear'] = joblib.load(MODELS_DIR / 'gear.joblib')
    print("✓ All models loaded successfully!")
except Exception as e:
    raise RuntimeError(f"Failed to load models: {e}")

# Define the features expected by all models
MODEL_FEATURES = [
    "Data0", "Data1", "Data2", "Data3", "Data4", "Data5", "Data6", "Data7",
    "Time_Delta", "Time_Delta_per_ID", "dos_intensity_1ms"
]

# Define the input data structure for prediction
class PredictionInput(BaseModel):
    Data0: int
    Data1: int
    Data2: int
    Data3: int
    Data4: int
    Data5: int
    Data6: int
    Data7: int
    Time_Delta: float
    Time_Delta_per_ID: float
    dos_intensity_1ms: float

# Root endpoint
@app.get("/")
async def read_root():
    return {
        "message": "Multi-Model Detection API",
        "available_models": list(models.keys()),
        "endpoints": {
            "/predict/dos": "DoS Attack Detection",
            "/predict/fuzzy": "Fuzzy Detection",
            "/predict/rpm": "RPM Detection",
            "/predict/gear": "Gear Detection",
            "/predict/all": "All models prediction"
        }
    }

# Individual prediction endpoints
@app.post("/predict/dos")
async def predict_dos(data: PredictionInput):
    return await _predict(data, 'dos', "DoS Attack Detection")

@app.post("/predict/fuzzy")
async def predict_fuzzy(data: PredictionInput):
    return await _predict(data, 'fuzzy', "Fuzzy Detection")

@app.post("/predict/rpm")
async def predict_rpm(data: PredictionInput):
    return await _predict(data, 'rpm', "RPM Detection")

@app.post("/predict/gear")
async def predict_gear(data: PredictionInput):
    return await _predict(data, 'gear', "Gear Detection")

# Unified prediction endpoint for all models
@app.post("/predict/all")
async def predict_all(data: PredictionInput):
    input_df = pd.DataFrame([data.dict()])
    input_df = input_df[MODEL_FEATURES]
    
    results = {}
    attack_detected = False
    detected_attack_type = None

    try:
        for model_name, model in models.items():
            prediction = model.predict(input_df)[0]
            label = 'T' if prediction == 1 else 'R'
            results[model_name] = {
                "prediction": label,
                "raw_prediction": int(prediction)
            }
            if label == 'T' and not attack_detected:
                attack_detected = True
                detected_attack_type = model_name

        agent_response = None
        if attack_detected:
            try:
                async with httpx.AsyncClient() as client:
                    payload = {
                        "prediction": detected_attack_type,
                        "confidence": 0.95,
                        "data": data.dict()
                    }
                    response = await client.post(AGENT_API_URL, json=payload, timeout=5.0)
                    agent_response = response.json()
            except Exception as e:
                print(f"Failed to reach Agentic Decision API: {e}")

        return {
            "input_data": data.dict(),
            "predictions": results,
            "agentic_action": agent_response
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Prediction failed: {e}")

# Helper function for individual predictions
async def _predict(data: PredictionInput, model_name: str, description: str):
    input_df = pd.DataFrame([data.dict()])
    input_df = input_df[MODEL_FEATURES]
    
    try:
        model = models.get(model_name)
        if not model:
            raise HTTPException(status_code=404, detail=f"Model '{model_name}' not found")
        
        prediction = model.predict(input_df)[0]
        label = 'T' if prediction == 1 else 'R'
        
        agent_response = None
        # Trigger Agentic AI if attack detected
        if label == 'T':
            try:
                async with httpx.AsyncClient() as client:
                    payload = {
                        "prediction": model_name,
                        "confidence": 0.95, 
                        "data": data.dict()
                    }
                    response = await client.post(AGENT_API_URL, json=payload, timeout=5.0)
                    agent_response = response.json()
            except Exception as e:
                print(f"Failed to reach Agentic Decision API: {e}")
        
        return {
            "model": model_name,
            "description": description,
            "prediction": label,
            "raw_prediction": int(prediction),
            "agentic_action": agent_response
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Prediction failed: {e}")

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000)
