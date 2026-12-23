import type { SupabaseClient } from '@supabase/supabase-js';
import { readAll } from './paging';

// 這個模組沒有副作用：資料庫用戶端一律由呼叫端傳入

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

const BATCH_SIZE = 1000;
// 新結果的筆數低於現有筆數的這個比例，視為讀取異常，不寫也不刪
const MIN_RESULT_RATIO = 0.5;

/**
 * 最舊的一列。成功重算後全部列的時間相同；重算中斷或被標記過期時，最舊的列會停在舊時間
 */
async function readOldestStatsRow(client: SupabaseClient) {
  const { data, error } = await client
    .from('player_activity_stats')
    .select('user_id, dimension_type, dimension_id, last_computed_at')
    .order('last_computed_at')
    .order('user_id')
    .order('dimension_type')
    .order('dimension_id')
    .limit(1);
  if (error) throw new Error(`讀取 player_activity_stats 失敗: ${error.message}`);
  return data?.[0] ?? null;
}

/** 在資料表裡留下「需要重算」的記號：把最舊的一列時間設為 1970 年，只有完整重算成功才會消除 */
export async function markPlayerStatsStale(client: SupabaseClient): Promise<void> {
  const oldest = await readOldestStatsRow(client);
  if (!oldest) return;
  const { error } = await client
    .from('player_activity_stats')
    .update({ last_computed_at: new Date(0).toISOString() })
    .match({ user_id: oldest.user_id, dimension_type: oldest.dimension_type, dimension_id: oldest.dimension_id });
  if (error) throw new Error(`標記 player_activity_stats 過期失敗: ${error.message}`);
}

/** 玩家統計是否落後：表是空的，或最舊的列早於最新一次活動歸檔 */
export async function arePlayerStatsStale(client: SupabaseClient): Promise<boolean> {
  const oldest = await readOldestStatsRow(client);
  if (!oldest) return true;
  const { data, error } = await client
    .from('event_border_stats')
    .select('computed_at')
    .order('computed_at', { ascending: false, nullsFirst: false })
    .limit(1);
  if (error) throw new Error(`讀取 event_border_stats 失敗: ${error.message}`);
  const newest = data?.[0]?.computed_at;
  return !!newest && new Date(oldest.last_computed_at).getTime() < new Date(newest).getTime();
}

/**
 * 重新計算所有玩家的統計數據並更新 player_activity_stats 表 (五大維度版本)
 *
 * 順序：全部讀完 → 計算 → 分批 upsert（共用同一個 last_computed_at）→ 全部成功後刪除較舊的列。
 * 任一步失敗就拋出，不刪除任何列
 */
export const recomputeAllPlayerStats = async (client: SupabaseClient, clock: () => Date = () => new Date()) => {
  console.log('🔄 開始重新結算所有活躍玩家榜 (5-Dim Engine)...');

  // 1. 取得所有 events 中已知的 metadata
  const eventsList = await readAll((from, to) => client
    .from('events')
    .select('id, unit_id, story_type, banner, four_star_cards')
    .order('id')
    .range(from, to)
  ).catch(e => { throw new Error(`獲取 events 失敗: ${e.message}`); });

  if (eventsList.length === 0) {
    throw new Error('events 查無任何活動，中止重算');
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
    // 依名次排序（同一活動的總榜內唯一），分頁才不會重複或漏列
    const rankings = await readAll((from, to) => client
      .from('event_rankings')
      .select('user_id, rank')
      .eq('event_id', ev.id)
      .eq('chapter_char_id', -1)
      .lte('rank', 100)
      .order('rank')
      .range(from, to)
    ).catch(e => { throw new Error(`獲取活動 ${ev.id} 排名失敗: ${e.message}`); });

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
  }

  const upsertData: any[] = [];
  const now = clock().toISOString();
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

  if (upsertData.length === 0) {
    throw new Error('重算結果為 0 筆，中止');
  }

  const { count, error: countErr } = await client
    .from('player_activity_stats')
    .select('*', { count: 'exact', head: true });
  if (countErr) throw new Error(`讀取 player_activity_stats 筆數失敗: ${countErr.message}`);
  if (upsertData.length < (count ?? 0) * MIN_RESULT_RATIO) {
    throw new Error(`重算結果只有 ${upsertData.length} 筆，遠少於現有的 ${count} 筆，中止`);
  }

  // 現有最舊的列排到最後一批才覆寫：中途失敗時它仍是舊時間，下次排程看得出要重算
  const oldest = await readOldestStatsRow(client);
  if (oldest) {
    const index = upsertData.findIndex(r => r.user_id === oldest.user_id
      && r.dimension_type === oldest.dimension_type && r.dimension_id === oldest.dimension_id);
    if (index >= 0) upsertData.push(...upsertData.splice(index, 1));
  }

  for (let i = 0; i < upsertData.length; i += BATCH_SIZE) {
    const chunk = upsertData.slice(i, i + BATCH_SIZE);
    const { error: upsertErr } = await client
      .from('player_activity_stats')
      .upsert(chunk, { onConflict: 'user_id, dimension_type, dimension_id' });
    if (upsertErr) throw new Error(`批次寫入失敗 (${i} ~ ${i + chunk.length}): ${upsertErr.message}`);
  }

  // 全部寫入成功後，才移除本次沒有算到的舊列
  const { error: deleteErr } = await client
    .from('player_activity_stats')
    .delete()
    .lt('last_computed_at', now);
  if (deleteErr) throw new Error(`刪除過期統計失敗: ${deleteErr.message}`);

  console.log(`✅ 成功結算五大維度活躍玩家榜！共寫入 ${upsertData.length} 筆資料。\n`);
};
