import { supabase } from './supabase';

export interface PlayerActivityStats {
  user_id: string;
  unit_id: number;
  top100_count: number;
  specific_rank_counts: Record<string, number>;
  last_computed_at: string;
}

const STORY_TYPE_MAP: Record<string, number> = {
  'unit_event': 1,
  'mixed_event': 2,
  'world_link': 3,
};

function getStoryTypeId(storyType: string | null): number {
  if (!storyType) return 99; // 預設未知
  return STORY_TYPE_MAP[storyType] || 99;
}

function parseCardId(cardStr: string | null): number | null {
  if (!cardStr || cardStr === '-') return null;
  const parsed = parseInt(cardStr.split('-')[0], 10);
  return isNaN(parsed) ? null : parsed;
}

/**
 * 重新計算所有玩家的統計數據並更新 player_activity_stats 表 (五大維度版本)
 */
export const recomputeAllPlayerStats = async () => {
  console.log('🔄 開始重新結算所有活躍玩家榜 (5-Dim Engine)...');

  // 先清空資料庫表避免舊的 ghost records
  console.log("🧹 正在清空 player_activity_stats 表的舊有資料...");
  const { error: truncateErr } = await supabase.rpc('execute_sql', { query: 'TRUNCATE TABLE player_activity_stats;' });
  if (truncateErr) {
      console.warn("⚠️ 警告: TRUNCATE TABLE 失敗，嘗試使用 DELETE FROM...", truncateErr.message);
      await supabase.rpc('execute_sql', { query: 'DELETE FROM player_activity_stats;' });
  }

  // 1. 取得所有 events 中已知的 metadata
  const { data: eventsList, error: eventsError } = await supabase
    .from('events')
    .select('id, unit_id, story_type, banner, four_star_cards');

  if (eventsError || !eventsList) {
    throw new Error(`獲取 events 失敗: ${eventsError.message}`);
  }

  type DimensionRecord = {
    top100_count: number;
    specific_rank_counts: Record<string, number>;
  };
  type UserStatsMap = Record<string, Record<string, Record<number, DimensionRecord>>>;
  const globalStats: UserStatsMap = {};

  const addPoint = (userId: string, dimType: string, dimId: number, rank: number) => {
    if (!globalStats[userId]) globalStats[userId] = {};
    if (!globalStats[userId][dimType]) globalStats[userId][dimType] = {};
    if (!globalStats[userId][dimType][dimId]) {
      globalStats[userId][dimType][dimId] = { top100_count: 0, specific_rank_counts: {} };
    }

    const record = globalStats[userId][dimType][dimId];
    record.top100_count += 1;
    const rKey = rank.toString();
    record.specific_rank_counts[rKey] = (record.specific_rank_counts[rKey] || 0) + 1;
  };

  for (const ev of eventsList) {
    const eventId = ev.id;
    let page = 0;
    const pageSize = 1000;
    let hasMore = true;

    while (hasMore) {
      const { data: rankings, error: rankError } = await supabase
        .from('event_rankings')
        .select('user_id, rank')
        .eq('event_id', eventId)
        .eq('chapter_char_id', -1)
        .lte('rank', 100)
        .range(page * pageSize, (page + 1) * pageSize - 1);

      if (rankError || !rankings) break;

      for (const row of rankings) {
        const uid = row.user_id;
        const rank = row.rank;

        // 1. ALL
        addPoint(uid, 'all', 0, rank);

        // 2. UNIT
        if (ev.unit_id !== null && ev.unit_id !== undefined) addPoint(uid, 'unit_id', ev.unit_id, rank);

        // 3. STORY_TYPE
        const sTypeInt = getStoryTypeId(ev.story_type);
        addPoint(uid, 'story_type', sTypeInt, rank);

        // 4. BANNER
        const bId = parseCardId(ev.banner);
        if (bId !== null) addPoint(uid, 'banner', bId, rank);

        // 5. FOUR_STAR_CARDS
        if (Array.isArray(ev.four_star_cards)) {
          for (const card of ev.four_star_cards) {
            const cId = parseCardId(card);
            if (cId !== null) addPoint(uid, 'four_star_cards', cId, rank);
          }
        }
      }

      if (rankings.length < pageSize) hasMore = false;
      else page++;
    }
  }

  const upsertData: any[] = [];
  const now = new Date().toISOString();
  for (const uid of Object.keys(globalStats)) {
    for (const dType of Object.keys(globalStats[uid])) {
      for (const dIdStr of Object.keys(globalStats[uid][dType])) {
        const dId = parseInt(dIdStr, 10);
        const st = globalStats[uid][dType][dId];
        upsertData.push({
          user_id: uid,
          dimension_type: dType,
          dimension_id: dId,
          top100_count: st.top100_count,
          specific_rank_counts: st.specific_rank_counts,
          last_computed_at: now
        });
      }
    }
  }

  const batchSize = 1000;
  for (let i = 0; i < upsertData.length; i += batchSize) {
    const chunk = upsertData.slice(i, i + batchSize);
    const { error: upsertErr } = await supabase
      .from('player_activity_stats')
      .upsert(chunk, { onConflict: 'user_id, dimension_type, dimension_id' });
    if (upsertErr) console.error(`批次寫入失敗:`, upsertErr.message);
  }

  console.log(`✅ 成功結算五大維度活躍玩家榜！共寫入 ${upsertData.length} 筆資料。\n`);
};
