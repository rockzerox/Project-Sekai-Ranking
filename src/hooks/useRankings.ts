
import React, { useState, useCallback } from 'react';
import { RankEntry, RankingEntry } from '../types';
import { API_BASE_URL } from '../config/constants';
import { transformUserCardToPlayerInfo } from '../utils/transform';
import { useLatestRequest } from './useLatestRequest';
import { createRequestCache, RequestOptions } from '../utils/requestCache';

const BIGINT_REGEX = /"([^"]+)"\s*:\s*(-?\d{15,})(?=[,}\s])/g;

// 讀回應內容並確認是可用的 JSON 端點回應
const fetchText = async (url: string, signal?: AbortSignal): Promise<string> => {
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error(`API 請求失敗: ${response.status} (路徑: ${url})`);
    const contentType = response.headers.get('content-type');
    const text = await response.text();
    if (text.trim().startsWith('<!DOCTYPE') || (contentType && contentType.includes('text/html'))) {
        throw new Error("伺服器回傳了錯誤的格式 (404 Not Found)。");
    }
    return text;
};

const parseBody = <T>(text: string, url: string): T | null => {
    if (!text || text.trim() === "") return null;
    const sanitized = text.replace(BIGINT_REGEX, '"$1": "$2"');
    try {
        const parsed = JSON.parse(sanitized);
        if (parsed && typeof parsed === 'object' && 'source' in parsed && 'data' in parsed) {
            return parsed.data as T;
        }
        return parsed as T;
    } catch (e) {
        console.error("JSON parse error on URL:", url);
        throw new Error("解析 JSON 失敗，數據格式不正確。");
    }
};

// 只有這些網址共用請求並重複使用回應（毫秒）
const CACHE_TTL: Record<string, number> = {
    [`${API_BASE_URL}/event/list`]: 10 * 60_000,
    [`${API_BASE_URL}/stats/border-stats`]: 10 * 60_000,
    [`${API_BASE_URL}/event/live/rankings`]: 30_000,
};

const cachedRequest = createRequestCache(async url => {
    const text = await fetchText(url);
    parseBody(text, url); // 解析不了的回應視為失敗，不進快取
    return text;
});

/** 同 fetchJsonWithBigInt，另回傳取得該資料的請求送出時間 */
export const fetchJsonWithMeta = async <T>(url: string, { signal, fresh }: RequestOptions = {}) => {
    const ttl = CACHE_TTL[url];
    const { body, requestedAt } = ttl
        ? await cachedRequest(url, ttl, { signal, fresh })
        : { requestedAt: Date.now(), body: await fetchText(url, signal) };
    return { data: parseBody<T>(body, url), requestedAt };
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const fetchJsonWithBigInt = async <T = any>(url: string, signal?: AbortSignal): Promise<T | null> =>
    (await fetchJsonWithMeta<T>(url, { signal })).data;

interface UseRankingsReturn {
    rankings: RankEntry[];
    setRankings: React.Dispatch<React.SetStateAction<RankEntry[]>>;
    worldLinkChapters: Record<string, RankEntry[]>;
    worldLinkChapterTimings: Record<string, { startAt: string; aggregateAt: string; closedAt: string; chapterOrder?: number }>;
    isLoading: boolean;
    error: string | null;
    eventName: string;
    liveEventId: number | null;
    liveEventTiming: { startAt: string, aggregateAt: string, rankingAnnounceAt: string } | null;
    lastUpdated: Date | null;
    /** 目前資料的請求送出時間（毫秒） */
    requestedAt: number | null;
    cachedLiveRankings: RankEntry[];
    cachedPastRankings: RankEntry[];
    /**
     * background：保留現有畫面，不設定 isLoading 與 error；失敗時回傳 false
     * fresh：略過重複使用的回應，一定送出新請求
     */
    fetchRankings: (eventId: number | 'live', options?: { background?: boolean; fresh?: boolean }) => Promise<boolean>;
    setEventName: (name: string) => void;
}

// 穩定轉化函數 (移出 Hook 以避免身份變動引發循環)
const transformRankingsData = (data: any[]): RankEntry[] => {
    const zeroStat = { count: 0, score: 0, speed: 0, average: 0 };
    return (data || []).map(item => {
        const stats = item.last_1h_stats ? {
            last1h: { count: item.last_1h_stats?.count ?? 0, score: item.last_1h_stats?.score ?? 0, speed: item.last_1h_stats?.speed ?? 0, average: item.last_1h_stats?.average ?? 0 },
            last3h: { count: item.last_3h_stats?.count ?? 0, score: item.last_3h_stats?.score ?? 0, speed: item.last_3h_stats?.speed ?? 0, average: item.last_3h_stats?.average ?? 0 },
            last24h: { count: item.last_24h_stats?.count ?? 0, score: item.last_24h_stats?.score ?? 0, speed: item.last_24h_stats?.speed ?? 0, average: item.last_24h_stats?.average ?? 0 }
        } : { last1h: zeroStat, last3h: zeroStat, last24h: zeroStat };
        
        let lastPlayerInfo = item.last_player_info;
        if (!lastPlayerInfo && item.userCard) {
            lastPlayerInfo = transformUserCardToPlayerInfo(item as unknown as RankingEntry);
        }

        const userId = item.userId ? String(item.userId) : (item.user_id ? String(item.user_id) : "");
        const name = item.name || item.display_name || item.user_name || "Unknown";
        
        return { 
            rank: item.rank, 
            score: item.score, 
            lastPlayedAt: item.last_played_at || '', 
            stats, 
            user: { 
                id: userId, 
                username: name, 
                display_name: name, 
                avatar: '', 
                supporter_tier: 0 
            },
            last_player_info: lastPlayerInfo
        };
    });
};

export const useRankings = (): UseRankingsReturn => {
    const [rankings, setRankings] = useState<RankEntry[]>([]);
    const [cachedLiveRankings, setCachedLiveRankings] = useState<RankEntry[]>([]);
    const [cachedPastRankings, setCachedPastRankings] = useState<RankEntry[]>([]);
    const [worldLinkChapters, setWorldLinkChapters] = useState<Record<string, RankEntry[]>>({});
    const [worldLinkChapterTimings, setWorldLinkChapterTimings] = useState<Record<string, { startAt: string; aggregateAt: string; closedAt: string; chapterOrder?: number }>>({});
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
    const [requestedAt, setRequestedAt] = useState<number | null>(null);
    const beginRequest = useLatestRequest();
    const [eventName, setEventName] = useState('載入中...');
    const [liveEventId, setLiveEventId] = useState<number | null>(null);
    const [liveEventTiming, setLiveEventTiming] = useState<{ startAt: string, aggregateAt: string, rankingAnnounceAt: string } | null>(null);

    const fetchRankings = useCallback(async (eventId: number | 'live', { background = false, fresh = false }: { background?: boolean; fresh?: boolean } = {}) => {
        const isLatest = beginRequest();
        if (!background) {
            setIsLoading(true);
            setError(null);
        }
        try {
            const url = `${API_BASE_URL}/event/${eventId}/rankings`;
            const { data, requestedAt: sentAt } = await fetchJsonWithMeta<any>(url, { fresh });

            if (!isLatest()) return true;
            if (!data) throw new Error('API 無回應');
            setError(null);

            const chapterMap: Record<string, RankEntry[]> = {};
            
            // 同步元數據 (Metadata)
            if (data.name) setEventName(data.name);
            if (data.id) setLiveEventId(Number(data.id));
            
            // 最後更新時間：取得這份資料的請求送出時間；沿用快取時不往後移
            setLastUpdated(new Date(sentAt));

            if (data.start_at && data.closed_at) {
                setLiveEventTiming({
                    startAt: data.start_at,
                    aggregateAt: data.aggregate_at || data.closed_at,
                    rankingAnnounceAt: data.ranking_announce_at || data.closed_at
                });
            }

            if (eventId === 'live') {
                const mainRankings = transformRankingsData([...(data.rankings || []), ...(data.borders || [])]);
                const uniqueMain = Array.from(new Map(mainRankings.map(r => [r.rank, r])).values()).sort((a,b) => a.rank - b.rank);
                
                setRankings(uniqueMain);
                setCachedLiveRankings(uniqueMain);
                
                // 1. 時間戳解耦：只要有新 API chapters 即獨立解析時間戳（確保倒數與反灰狀態正常）
                if (Array.isArray(data.chapters) && data.chapters.length > 0) {
                    const timingsMap: Record<string, { startAt: string; aggregateAt: string; closedAt: string; chapterOrder?: number }> = {};
                    data.chapters.forEach((ch: any) => {
                        const charId = String(ch.gameCharacterId);
                        timingsMap[charId] = {
                            startAt: ch.startAt,
                            aggregateAt: ch.aggregateAt,
                            closedAt: ch.closedAt,
                            chapterOrder: ch.chapterOrder,
                        };
                    });
                    setWorldLinkChapterTimings(timingsMap);
                }

                // 2. Chapter 排名處理：檢查新格式是否確實包含排名資料，破除空陣列死鎖
                const hasValidRankings = Array.isArray(data.chapters) && data.chapters.some(
                    (ch: any) => Array.isArray(ch.rankings) && ch.rankings.length > 0
                );

                if (hasValidRankings) {
                    data.chapters.forEach((ch: any) => {
                        const charId = String(ch.gameCharacterId);
                        const top = ch.rankings || [];
                        const bdr = (data.chapterBorders || [])
                            .find((b: any) => b.gameCharacterId === ch.gameCharacterId)
                            ?.borderRankings || [];
                        const merged = transformRankingsData([...top, ...bdr]);
                        chapterMap[charId] = Array.from(
                            new Map(merged.map(r => [r.rank, r])).values()
                        ).sort((a, b) => a.rank - b.rank);
                    });
                }
                // Fallback：舊 API 格式 (userWorldBloomChapter*)
                else if (data.userWorldBloomChapterRankings || data.userWorldBloomChapterRankingBorders) {
                    const rawChapters = data.userWorldBloomChapterRankings || [];
                    const rawBorders = data.userWorldBloomChapterRankingBorders || [];
                    const chapterIds = new Set([
                        ...rawChapters.map((c: any) => String(c.gameCharacterId)),
                        ...rawBorders.map((c: any) => String(c.gameCharacterId))
                    ]);

                    chapterIds.forEach(id => {
                        const top = rawChapters.find((c: any) => String(c.gameCharacterId) === id)?.rankings || [];
                        const bdr = rawBorders.find((c: any) => String(c.gameCharacterId) === id)?.borderRankings || [];
                        const merged = transformRankingsData([...top, ...bdr]);
                        chapterMap[id] = Array.from(new Map(merged.map(r => [r.rank, r])).values()).sort((a,b) => a.rank - b.rank);
                    });
                }
            } else {
                const transformedMain = transformRankingsData(data.rankings || []);
                setRankings(transformedMain);
                setCachedPastRankings(transformedMain);

                if (data.chapters && Array.isArray(data.chapters)) {
                    data.chapters.forEach((ch: any) => {
                        chapterMap[String(ch.gameCharacterId)] = transformRankingsData(ch.rankings);
                    });
                }
            }

            setWorldLinkChapters(chapterMap);
            setRequestedAt(sentAt);
            return true;
        } catch (e) {
            if (!isLatest()) return true;
            if (!background) setError(e instanceof Error ? e.message : '載入排名失敗');
            return false;
        } finally {
            if (isLatest()) setIsLoading(false);
        }
    }, [beginRequest, setRankings, setWorldLinkChapters, setCachedLiveRankings, setCachedPastRankings, setIsLoading, setError, setEventName, setLiveEventId, setLastUpdated, setLiveEventTiming]);

    return {
        rankings, setRankings, worldLinkChapters, worldLinkChapterTimings, isLoading, error, eventName, liveEventId, liveEventTiming, lastUpdated, requestedAt,
        cachedLiveRankings, cachedPastRankings, fetchRankings, setEventName
    };
};
