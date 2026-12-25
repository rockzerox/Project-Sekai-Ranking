import type { SupabaseClient } from '@supabase/supabase-js';
import { readAll } from '../../api/_lib/paging';
import { assertIngestSafety } from './ingestGuards';
import { HISEKAI_API_BASE, type JobDeps } from './deps';

const DELETE_BATCH = 200; // 刪除條件寫在網址裡，分批避免超過長度上限

function check(error: { message: string } | null, action: string): void {
  if (error) throw new Error(`[Supabase] ${action}失敗: ${error.message}`);
}

/** 一期活動三張表應有的列（統計列的 computed_at 於寫入時才加上），以及要更新的玩家 */
export interface EventRows {
  players: { user_id: string, user_name: string, last_seen_at: string }[];
  rankings: any[];
  chapterStats: Record<string, any>[];
  borderStats: Record<string, any>;
}

/** 抓取一期活動的 top100 與 border 並解析檢查，不碰資料庫 */
export async function fetchEventRows(ev: any, { fetch, now, delay }: JobDeps): Promise<EventRows> {
  const eventId = ev.id;
  console.log(`⏳ 開始抓取活動 ${eventId} 的排行榜資料...`);

  const t100Res = await fetch(`${HISEKAI_API_BASE}/event/${eventId}/top100`);
  if (!t100Res.ok) throw new Error(`[Hisekai] top100 失敗: ${t100Res.status}`);
  const t100Data = await t100Res.text();
  const parsedT100 = JSON.parse(t100Data.replace(/"([^"]+)"\s*:\s*(-?\d{15,})(?=[,}\s])/g, '"$1": "$2"'));

  await delay(1000);

  const borderRes = await fetch(`${HISEKAI_API_BASE}/event/${eventId}/border`);
  if (!borderRes.ok) throw new Error(`[Hisekai] border 失敗: ${borderRes.status}`);
  const borderData = await borderRes.text();
  const parsedBorder = JSON.parse(borderData.replace(/"([^"]+)"\s*:\s*(-?\d{15,})(?=[,}\s])/g, '"$1": "$2"'));

  const allPlayersMap = new Map<string, { user_id: string, user_name: string, last_seen_at: string }>();
  const allRankings: any[] = [];
  const nowStr = now().toISOString();

  const addRanking = (r: any, chapter_char_id: number) => {
    const userId = r.userId ? String(r.userId) : r.user?.id ? String(r.user.id) : String(r.last_player_info?.profile?.id || '');
    const userName = r.name || r.user?.display_name || 'Unknown';
    if (!userId) return;

    if (allRankings.some(x => x.rank === r.rank && x.chapter_char_id === chapter_char_id)) {
      return; // 避免重複塞入導致 Unique Constraint 錯誤
    }

    allPlayersMap.set(userId, { user_id: userId, user_name: userName, last_seen_at: nowStr });
    
    allRankings.push({
      event_id: eventId,
      chapter_char_id,
      rank: r.rank,
      score: r.score,
      user_id: userId,
      last_played_at: r.last_played_at || null,
      raw_user_card: r.userCard || r.last_player_info || null
    });
  };

  // 總榜：兼容新舊欄位名 (新: player_top_100_rankings, 舊: top_100_player_rankings)
  const rawT100 = parsedT100.rankings || parsedT100.player_top_100_rankings || parsedT100.top_100_player_rankings || [];
  rawT100.forEach((r: any) => addRanking(r, -1));

  // WL 章節：新 API 格式 (world_link_top_100_rankings)
  if (parsedT100.world_link_top_100_rankings) {
    parsedT100.world_link_top_100_rankings.forEach((ch: any) => {
      (ch.player_top_100_rankings || ch.player_rankings || []).forEach((r: any) => addRanking(r, ch.character));
    });
  }

  // WL 章節：舊 API 格式 (userWorldBloomChapterRankings)
  if (parsedT100.userWorldBloomChapterRankings) {
    parsedT100.userWorldBloomChapterRankings.forEach((ch: any) => {
      ch.rankings.forEach((r: any) => addRanking(r, ch.gameCharacterId));
    });
  }

  // 總榜 border：兼容新舊欄位名 (新: player_border_rankings, 舊: border_player_rankings)
  const rawBorder = parsedBorder.borderRankings || parsedBorder.player_border_rankings || parsedBorder.border_player_rankings || [];
  rawBorder.forEach((r: any) => addRanking(r, -1));

  // WL 章節 border：新 API 格式 (world_link_border_rankings)
  if (parsedBorder.world_link_border_rankings) {
    parsedBorder.world_link_border_rankings.forEach((ch: any) => {
      (ch.player_border_rankings || ch.player_borders || []).forEach((r: any) => addRanking(r, ch.character));
    });
  }

  // WL 章節 border：舊 API 格式 (userWorldBloomChapterRankingBorders)
  if (parsedBorder.userWorldBloomChapterRankingBorders) {
    parsedBorder.userWorldBloomChapterRankingBorders.forEach((ch: any) => {
      const entries = ch.borderRankings || [];
      entries.forEach((r: any) => addRanking(r, ch.gameCharacterId));
    });
  }

  // 雙層斷路器：防護解析失效時破壞性清空與寫入
  assertIngestSafety(allRankings, ev, eventId);

  // World Link 章節統計
  const wlRankings = allRankings.filter(r => r.chapter_char_id !== -1);
  const getS = (rankList: any[], rank: number) => rankList.find((r: any) => r.rank === rank)?.score || 0;
  const chapterMap: Record<number, any[]> = {};
  wlRankings.forEach(r => {
    if (!chapterMap[r.chapter_char_id]) chapterMap[r.chapter_char_id] = [];
    chapterMap[r.chapter_char_id].push(r);
  });

  const chapterStats: any[] = [];
  for (const charIdStr in chapterMap) {
    const charId = parseInt(charIdStr);
    const list = chapterMap[charId];
    const chInfo = ev.chapters?.find((c: any) => c.character === charId);
    let duration = 3;
    if (chInfo?.start_at && (chInfo?.aggregate_at || chInfo?.closed_at)) {
      const chStart = new Date(chInfo.start_at).getTime();
      const chEnd = new Date(chInfo.aggregate_at || chInfo.closed_at).getTime();
      duration = parseFloat(Math.max(0.1, (chEnd - chStart) / (1000 * 60 * 60 * 24)).toFixed(2));
    }

    chapterStats.push({
      event_id: eventId,
      chapter_char_id: charId,
      duration_days: duration,
      top1: getS(list, 1),
      top10: getS(list, 10),
      top50: getS(list, 50),
      top100: getS(list, 100),
      border_200: getS(list, 200),
      border_300: getS(list, 300),
      border_400: getS(list, 400),
      border_500: getS(list, 500),
      border_1000: getS(list, 1000),
      border_2000: getS(list, 2000),
      border_5000: getS(list, 5000),
      border_10000: getS(list, 10000)
    });
  }
  let duration_days = 0;
  const endTimestamp = ev.aggregate_at || ev.closed_at;
  if (ev.start_at && endTimestamp) {
    const diffDays = (new Date(endTimestamp).getTime() - new Date(ev.start_at).getTime()) / (1000 * 60 * 60 * 24);
    duration_days = parseFloat(diffDays.toFixed(2));
  }

  const borderStats = {
    event_id: eventId,
    duration_days,
    top1: getS(rawT100, 1),
    top10: getS(rawT100, 10),
    top50: getS(rawT100, 50),
    top100: getS(rawT100, 100),
    border_200: getS(rawBorder, 200),
    border_300: getS(rawBorder, 300),
    border_400: getS(rawBorder, 400),
    border_500: getS(rawBorder, 500),
    border_1000: getS(rawBorder, 1000),
    border_2000: getS(rawBorder, 2000),
    border_5000: getS(rawBorder, 5000),
    border_10000: getS(rawBorder, 10000)
  };

  return { players: Array.from(allPlayersMap.values()), rankings: allRankings, chapterStats, borderStats };
}

/**
 * 寫入一期活動。順序：players → 撤銷完成記號 → 寫入排名 → 刪除本次沒寫到的排名
 * → 章節統計（寫入後刪除多餘章節）→ 活動統計（完成記號，最後寫）。任一步失敗就停止
 */
export async function writeEventRows(client: SupabaseClient, eventId: number, rows: EventRows, now: JobDeps['now']) {
  const { players, rankings, chapterStats, borderStats } = rows;

  // 先寫入 Players 表，避免外鍵衝突 (event_rankings_user_id_fkey)
  console.log(`🧑‍🤝‍🧑 更新 ${players.length} 位玩家資訊到 players 表...`);
  for (let i = 0; i < players.length; i += 500) {
    const chunk = players.slice(i, i + 500);
    const { error: pErr } = await client.from('players').upsert(chunk, { onConflict: 'user_id' });
    check(pErr, '寫入 players ');
  }

  // event_border_stats.computed_at 是「這期已完整歸檔」的記號：改資料前先撤銷，中途失敗下次才會重灌
  const { error: unmarkErr } = await client
    .from('event_border_stats')
    .update({ computed_at: new Date(0).toISOString() })
    .eq('event_id', eventId);
  check(unmarkErr, '撤銷完成記號');

  console.log(`💾 寫入 ${rankings.length} 筆 rankings 資料...`);
  for (let i = 0; i < rankings.length; i += 500) {
    const chunk = rankings.slice(i, i + 500);
    const { error } = await client
      .from('event_rankings')
      .upsert(chunk, { onConflict: 'event_id, chapter_char_id, rank' });
    check(error, '寫入 event_rankings ');
  }

  const written = new Set(rankings.map(r => `${r.chapter_char_id}:${r.rank}`));
  const existing = await readAll((from, to) => client
    .from('event_rankings')
    .select('id, chapter_char_id, rank')
    .eq('event_id', eventId)
    .order('chapter_char_id')
    .order('rank')
    .range(from, to)
  );
  const staleIds = existing.filter(r => !written.has(`${r.chapter_char_id}:${r.rank}`)).map(r => r.id);
  if (staleIds.length > 0) console.log(`🧹 刪除 ${staleIds.length} 筆本次沒有的舊排名...`);
  for (let i = 0; i < staleIds.length; i += DELETE_BATCH) {
    const { error } = await client.from('event_rankings').delete().in('id', staleIds.slice(i, i + DELETE_BATCH));
    check(error, '刪除舊排名');
  }

  if (chapterStats.length > 0) {
    console.log(`💾 寫入 wl_chapter_border_stats...`);
    const { error } = await client
      .from('wl_chapter_border_stats')
      .upsert(
        chapterStats.map(row => ({ ...row, computed_at: now().toISOString() })),
        { onConflict: 'event_id, chapter_char_id' }
      );
    check(error, '寫入 wl_chapter_border_stats ');
  }

  const { data: chapterRows, error: chapterErr } = await client
    .from('wl_chapter_border_stats')
    .select('chapter_char_id')
    .eq('event_id', eventId);
  check(chapterErr, '讀取 wl_chapter_border_stats ');
  const writtenChapters = new Set(chapterStats.map(row => row.chapter_char_id));
  const staleChapters = (chapterRows ?? []).map(r => r.chapter_char_id).filter(id => !writtenChapters.has(id));
  if (staleChapters.length > 0) {
    const { error } = await client
      .from('wl_chapter_border_stats')
      .delete()
      .eq('event_id', eventId)
      .in('chapter_char_id', staleChapters);
    check(error, '刪除舊章節統計');
  }

  console.log(`💾 寫入 event_border_stats...`);
  const { error: bsErr } = await client
    .from('event_border_stats')
    .upsert({ ...borderStats, computed_at: now().toISOString() }, { onConflict: 'event_id' });
  check(bsErr, '寫入 border_stats ');

  console.log(`✅ 活動 ${eventId} 資料歸檔完成。\n`);
}
