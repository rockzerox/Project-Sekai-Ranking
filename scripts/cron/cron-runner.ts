import { createClient } from '@supabase/supabase-js';
import 'dotenv/config';
import { assertIngestSafety } from './ingestGuards';
import eventDetailJson from '../../src/data/eventDetail.json';

const eventDetails = eventDetailJson as Record<string, any>;

const parseUnitId = (rawUnit: any, fallback: number | null): number | null => {
  if (rawUnit !== undefined && rawUnit !== null && rawUnit !== '-' && rawUnit !== '') {
    const num = Number(rawUnit);
    return isNaN(num) ? fallback : num;
  }
  return fallback;
};

const parseFourStarCards = (rawCards: any, fallback: string[] | null): string[] | null => {
  if (typeof rawCards === 'string' && rawCards.trim() !== '' && rawCards !== '-') {
    return rawCards.split(',').map((s: string) => s.trim()).filter(Boolean);
  }
  if (rawCards === '-') return null;
  return fallback;
};

const parseBanner = (rawBanner: any, fallback: string | null): string | null => {
  if (rawBanner !== undefined && rawBanner !== null && rawBanner !== '') {
    return String(rawBanner);
  }
  return fallback;
};

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error("❌ 缺少 SUPABASE_URL 或 SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
const HISEKAI_API_BASE = 'https://api.hisekai.org/tw';

const delay = (ms: number) => new Promise(res => setTimeout(res, ms));

async function syncEvents() {
  console.log('⏳ 開始同步活動清單 (syncEvents)...');
  const res = await fetch(`${HISEKAI_API_BASE}/event/list`);
  if (!res.ok) throw new Error(`[Hisekai] /event/list 失敗: ${res.status}`);
  const apiEvents = await res.json() as any[];

  const { data: existingEvents, error: fetchErr } = await supabase.from('events').select('*');
  if (fetchErr) throw fetchErr;
  
  const existingEventsMap = new Map((existingEvents || []).map(e => [String(e.id), e]));
  const upsertData = apiEvents.map(apiEvent => {
    const id = String(apiEvent.id);
    const ex = existingEventsMap.get(id);
    const detail = eventDetails[id];
    const isWl = Array.isArray(apiEvent.chapters) && apiEvent.chapters.length > 0;
    
    // 合併寫入 extra_data.chapters (D10)
    const currentExtra = (ex?.extra_data && typeof ex.extra_data === 'object') ? ex.extra_data : {};
    const updatedExtra = isWl 
      ? { ...currentExtra, chapters: apiEvent.chapters }
      : currentExtra;

    return {
      id: Number(id),
      name: apiEvent.name ?? ex?.name ?? null,
      start_at: apiEvent.start_at ?? ex?.start_at ?? null,
      aggregate_at: apiEvent.aggregate_at ?? ex?.aggregate_at ?? null,
      closed_at: apiEvent.closed_at ?? ex?.closed_at ?? null,
      ranking_announce_at: apiEvent.ranking_announce_at ?? ex?.ranking_announce_at ?? null,
      // 企劃屬性：優先自 eventDetail.json 注入，若未配置則平滑回退至 ex 現存值或 null
      unit_id: parseUnitId(detail?.unit, ex?.unit_id ?? null),
      banner: parseBanner(detail?.banner, ex?.banner ?? null),
      four_star_cards: parseFourStarCards(detail?.['4starcard'], ex?.four_star_cards ?? null),
      event_type: isWl ? 'world_link' : (detail?.type || (ex?.event_type ?? null)),
      story_type: detail?.storyType || (ex?.story_type ?? null),
      card_type: detail?.cardType || (ex?.card_type ?? null),
      tag: detail?.tag || (ex?.tag ?? null),
      extra_data: Object.keys(updatedExtra).length > 0 ? updatedExtra : null,
      chapters: apiEvent.chapters ?? []
    };
  });

  const dbPayload = upsertData.map(({ chapters, ...rest }) => rest);
  const { error } = await supabase.from('events').upsert(dbPayload);
  if (error) throw new Error(`[Supabase] events upsert 失敗: ${error.message}`);
  
  console.log(`✅ 成功同步 ${upsertData.length} 筆活動資料。\n`);
  return upsertData;
}

async function ingestEventRankings(ev: any) {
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

  let allPlayersMap = new Map<string, { user_id: string, user_name: string, last_seen_at: string }>();
  let allRankings: any[] = [];
  const nowStr = new Date().toISOString();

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

  // 先寫入 Players 表，避免外鍵衝突 (event_rankings_user_id_fkey)
  console.log(`🧑‍🤝‍🧑 更新 ${allPlayersMap.size} 位玩家資訊到 players 表...`);
  const playersChunk = Array.from(allPlayersMap.values());
  for (let i = 0; i < playersChunk.length; i += 500) {
    const chunk = playersChunk.slice(i, i + 500);
    const { error: pErr } = await supabase.from('players').upsert(chunk, { onConflict: 'user_id' });
    if (pErr) {
      console.error(`[Supabase] 寫入 players 失敗:`, pErr);
      throw pErr;
    }
  }

  console.log(`🧹 清除資料庫中已存在的活動 ${eventId} 資料 (避免污染/重複)...`);
  await supabase.from('event_rankings').delete().eq('event_id', eventId);
  await supabase.from('event_border_stats').delete().eq('event_id', eventId);

  console.log(`💾 寫入 ${allRankings.length} 筆 rankings 資料...`);
  for (let i = 0; i < allRankings.length; i += 500) {
    const chunk = allRankings.slice(i, i + 500);
    const { error } = await supabase.from('event_rankings').insert(chunk);
    if (error) {
      console.error(`[Supabase] 寫入 event_rankings 失敗:`, error);
      throw error;
    }
  }

  console.log(`💾 計算並寫入 event_border_stats...`);
  const getS = (rankList: any[], rank: number) => rankList.find((r: any) => r.rank === rank)?.score || 0;
  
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
    border_10000: getS(rawBorder, 10000),
    computed_at: new Date().toISOString()
  };

  const { error: bsErr } = await supabase.from('event_border_stats').insert(borderStats);
  if (bsErr) throw new Error(`[Supabase] 寫入 border_stats 失敗: ${bsErr.message}`);

  // 處理 World Link 章節 Border Stats (如有)
  const wlRankings = allRankings.filter(r => r.chapter_char_id !== -1);
  if (wlRankings.length > 0) {
    console.log(`💾 計算並寫入 wl_chapter_border_stats...`);
    const chapterMap: Record<number, any[]> = {};
    wlRankings.forEach(r => {
      if (!chapterMap[r.chapter_char_id]) chapterMap[r.chapter_char_id] = [];
      chapterMap[r.chapter_char_id].push(r);
    });

    const wlUpsertData: any[] = [];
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

      wlUpsertData.push({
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
        border_10000: getS(list, 10000),
        computed_at: new Date().toISOString()
      });
    }

    await supabase.from('wl_chapter_border_stats').delete().eq('event_id', eventId);
    
    if (wlUpsertData.length > 0) {
      const { error: wlErr } = await supabase
        .from('wl_chapter_border_stats')
        .upsert(wlUpsertData, { onConflict: 'event_id, chapter_char_id' });
      if (wlErr) throw new Error(`[Supabase] 寫入 wl_chapter_border_stats 失敗: ${wlErr.message}`);
    }
  }

  console.log(`✅ 活動 ${eventId} 資料歸檔完成。\n`);
}

async function recomputeStats() {
  // 委派給 statsService.ts 的新版五大維度引擎
  const { recomputeAllPlayerStats } = await import('../../api/_lib/statsService');
  await recomputeAllPlayerStats(supabase);
}

async function main() {
  try {
    console.log("=== 🚀 PJSK TW Observatory 自動歸檔腳本啟動 ===\n");
    const allEvents = await syncEvents();

    const now = new Date();
    const recentClosedEvents = allEvents
      .filter((e: any) => e.ranking_announce_at && new Date(e.ranking_announce_at) <= now)
      .sort((a: any, b: any) => b.id - a.id)
      .slice(0, 2);

    for (const ev of recentClosedEvents) {
      console.log(`📌 檢查活動 ${ev.id}: ${ev.name} (結算時間: ${ev.ranking_announce_at})`);
      await ingestEventRankings(ev);
    }

    await recomputeStats();
    console.log("=== 🎉 全流程執行完畢！ ===");

  } catch (error) {
    console.error("❌ 執行過程中發生錯誤:", error);
    process.exit(1);
  }
}

main();
