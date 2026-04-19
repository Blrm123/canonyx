-- Vehicle IDS Supabase Initialization Schema
-- Run this entire script in the Supabase SQL Editor

CREATE TABLE can_logs (
    id SERIAL PRIMARY KEY,
    timestamp TEXT NOT NULL,
    can_id TEXT NOT NULL,
    data TEXT NOT NULL,
    dlc INTEGER NOT NULL,
    status TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TABLE attacks (
    id SERIAL PRIMARY KEY,
    timestamp TEXT NOT NULL,
    attack_type TEXT NOT NULL,
    can_id TEXT NOT NULL,
    data TEXT NOT NULL,
    severity TEXT NOT NULL,
    agent_decision TEXT,
    raw_parameters JSONB, -- stores original malicious speed/rpm/gear
    optimized_parameters JSONB, -- stores safe values after protection
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TABLE agent_actions (
    id SERIAL PRIMARY KEY,
    tool_name TEXT NOT NULL,
    tool_result TEXT NOT NULL,
    timestamp TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Enable Realtime for Dashboard Streaming
ALTER PUBLICATION supabase_realtime ADD TABLE attacks;
ALTER PUBLICATION supabase_realtime ADD TABLE agent_actions;
