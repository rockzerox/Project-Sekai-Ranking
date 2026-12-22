// 即時榜的假資料。時間一律相對於「現在」產生；玩家名稱與 ID 皆為虛構。
import eventDetail from '../../src/data/eventDetail.json';

export type LiveState = 'normal' | 'worldLink' | 'aggregating';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const BORDER_RANKS = [200, 300, 400, 500, 1000, 1500, 2000, 2500, 3000, 4000, 5000, 10000, 20000, 40000];
const WL_CHARACTERS = [1, 2, 3];

export const PLAYER_PREFIX = '測試玩家';

// 前端依活動 ID 判斷是否為 World Link，因此 ID 要從既有資料挑
const latestEventId = (isWorldLink: boolean) => Math.max(
    ...Object.entries(eventDetail)
        .filter(([, e]) => (e.type === 'world_link') === isWorldLink)
        .map(([id]) => Number(id)),
);

const iso = (ms: number) => new Date(ms).toISOString();

const entry = (rank: number, now: number) => {
    const score = Math.round(300_000_000 / Math.pow(rank, 0.55));
    const stat = (hours: number) => ({
        count: 20 * hours,
        score: 600_000 * hours,
        speed: 600_000,
        average: 30_000,
    });
    return {
        rank,
        name: `${PLAYER_PREFIX}${rank}`,
        score,
        last_score: 30_000,
        last_1h_stats: stat(1),
        last_3h_stats: stat(3),
        last_24h_stats: stat(24),
        last_player_info: {
            card: { id: (rank % 100) + 1, level: 60, master_level: 0, default_image: 'original', special_training: 'done' },
            profile: { id: 900_000 + rank, word: '測試留言', twitter_id: '', image_type: 'leader' },
        },
        last_played_at: iso(now - (rank % 50) * 60_000),
    };
};

const entries = (ranks: number[], now: number) => ranks.map(rank => entry(rank, now));
const TOP_100 = Array.from({ length: 100 }, (_, i) => i + 1);

function timing(state: LiveState, now: number) {
    const aggregate = state === 'aggregating' ? now - 10 * 60_000 : now + 3 * DAY;
    return {
        start_at: iso(now - 5 * DAY),
        aggregate_at: iso(aggregate),
        ranking_announce_at: iso(aggregate + HOUR),
        closed_at: iso(aggregate + 2 * DAY),
    };
}

// 第一章已結束、第二章進行中、第三章尚未開始
function chapters(now: number) {
    return WL_CHARACTERS.map((character, i) => {
        const start = now - 4 * DAY + i * 3 * DAY;
        return {
            character,
            chapter: i + 1,
            id: latestEventId(true) * 100 + i + 1,
            started: start <= now,
            start_at: iso(start),
            aggregate_at: iso(start + 3 * DAY),
            closed_at: iso(start + 3 * DAY + HOUR),
            ranking_announce_at: iso(start + 3 * DAY + HOUR),
        };
    });
}

/** 回傳各個 /api/event/live/* 端點的內容 */
export function liveResponses(state: LiveState, now = Date.now()) {
    const isWl = state === 'worldLink';
    const base = {
        id: latestEventId(isWl),
        name: isWl ? '測試 World Link 活動' : '測試一般活動',
        ...timing(state, now),
    };
    const wl = isWl ? chapters(now) : [];
    const top = entries(TOP_100, now);
    const borders = entries(BORDER_RANKS, now);

    const unified = {
        ...base,
        rankings: top,
        borders,
        chapters: wl.map(c => ({
            gameCharacterId: c.character,
            chapterOrder: c.chapter,
            chapterId: c.id,
            startAt: c.start_at,
            aggregateAt: c.aggregate_at,
            closedAt: c.closed_at,
            rankingAnnounceAt: c.ranking_announce_at,
            rankings: c.started ? top : [],
        })),
        chapterBorders: wl.map(c => ({
            gameCharacterId: c.character,
            chapterId: c.id,
            startAt: c.start_at,
            aggregateAt: c.aggregate_at,
            closedAt: c.closed_at,
            borderRankings: c.started ? borders : [],
        })),
        userWorldBloomChapterRankings: [],
        userWorldBloomChapterRankingBorders: [],
    };

    return {
        rankings: unified,
        top100: { ...base, player_top_100_rankings: top },
        border: { id: base.id, player_border_rankings: borders, world_link_border_rankings: [] },
    };
}

export const profileResponse = (userId: string) => ({
    source: 'hisekai',
    data: {
        user: { userId, name: `${PLAYER_PREFIX}檔案`, rank: 100 },
        totalPower: {
            totalPower: 200_000,
            basicCardTotalPower: 150_000,
            areaItemBonus: 30_000,
            characterRankBonus: 10_000,
            honorBonus: 5_000,
            mysekaiFixtureGameCharacterPerformanceBonus: 3_000,
            mysekaiGateLevelBonus: 2_000,
        },
        userCharacters: [],
        userChallengeLiveSoloStages: [],
        userMusicDifficultyClearCount: [],
    },
});
