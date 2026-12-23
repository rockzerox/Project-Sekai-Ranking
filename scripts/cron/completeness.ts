import type { SupabaseClient } from '@supabase/supabase-js';
import { readAll } from '../../api/_lib/paging';

const TOP_RANKS = Array.from({ length: 100 }, (_, i) => i + 1);
const BORDER_RANKS = [200, 300, 400, 500, 1000, 2000, 5000, 10000];
// 公佈超過這段時間後仍缺的名次，視為上游本來就沒有（同分、沒有該名次線）
const SETTLE_MS = 3 * 24 * 60 * 60 * 1000;

/**
 * 判斷一期已公佈的活動是否要重新歸檔。跳過的條件：
 * 1. 有完成記號（event_border_stats.computed_at 晚於公佈時間），且
 * 2. 總榜與每個章節的 1~100 名及各名次線都在；或最後一次歸檔時公佈已超過 3 天
 */
export async function needsIngest(client: SupabaseClient, ev: any): Promise<{ load: boolean; reason: string }> {
  const { data, error } = await client
    .from('event_border_stats')
    .select('computed_at')
    .eq('event_id', ev.id)
    .limit(1);
  if (error) throw new Error(`[Supabase] 讀取 border_stats 失敗: ${error.message}`);

  if (!data?.length) return { load: true, reason: '尚未歸檔' };
  const computed = new Date(data[0].computed_at).getTime();
  const announced = new Date(ev.ranking_announce_at).getTime();
  if (!(computed > announced)) return { load: true, reason: '上次歸檔未完成，或早於結算公佈' };

  const rows = await readAll((from, to) => client
    .from('event_rankings')
    .select('chapter_char_id, rank')
    .eq('event_id', ev.id)
    .order('chapter_char_id')
    .order('rank')
    .range(from, to)
  );
  if (rows.length === 0) return { load: true, reason: '資料庫沒有任何排名' };

  const present = new Set(rows.map(r => `${r.chapter_char_id}:${r.rank}`));
  const chapters = [-1, ...(ev.chapters ?? []).map((c: any) => c.character)];
  const missing = chapters.reduce((sum, chapter) =>
    sum + [...TOP_RANKS, ...BORDER_RANKS].filter(rank => !present.has(`${chapter}:${rank}`)).length, 0);

  if (missing === 0) return { load: false, reason: '資料完整，且統計在結算公佈後計算過' };
  if (computed - announced >= SETTLE_MS) {
    return { load: false, reason: `仍缺 ${missing} 個名次，但公佈 3 天後已歸檔過，視為上游沒有` };
  }
  return { load: true, reason: `缺 ${missing} 個名次` };
}
