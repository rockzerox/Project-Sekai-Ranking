import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import { recomputeAllPlayerStats } from '../../api/_lib/statsService';
dotenv.config();

const SUPABASE_URL = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  console.error("❌ 找不到 Supabase 憑證！");
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: false },
});

// 計算與寫入的邏輯與排程共用（api/_lib/statsService.ts）
recomputeAllPlayerStats(supabase).catch(err => {
  console.error("發生錯誤:", err);
  process.exitCode = 1;
});
