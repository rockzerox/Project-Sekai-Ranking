
import { MS_PER_DAY, WL_ROUND1_ANNIVERSARY_YEAR } from '../config/constants';
import { WorldLinkChapterLive } from '../types';

export const calculatePreciseDuration = (start: string, aggregate: string): number => {
    const s = new Date(start).getTime();
    const a = new Date(aggregate).getTime();
    return Math.max(0.01, (a - s) / MS_PER_DAY);
};

export const calculateDisplayDuration = (start: string, aggregate: string): number => {
    return Math.ceil(calculatePreciseDuration(start, aggregate));
};

export const getEventStatus = (start: string, aggregate: string, closed: string, announce: string): string => {
    const now = Date.now();
    const s = new Date(start).getTime();
    const a = new Date(aggregate).getTime();
    const an = new Date(announce).getTime();
    if (now < s) return 'upcoming';
    if (now < a) return 'live';
    if (now < an) return 'aggregating';
    return 'past';
};

/** 只留已結束（排名已公佈）的活動 */
export const getEndedEvents = <T extends { start_at: string; aggregate_at: string; closed_at: string; ranking_announce_at: string }>(events: T[]): T[] =>
    events.filter(e => getEventStatus(e.start_at, e.aggregate_at, e.closed_at, e.ranking_announce_at) === 'past');

/** 倒數文字；滿一天才顯示天數 */
export const formatCountdown = (distanceMs: number): string => {
    if (distanceMs < 0) return '即將公佈';
    const total = Math.floor(distanceMs / 1000);
    const days = Math.floor(total / 86400);
    const hours = Math.floor(total / 3600) % 24;
    const minutes = Math.floor(total / 60) % 60;
    const text = `${hours}小時 ${minutes}分 ${total % 60}秒`;
    return days > 0 ? `${days}天 ${text}` : text;
};

// ─── World Link Round Algorithm ──────────────────────────────────────────────

/**
 * 動態推導 World Link 輪次 (Round)
 * 基準：以台服 3 週年 (2024-09-30) 為 Round 1 基準，免維護即時推導
 * @param startAt 活動開始時間 (ISO8601 string)
 * @param overrideRound 可選覆寫 (未來安全閥)
 */
export function getWlRound(startAt: string, overrideRound?: number): number {
    if (overrideRound !== undefined && overrideRound > 0) return overrideRound;
    const d = new Date(startAt);
    const y = d.getUTCFullYear();
    // 每年 9/30 00:00:00 UTC (月份索引 8 代表 9 月)
    const annivUtc = Date.UTC(y, 8, 30, 0, 0, 0, 0);
    const annivYear = d.getTime() >= annivUtc ? y : y - 1;
    const round = annivYear - (WL_ROUND1_ANNIVERSARY_YEAR - 1); // annivYear - 2023
    return Math.max(1, round);
}

// ─── World Link Chapter Timing ───────────────────────────────────────────────

export type WlChapterStatus = 'not_started' | 'warming' | 'active' | 'calculating' | 'ended';

export interface WlChapterTiming {
    charId: string;
    startAt: string;         // ISO string — chapter starts
    aggregateAt: string;     // ISO string — chapter ends (used as "aggregate")
    rankingAnnounceAt: string; // ISO string — +10 min after aggregateAt
    status: WlChapterStatus;
    chapterOrder?: number;
}

export const WARM_MS = 3 * 60 * 1000;   // 3 minutes
const CALC_MS = 10 * 60 * 1000;  // 10 minutes

/**
 * Computes per-chapter timing & status for a World Link event.
 * Pure function — pass in the current timestamp as `now`.
 */
export function getWlChapterTimings(
    chapters: WorldLinkChapterLive[] | { charId: string; startAt: string; aggregateAt: string; closedAt?: string; chapterOrder?: number }[] | undefined,
    now: number
): WlChapterTiming[] {
    if (!chapters || chapters.length === 0) return [];

    return chapters.map((ch: any) => {
        const charId = String(ch.character ?? ch.charId ?? ch.gameCharacterId);
        const start = new Date(ch.start_at || ch.startAt).getTime();
        const end = new Date(ch.aggregate_at || ch.aggregateAt || ch.closed_at || ch.closedAt || start + 86400000).getTime();
        const announce = end + CALC_MS;

        let status: WlChapterStatus;
        if      (now < start)          status = 'not_started';
        else if (now < start + WARM_MS) status = 'warming';
        else if (now < end)             status = 'active';
        else if (now < announce)        status = 'calculating';
        else                            status = 'ended';

        return {
            charId,
            startAt: new Date(start).toISOString(),
            aggregateAt: new Date(end).toISOString(),
            rankingAnnounceAt: new Date(announce).toISOString(),
            status,
            chapterOrder: ch.chapter ?? ch.chapterOrder,
        };
    });
}
