// 現時榜單的時間邏輯（純函式）。時間一律為毫秒

/** 活動是否在「結算中」：已截止、尚未公佈 */
export const isCalculatingAt = (
    timing: { aggregateAt: string; rankingAnnounceAt: string } | null,
    now: number
): boolean => !!timing
    && now >= new Date(timing.aggregateAt).getTime()
    && now < new Date(timing.rankingAnnounceAt).getTime();

/**
 * 安全線、死心線用的剩餘秒數。from 要用分數的取得時間而非目前時間，
 * 畫面上的分數才守得住理論上限
 */
export const remainingSeconds = (endAt: string, from: number): number =>
    Math.max(0, (new Date(endAt).getTime() - from) / 1000);

/** now 之後最近的時間點；沒有則為 null */
export const nextBoundary = (boundaries: number[], now: number): number | null => {
    const upcoming = boundaries.filter(t => t > now);
    return upcoming.length > 0 ? Math.min(...upcoming) : null;
};

/**
 * 該觸發重抓的目標時間：在取得目前資料（since）之後才到達，且尚未處理過。
 * 取得資料時就已過去的時間不算
 */
export const dueTargets = (targets: number[], since: number, now: number, handled: ReadonlySet<number>): number[] =>
    targets.filter(t => t > since && t <= now && !handled.has(t));
