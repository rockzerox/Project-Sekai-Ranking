import { useMemo, useState } from 'react';
import { RankEntry, SortOption } from '../types';
import { getCompetitiveStats, limitToTop100, sortRankings } from '../utils/rankingUtils';
import { useMobile } from './useMobile';

export const ITEMS_PER_PAGE = 20;

interface RankingViewOptions {
    /** 前百排行榜排序前先排除邊界榜 */
    topOnly?: boolean;
    /** 前百排行榜依排序結果重新編號 */
    renumber?: boolean;
}

/** 現時榜單與過往詳情頁共用的排行狀態：排序、分頁（含精彩片段）、收合、圖表資料與統計卡 */
export const useRankingView = (
    rankings: RankEntry[],
    eventDuration: number,
    { topOnly = false, renumber = false }: RankingViewOptions = {}
) => {
    const isMobile = useMobile();
    const [sortOption, setSortOption] = useState<SortOption>('score');
    const [currentPage, setCurrentPage] = useState<number | 'highlights'>(1);
    const [isRankingsOpen, setIsRankingsOpen] = useState(true);
    const [isChartsOpen, setIsChartsOpen] = useState(true);
    const isHighlights = currentPage === 'highlights';

    // 換排序回到第 1 頁；精彩片段不分頁
    const changeSort = (sort: SortOption) => {
        setSortOption(sort);
        setCurrentPage(prev => prev === 'highlights' ? prev : 1);
    };

    const sortedRankings = useMemo(() => {
        const viewList = isHighlights
            ? rankings.filter(entry => entry.rank >= 100)
            : topOnly ? limitToTop100(rankings) : rankings;
        const sorted = sortRankings(viewList, sortOption, eventDuration);
        if (isHighlights || !renumber) return sorted;
        return sorted.map((entry, index) => ({ ...entry, rank: index + 1 }));
    }, [rankings, sortOption, isHighlights, eventDuration, topOnly, renumber]);

    const pageRankings = useMemo(() => {
        if (currentPage === 'highlights') return sortedRankings;
        // 手機端不分頁，只取前 100 筆（重新編號的榜單仍含邊界榜）
        if (isMobile) return sortedRankings.slice(0, 100);
        return sortedRankings.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE);
    }, [sortedRankings, currentPage, isMobile]);

    // 圖表與統計用完整榜單與原始名次，不受列表的篩選與重新編號影響
    const chartRankings = useMemo(() => [...rankings].sort((a, b) => a.rank - b.rank), [rankings]);
    const competitiveStats = useMemo(() => getCompetitiveStats(rankings, isHighlights), [rankings, isHighlights]);

    return {
        isMobile, sortOption, changeSort, currentPage, setCurrentPage, isHighlights, eventDuration,
        pageRankings, chartRankings, competitiveStats,
        isRankingsOpen, toggleRankings: () => setIsRankingsOpen(open => !open),
        isChartsOpen, toggleCharts: () => setIsChartsOpen(open => !open),
    };
};
