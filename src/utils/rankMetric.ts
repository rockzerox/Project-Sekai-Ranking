/** 可選的榜線名次 */
export const BORDER_OPTIONS = [200, 300, 400, 500, 1000, 2000, 5000, 10000];

/** 選定的名次：前百的三個固定名次，或榜線名次 */
export type RankMetric = 'top1' | 'top10' | 'top100' | number;

export const RANK_METRIC_OPTIONS = [
    { value: 'top1', label: 'Top 1' },
    { value: 'top10', label: 'Top 10' },
    { value: 'top100', label: 'Top 100' },
    ...BORDER_OPTIONS.map(rank => ({ value: rank, label: `T${rank}` })),
];

/** 下拉選單的值轉回名次 */
export const parseRankMetric = (value: string): RankMetric => isNaN(Number(value)) ? value as RankMetric : Number(value);

type RankScores = { top1: number; top10: number; top100: number; borders: Record<number, number> };

/** 該名次的分數；沒有資料時為 0 */
export const getRankScore = (stat: RankScores, metric: RankMetric): number =>
    (typeof metric === 'number' ? stat.borders[metric] : stat[metric]) || 0;

/** 排行表標題列的底色，與桌面版四張表相同 */
export const getRankColor = (metric: RankMetric): string =>
    typeof metric === 'number' ? 'bg-teal-500' : { top1: 'bg-yellow-500', top10: 'bg-purple-500', top100: 'bg-cyan-500' }[metric];
