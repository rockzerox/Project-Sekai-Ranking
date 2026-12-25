import { createClient } from '@supabase/supabase-js';
import 'dotenv/config';
import { runArchiveJob } from './runJob';
import eventDetailJson from '../../src/data/eventDetail.json';

// 進入點只做接線；判斷與寫入的邏輯在同資料夾的其他模組
const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error("❌ 缺少 SUPABASE_URL 或 SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
// 手動觸發時可強制重灌最近兩期並重算
const force = process.env.FORCE_RELOAD === 'true' || process.argv.includes('--force');

async function main() {
  try {
    console.log("=== 🚀 PJSK TW Observatory 自動歸檔腳本啟動 ===\n");
    await runArchiveJob(supabase, {
      fetch,
      now: () => new Date(),
      delay: (ms: number) => new Promise(res => setTimeout(res, ms)),
      eventDetails: eventDetailJson as Record<string, any>,
    }, force);
    console.log("=== 🎉 全流程執行完畢！ ===");

  } catch (error) {
    console.error("❌ 執行過程中發生錯誤:", error);
    process.exit(1);
  }
}

main();
