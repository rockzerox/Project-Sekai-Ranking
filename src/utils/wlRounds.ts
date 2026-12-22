import { WorldLinkInfo } from '../types';

/** 資料中出現過的 World Link 輪次，由小到大 */
export function getWlRounds(details: Record<number, WorldLinkInfo>): number[] {
    return [...new Set(Object.values(details).map(info => info.round))].sort((a, b) => a - b);
}

/** 預設輪次：有統計資料的最新一輪；都沒有資料時取最新一輪 */
export function getDefaultWlRound(
    details: Record<number, WorldLinkInfo>,
    statsEventIds: number[]
): number | undefined {
    const withData = statsEventIds.flatMap(id => (details[id] ? [details[id].round] : []));
    return withData.length > 0 ? Math.max(...withData) : getWlRounds(details).pop();
}

const DIGITS = '一二三四五六七八九';

/** 例：2 → 第二輪 (Round 2)。支援 1～99 */
export function formatWlRoundLabel(round: number): string {
    const tens = Math.floor(round / 10);
    const ones = round % 10;
    const prefix = tens === 0 ? '' : `${tens > 1 ? DIGITS[tens - 1] : ''}十`;
    return `第${prefix}${ones > 0 ? DIGITS[ones - 1] : ''}輪 (Round ${round})`;
}
