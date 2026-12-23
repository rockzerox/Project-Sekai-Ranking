import type { SupabaseClient } from '@supabase/supabase-js';
import { markPlayerStatsStale } from '../../api/_lib/statsService';
import { HISEKAI_API_BASE, type JobDeps } from './deps';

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

// 玩家統計會用到的活動屬性（見 statsService.ts）
const STATS_ATTRIBUTES = ['unit_id', 'banner', 'four_star_cards', 'story_type'] as const;

const statsAttributesDiffer = (before: any, after: any) => STATS_ATTRIBUTES.some(key =>
  JSON.stringify(before[key] ?? null) !== JSON.stringify(after[key] ?? null));

/**
 * 同步活動清單。若既有活動的統計相關屬性有變，先在統計表留下過期記號再儲存活動：
 * 之後任何一步失敗，下次排程仍看得出需要重算
 */
export async function syncEvents(client: SupabaseClient, { fetch, eventDetails }: JobDeps) {
  console.log('⏳ 開始同步活動清單 (syncEvents)...');
  const res = await fetch(`${HISEKAI_API_BASE}/event/list`);
  if (!res.ok) throw new Error(`[Hisekai] /event/list 失敗: ${res.status}`);
  const apiEvents = await res.json() as any[];

  const { data: existingEvents, error: fetchErr } = await client.from('events').select('*');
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

  const changed = dbPayload.filter(row => {
    const before = existingEventsMap.get(String(row.id));
    return before && statsAttributesDiffer(before, row);
  }).map(row => row.id);
  if (changed.length > 0) {
    console.log(`🔁 活動 ${changed.join(', ')} 的統計相關屬性有變，本次需重算玩家統計`);
    await markPlayerStatsStale(client);
  }

  const { error } = await client.from('events').upsert(dbPayload);
  if (error) throw new Error(`[Supabase] events upsert 失敗: ${error.message}`);
  
  console.log(`✅ 成功同步 ${upsertData.length} 筆活動資料。\n`);
  return { events: upsertData, statsAttributesChanged: changed.length > 0 };
}
