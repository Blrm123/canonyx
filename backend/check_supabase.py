# Run this in your backend folder: python check_supabase.py
from db import supabase

try:
    # 1. Test Fetch
    res = supabase.table("attacks").select("*", count="exact").limit(1).execute()
    print(f"✓ Connection Success!")
    print(f"✓ Total Attacks in DB: {res.count}")
    
    # 2. Test Insert
    print("Attempting test insert...")
    test_data = {
        "timestamp": "00:00:00.000",
        "attack_type": "TEST",
        "can_id": "0x000",
        "data": "00 00 00",
        "severity": "LOW",
        "agent_decision": "Test Success"
    }
    supabase.table("attacks").insert(test_data).execute()
    print("✓ Test Insert Success!")

except Exception as e:
    print(f"✗ Supabase Connection Failed: {e}")
