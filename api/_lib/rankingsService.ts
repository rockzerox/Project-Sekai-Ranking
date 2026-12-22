import { supabase } from './supabase';
import { readAll } from './paging';

const HISEKAI_API_BASE = process.env.HISEKAI_API_BASE || 'https://api.hisekai.org/tw';

// 過往榜單回傳給前端用到的欄位；卡片資料很大，只有完整榜單需要
const RANKING_COLUMNS = 'user_id, rank, score, last_played_at, chapter_char_id, players(user_name)';

// 單一活動的榜單列。章節多的活動會超過單次上限，依名次與章節排序（活動內唯一）分頁讀完
const readEventRankings = (id: string, columns: string, filterRanks: (query: any) => any) =>
  readAll<any>((from, to) => filterRanks(
    supabase.from('event_rankings').select(columns).eq('event_id', parseInt(id))
  )
    .order('rank', { ascending: true })
    .order('chapter_char_id', { ascending: true })
    .range(from, to));

export const getLiveRankings = async () => {
  try {
    const response = await fetch(`${HISEKAI_API_BASE}/event/live/top100`);
    if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
    return await response.text();
  } catch (error) {
    console.error('Error fetching live rankings:', error);
    throw error;
  }
};

export const getUnifiedRankings = async (id: string, isLive: boolean) => {
  try {
    if (isLive) {
      // Live: Fetch both from Hisekai and merge with fault tolerance
      const [topRes, borderRes] = await Promise.all([
        fetch(`${HISEKAI_API_BASE}/event/live/top100`),
        fetch(`${HISEKAI_API_BASE}/event/live/border`).catch(err => {
          console.warn('[rankingsService] Live border network request failed:', err);
          return null;
        })
      ]);
      
      if (!topRes.ok) {
        throw new Error(`HTTP error fetching live top100: ${topRes.status}`);
      }
      
      const topData = await topRes.json();

      let borderData: any = {
        player_border_rankings: [],
        border_player_rankings: [],
        world_link_border_rankings: [],
        userWorldBloomChapterRankingBorders: []
      };

      if (borderRes && borderRes.ok) {
        try {
          borderData = await borderRes.json();
        } catch (jsonErr) {
          console.warn('[rankingsService] Failed to parse live border JSON, falling back to empty borders:', jsonErr);
        }
      } else {
        const status = borderRes ? borderRes.status : 'Network Error';
        console.warn(`[rankingsService] Live border API unavailable (${status}), falling back to empty borders`);
      }
      
      return JSON.stringify({
        id: topData.id,
        name: topData.name,
        aggregate_at: topData.aggregate_at,
        start_at: topData.start_at,
        closed_at: topData.closed_at,
        ranking_announce_at: topData.ranking_announce_at,
        // 總榜：兼容新舊欄位名 (新: player_top_100_rankings, 舊: top_100_player_rankings)
        rankings: topData.player_top_100_rankings || topData.top_100_player_rankings || [],
        borders: borderData?.player_border_rankings || borderData?.border_player_rankings || [],
        // WL 章節：新 API 格式 (含 start_at / closed_at / aggregate_at 時間戳)
        chapters: (topData.world_link_top_100_rankings || []).map((ch: any) => {
          const rankings = ch.player_top_100_rankings || ch.player_rankings || [];
          const isStarted = ch.start_at && (Date.now() - new Date(ch.start_at).getTime() > 5 * 60 * 1000);
          if (isStarted && rankings.length === 0) {
            console.warn(`[rankingsService] WL Chapter ${ch.character ?? ch.id} 已開賽但 rankings 為空`);
          }
          return {
            gameCharacterId: ch.character,
            chapterOrder: ch.chapter,
            chapterId: ch.id,
            startAt: ch.start_at,
            closedAt: ch.closed_at,
            aggregateAt: ch.aggregate_at,
            rankingAnnounceAt: ch.ranking_announce_at,
            rankings,
          };
        }),
        chapterBorders: (borderData?.world_link_border_rankings || []).map((ch: any) => {
          const borderRankings = ch.player_border_rankings || ch.player_borders || [];
          const matchedTopCh = (topData.world_link_top_100_rankings || []).find((c: any) => (c.character ?? c.id) === (ch.character ?? ch.id));
          const t100Count = (matchedTopCh?.player_top_100_rankings || matchedTopCh?.player_rankings || []).length;
          if (t100Count >= 100 && borderRankings.length === 0) {
            console.warn(`[rankingsService] WL Chapter ${ch.character ?? ch.id} T100 已滿百但 borderRankings 為空`);
          }
          return {
            gameCharacterId: ch.character,
            chapterId: ch.id,
            startAt: ch.start_at,
            closedAt: ch.closed_at,
            aggregateAt: ch.aggregate_at,
            borderRankings,
          };
        }),
        // 後向相容：保留舊欄位（一般活動 / 歷史 API 照舊）
        userWorldBloomChapterRankings: topData.userWorldBloomChapterRankings || [],
        userWorldBloomChapterRankingBorders: borderData?.userWorldBloomChapterRankingBorders || []
      });
    } else {
      // Past: Fetch from Supabase with sparse list + top 100
      const [data, { data: eventInfo }] = await Promise.all([
        readEventRankings(id, `${RANKING_COLUMNS}, raw_user_card`, query =>
          query.or('rank.lte.100,rank.in.(200,300,400,500,600,700,800,900,1000,2000,3000,4000,5000,10000,20000,30000,40000,50000,60000,70000,80000,90000,100000)')),
        // Event basic info for metadata
        supabase
          .from('events')
          .select('name, aggregate_at')
          .eq('id', parseInt(id))
          .single()
      ]);

      const overallRankings: any[] = [];
      const chapterRankingsMap: Record<number, any[]> = {};

      data.forEach((row: any) => {
        const isObjectCard = row.raw_user_card && typeof row.raw_user_card === 'object' && !Array.isArray(row.raw_user_card);
        const mappedRow = {
          userId: row.user_id,
          name: row.players?.user_name || 'Unknown',
          rank: row.rank,
          score: row.score,
          last_played_at: row.last_played_at,
          userCard: isObjectCard ? undefined : row.raw_user_card,
          last_player_info: isObjectCard ? row.raw_user_card : undefined,
          chapter_char_id: row.chapter_char_id
        };

        if (row.chapter_char_id === -1) {
          overallRankings.push(mappedRow);
        } else {
          if (!chapterRankingsMap[row.chapter_char_id]) {
            chapterRankingsMap[row.chapter_char_id] = [];
          }
          chapterRankingsMap[row.chapter_char_id].push(mappedRow);
        }
      });

      const chapters = Object.keys(chapterRankingsMap).map(charId => ({
        gameCharacterId: parseInt(charId),
        rankings: chapterRankingsMap[parseInt(charId)]
      }));

      return JSON.stringify({
        id: parseInt(id),
        name: eventInfo?.name || "Unknown Event",
        aggregate_at: eventInfo?.aggregate_at || null,
        rankings: overallRankings,
        chapters
      });
    }
  } catch (error) {
    console.error(`Error fetching unified rankings for event ${id}:`, error);
    throw error;
  }
};

export const getPastRankings = async (id: string) => {
  try {
    const data = await readEventRankings(id, RANKING_COLUMNS, query => query.lte('rank', 100));

    const overallRankings: any[] = [];
    const chapterRankingsMap: Record<number, any[]> = {};

    data.forEach((row: any) => {
      // 備忘：此處僅提供純榜單資料，前端或消費者僅取 rank/score/user_id，不含卡片
      const mappedRow = {
        userId: row.user_id,
        name: row.players?.user_name || 'Unknown',
        rank: row.rank,
        score: row.score,
        last_played_at: row.last_played_at,
        chapter_char_id: row.chapter_char_id
      };

      if (row.chapter_char_id === -1) {
        overallRankings.push(mappedRow);
      } else {
        if (!chapterRankingsMap[row.chapter_char_id]) {
          chapterRankingsMap[row.chapter_char_id] = [];
        }
        chapterRankingsMap[row.chapter_char_id].push(mappedRow);
      }
    });

    const userWorldBloomChapterRankings = Object.keys(chapterRankingsMap).map(charId => ({
      gameCharacterId: parseInt(charId),
      rankings: chapterRankingsMap[parseInt(charId)]
    }));

    return JSON.stringify({
      id: parseInt(id),
      top_100_player_rankings: overallRankings,
      userWorldBloomChapterRankings
    });
  } catch (error) {
    console.error(`Error fetching past rankings for event ${id}:`, error);
    throw error;
  }
};

export const getBorderRankings = async (id: string, isLive: boolean) => {
  try {
    if (isLive) {
      try {
        const response = await fetch(`${HISEKAI_API_BASE}/event/live/border`);
        if (!response.ok) {
          console.warn(`[rankingsService] getBorderRankings: Live border API unavailable (${response.status}), returning fallback empty JSON`);
          return JSON.stringify({
            id: "live",
            border_player_rankings: [],
            player_border_rankings: [],
            world_link_border_rankings: [],
            userWorldBloomChapterRankingBorders: []
          });
        }
        return await response.text();
      } catch (borderErr) {
        console.warn('[rankingsService] getBorderRankings: Fetch failed, returning fallback empty JSON:', borderErr);
        return JSON.stringify({
          id: "live",
          border_player_rankings: [],
          player_border_rankings: [],
          world_link_border_rankings: [],
          userWorldBloomChapterRankingBorders: []
        });
      }
    } else {
      const data = await readEventRankings(id, RANKING_COLUMNS, query =>
        query.in('rank', [1, 2, 3, 10, 20, 30, 40, 50, 100, 200, 300, 400, 500, 1000, 2000, 5000, 10000, 20000, 30000, 50000]));

      const overallRankings: any[] = [];
      const chapterRankingsMap: Record<number, any[]> = {};

      data.forEach((row: any) => {
        // 備忘：Border 端點僅讀 rank 與 score，不含卡片
        const mappedRow = {
          userId: row.user_id,
          name: row.players?.user_name || 'Unknown',
          rank: row.rank,
          score: row.score,
          last_played_at: row.last_played_at,
          chapter_char_id: row.chapter_char_id
        };

        if (row.chapter_char_id === -1) {
          overallRankings.push(mappedRow);
        } else {
          if (!chapterRankingsMap[row.chapter_char_id]) {
            chapterRankingsMap[row.chapter_char_id] = [];
          }
          chapterRankingsMap[row.chapter_char_id].push(mappedRow);
        }
      });

      const userWorldBloomChapterRankingBorders = Object.keys(chapterRankingsMap).map(charId => ({
        gameCharacterId: parseInt(charId),
        borderRankings: chapterRankingsMap[parseInt(charId)]
      }));

      return JSON.stringify({
        id: parseInt(id),
        border_player_rankings: overallRankings,
        userWorldBloomChapterRankingBorders
      });
    }
  } catch (error) {
    console.error(`Error fetching border rankings for event ${id}:`, error);
    throw error;
  }
};
