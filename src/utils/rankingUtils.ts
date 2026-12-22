import type { RankEntry, SortOption } from '../types';
import { calculateCV } from './mathUtils';

/** 前百排行榜：排序前先排除 100 名以後的邊界榜玩家 */
export const limitToTop100 = <T extends { rank: number }>(entries: T[]): T[] =>
    entries.filter(e => e.rank <= 100);

/**
 * 依圖表類型挑出要畫的點，並按名次排序。
 * 分數序列（live、highlights）排除 0 以下的值以保護內插；統計序列（default）的 0 是有效資料。
 */
export const selectChartPoints = <T extends { rank?: number; value: number }>(
    data: T[], variant: 'live' | 'trend' | 'highlights' | 'default'
): T[] => {
    const kept = data.filter(d => {
        const rank = d.rank || 0;
        switch (variant) {
            case 'highlights': return rank >= 100 && rank <= 10000 && d.value > 0;
            case 'live': return rank > 0 && rank <= 100 && d.value > 0;
            case 'default': return rank > 0 && rank <= 100 && d.value >= 0;
            default: return true;
        }
    });
    return kept.sort((a, b) => (a.rank || 0) - (b.rank || 0));
};

type PeriodMetric = 'count' | 'score' | 'speed' | 'average';

/** 依排序選項由大到小排列（回傳新陣列）；沒有最後上線時間的排最後 */
export const sortRankings = (entries: RankEntry[], sortOption: SortOption, eventDuration: number): RankEntry[] =>
    [...entries].sort((a, b) => {
        if (sortOption === 'score') return b.score - a.score;
        if (sortOption === 'dailyAvg') return (b.score / eventDuration) - (a.score / eventDuration);
        if (sortOption === 'lastPlayedAt') {
            if (!a.lastPlayedAt) return 1; if (!b.lastPlayedAt) return -1;
            return new Date(b.lastPlayedAt).getTime() - new Date(a.lastPlayedAt).getTime();
        }
        const [period, metric] = sortOption.split('_') as [keyof RankEntry['stats'], PeriodMetric];
        if (a.stats[period] && b.stats[period]) return (b.stats[period][metric] || 0) - (a.stats[period][metric] || 0);
        return 0;
    });

/** 頁首的差距統計卡：前百或精彩片段；前百未滿 100 筆時不顯示 */
export const getCompetitiveStats = (rankings: RankEntry[], isHighlights: boolean) => {
    const getS = (rank: number) => rankings.find(r => r.rank === rank)?.score || 0;

    if (!isHighlights) {
        if (rankings.length < 100) return null;
        const s1 = getS(1); const s10 = getS(10); const s50 = getS(50); const s100 = getS(100);
        const range50_100 = rankings.filter(r => r.rank >= 50 && r.rank <= 100).map(r => r.score);
        const gap = (label: string, high: number, low: number, color: string) =>
            ({ label, diff: high - low, ratio: low > 0 ? (high / low).toFixed(1) : '0', color });
        return {
            type: 'top100' as const,
            stats: [
                gap('T1/T10', s1, s10, 'text-yellow-500'),
                gap('T10/T50', s10, s50, 'text-purple-400'),
                gap('T50/T100', s50, s100, 'text-cyan-400'),
                { label: 'T50-100 CV', cv: calculateCV(range50_100), color: 'text-emerald-400' }
            ]
        };
    }

    const gap = (high: number, low: number, color: string) => ({
        label: `T${high}/T${low}`,
        diff: getS(high) - getS(low),
        ratio: getS(low) > 0 ? (getS(high) / getS(low)).toFixed(1) : '—',
        color: (getS(high) > 0 && getS(low) > 0) ? color : 'text-slate-600'
    });
    return {
        type: 'highlights' as const,
        stats: [
            gap(100, 200, 'text-yellow-500'),
            gap(200, 300, 'text-purple-400'),
            gap(300, 400, 'text-cyan-400'),
            gap(400, 500, 'text-emerald-400'),
            gap(500, 1000, 'text-pink-400')
        ]
    };
};
