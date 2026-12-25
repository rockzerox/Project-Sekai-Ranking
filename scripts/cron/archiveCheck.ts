import type { SupabaseClient } from '@supabase/supabase-js';
import { readAll } from '../../api/_lib/paging';
import { assertNoShrink } from './ingestGuards';
import type { EventRows } from './ingest';

// 排名只比榜單本身；玩家名稱、卡片、最後遊玩時間隨玩家目前狀態變動，不算榜單更正
const RANKING_FIELDS = ['chapter_char_id', 'rank', 'user_id', 'score'];

/** 兩組列在指定欄位上是否相同（不計順序）。資料庫的數字欄位可能以字串回傳，user_id 一律當字串 */
function sameRows(current: any[], desired: any[], fields: string[]): boolean {
  const signature = (row: any) => JSON.stringify(fields.map(field =>
    row[field] == null ? null : field === 'user_id' ? String(row[field]) : Number(row[field])));
  const expected = desired.map(signature).sort();
  return current.length === desired.length
    && current.map(signature).sort().every((value, i) => value === expected[i]);
}

async function readArchive(client: SupabaseClient, eventId: number) {
  const rankings = await readAll((from, to) => client
    .from('event_rankings')
    .select(RANKING_FIELDS.join(', '))
    .eq('event_id', eventId)
    .order('chapter_char_id')
    .order('rank')
    .range(from, to)
  );
  const chapters = await client.from('wl_chapter_border_stats').select('*').eq('event_id', eventId);
  if (chapters.error) throw new Error(`[Supabase] 讀取 wl_chapter_border_stats 失敗: ${chapters.error.message}`);
  const border = await client.from('event_border_stats').select('*').eq('event_id', eventId);
  if (border.error) throw new Error(`[Supabase] 讀取 border_stats 失敗: ${border.error.message}`);
  return { rankings, chapterStats: chapters.data ?? [], borderStats: border.data ?? [] };
}

/**
 * 回傳一期活動需要寫入的原因；資料庫已相同且有完成記號（computed_at 晚於公佈時間）時回傳 null。
 * 有完成記號的資料若榜單大幅縮水則拋出
 */
export async function reasonToWrite(client: SupabaseClient, ev: any, rows: EventRows): Promise<string | null> {
  const current = await readArchive(client, ev.id);
  const mark = current.borderStats[0];
  if (!mark) return '尚未歸檔';
  if (!(new Date(mark.computed_at).getTime() > new Date(ev.ranking_announce_at).getTime())) {
    return '完成記號無效（上次歸檔未完成，或早於結算公佈）';
  }

  const same = sameRows(current.rankings, rows.rankings, RANKING_FIELDS)
    && sameRows(current.chapterStats, rows.chapterStats, Object.keys(rows.chapterStats[0] ?? {}))
    && sameRows(current.borderStats, [rows.borderStats], Object.keys(rows.borderStats));
  if (same) return null;

  assertNoShrink(current.rankings, rows.rankings, ev.id);
  return '與上游不同';
}
