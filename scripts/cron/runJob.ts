import type { SupabaseClient } from '@supabase/supabase-js';
import { arePlayerStatsStale, recomputeAllPlayerStats } from '../../api/_lib/statsService';
import { reasonToWrite } from './archiveCheck';
import { fetchEventRows, writeEventRows } from './ingest';
import { syncEvents } from './syncEvents';
import type { JobDeps } from './deps';

/** 歸檔排程：同步活動清單、抓最近兩期並寫入與資料庫不同的、必要時重算玩家統計。force 時兩期重灌並重算 */
export async function runArchiveJob(client: SupabaseClient, deps: JobDeps, force = false): Promise<void> {
  const { events, statsAttributesChanged } = await syncEvents(client, deps);

  const now = deps.now();
  const recentClosedEvents = events
    .filter((e: any) => e.ranking_announce_at && new Date(e.ranking_announce_at) <= now)
    .sort((a: any, b: any) => b.id - a.id)
    .slice(0, 2);

  let loaded = 0;
  for (const ev of recentClosedEvents) {
    console.log(`📌 檢查活動 ${ev.id}: ${ev.name} (結算時間: ${ev.ranking_announce_at})`);
    const rows = await fetchEventRows(ev, deps);
    const reason = force ? '手動強制重跑' : await reasonToWrite(client, ev, rows);
    if (!reason) {
      console.log(`⏭️ 跳過活動 ${ev.id}：與資料庫相同\n`);
      continue;
    }
    console.log(`🔄 歸檔活動 ${ev.id}：${reason}`);
    await writeEventRows(client, ev.id, rows, deps.now);
    loaded++;
  }

  // 沒有重灌任何活動時，仍要補上先前失敗或因屬性變更而過期的統計
  if (force || loaded > 0 || statsAttributesChanged || await arePlayerStatsStale(client)) {
    await recomputeAllPlayerStats(client, deps.now);
  } else {
    console.log('⏭️ 跳過玩家統計重算：本次沒有歸檔任何活動，活動屬性未變，統計也沒有落後');
  }
}
