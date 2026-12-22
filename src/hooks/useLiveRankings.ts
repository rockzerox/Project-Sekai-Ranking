import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRankings } from './useRankings';
import { useConfig } from '../contexts/ConfigContext';
import { getWlChapterTimings, WlChapterTiming, WARM_MS } from '../utils/timeUtils';
import { dueTargets, isCalculatingAt, nextBoundary } from '../utils/liveSchedule';

const HEARTBEAT_MS = 2 * 60 * 1000;
const TIMER_MARGIN_MS = 50; // 避免計時器比時間點早一步觸發

/**
 * 現時榜單頁的共用邏輯：首次載入、手動重新整理、目前時間，
 * 以及倒數歸零時的單次重抓。不做輪詢
 */
export const useLiveRankings = () => {
    const data = useRankings();
    const { fetchRankings, isLoading, liveEventId, liveEventTiming, worldLinkChapterTimings, lastUpdated, requestedAt } = data;
    const { isWorldLink, getWlDetail } = useConfig();

    useEffect(() => {
        fetchRankings('live');
    }, [fetchRankings]);

    const [isRefreshing, setIsRefreshing] = useState(false);
    const [refreshFailed, setRefreshFailed] = useState(false);
    const inFlight = useRef(false);

    const refresh = useCallback(async () => {
        if (inFlight.current) return;
        inFlight.current = true;
        setIsRefreshing(true);
        setRefreshFailed(false);
        const ok = await fetchRankings('live', { background: true, fresh: true });
        inFlight.current = false;
        setIsRefreshing(false);
        setRefreshFailed(!ok);
    }, [fetchRankings]);

    // ── 目前時間：到下一個時間點或最多兩分鐘更新一次 ────────────────────────
    const [clock, setClock] = useState(() => Date.now());
    const dataTime = lastUpdated?.getTime();
    const now = Math.max(clock, dataTime ?? 0);

    const isWl = !!(liveEventId && isWorldLink(liveEventId));

    const chapterTimings: WlChapterTiming[] = useMemo(() => {
        if (!isWl || !liveEventId) return [];
        // 優先：API 回傳的真實章節時間戳；否則用 ConfigContext 的各章時間
        const fromApi = Object.entries(worldLinkChapterTimings).map(([charId, timing]) => ({ charId, ...timing }));
        const chapters = fromApi.length > 0 ? fromApi : getWlDetail(liveEventId)?.chapters;
        return getWlChapterTimings(chapters, now)
            .sort((a, b) => (a.chapterOrder || 0) - (b.chapterOrder || 0));
    }, [isWl, liveEventId, getWlDetail, now, worldLinkChapterTimings]);

    // 有倒數的時間點，歸零時重抓
    const targets = useMemo(() => [liveEventTiming, ...chapterTimings].flatMap(t =>
        t ? [new Date(t.aggregateAt).getTime(), new Date(t.rankingAnnounceAt).getTime()] : []
    ), [liveEventTiming, chapterTimings]);

    useEffect(() => {
        const boundaries = [...targets, ...chapterTimings.flatMap(c => {
            const start = new Date(c.startAt).getTime();
            return [start, start + WARM_MS];
        })];
        const next = nextBoundary(boundaries, now);
        const delay = next === null ? HEARTBEAT_MS : Math.min(HEARTBEAT_MS, Math.max(0, next - Date.now()) + TIMER_MARGIN_MS);
        const id = setTimeout(() => setClock(Date.now()), delay);
        return () => clearTimeout(id);
    }, [targets, chapterTimings, now]);

    // 背景分頁的計時器可能延遲，回到前景時立即對時
    useEffect(() => {
        const sync = () => { if (document.visibilityState === 'visible') setClock(Date.now()); };
        document.addEventListener('visibilitychange', sync);
        return () => document.removeEventListener('visibilitychange', sync);
    }, []);

    // 每個目標時間只重抓一次；請求進行中先不處理，等它結束後再判斷
    const handled = useRef(new Set<number>());
    useEffect(() => {
        if (isLoading || isRefreshing || requestedAt === null) return;
        const due = dueTargets(targets, requestedAt, now, handled.current);
        if (due.length === 0) return;
        due.forEach(t => handled.current.add(t));
        queueMicrotask(refresh);
    }, [targets, requestedAt, now, isLoading, isRefreshing, refresh]);

    return {
        ...data,
        now,
        dataTime,
        isWl,
        chapterTimings,
        isCalculating: isCalculatingAt(liveEventTiming, now),
        isRefreshing,
        refreshFailed,
        refresh,
    };
};
