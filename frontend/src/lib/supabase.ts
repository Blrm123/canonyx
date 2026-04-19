import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://befjpcpabiifwngldnis.supabase.co';
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJlZmpwY3BhYmlpZnduZ2xkbmlzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzY1MTIxMjYsImV4cCI6MjA5MjA4ODEyNn0.4z3yfY4clZ16Hp1dxgu-VgTNKu5G3JvsvPKxaEo3gqM';

export const supabase = createClient(supabaseUrl, supabaseKey);
