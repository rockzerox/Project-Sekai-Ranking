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
