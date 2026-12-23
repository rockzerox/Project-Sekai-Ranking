import React from 'react';
import { ITEMS_PER_PAGE, useRankingView } from '../../hooks/useRankingView';
import CollapsibleSection from '../ui/CollapsibleSection';
import Pagination from '../ui/Pagination';
import SortSelector from '../ui/SortSelector';
import RankingList, { RankingListProps } from './RankingList';

type ListExtras = Pick<RankingListProps, 'cardsMap' | 'aggregateAt' | 'isLiveEvent' | 'scoreTime' | 'dataTime'>;

interface RankingSectionProps extends ListExtras {
    view: ReturnType<typeof useRankingView>;
    /** 只提供分數排序，不顯示區間統計 */
    scoreOnly: boolean;
}

/** 排行榜區塊：標題（手機含精彩片段切換）、分頁、排序與榜單 */
const RankingSection: React.FC<RankingSectionProps> = ({ view, scoreOnly, ...listProps }) => {
    const { isMobile, sortOption, changeSort, currentPage, setCurrentPage, isHighlights } = view;

    // 手機端：切換按鈕嵌入標題欄 - 文字為目的地名稱
    const highlightsToggleBtn = !isHighlights
        ? <button
            onClick={(e) => { e.stopPropagation(); setCurrentPage('highlights'); }}
            className="sm:hidden hit-44 px-2 py-0.5 text-tiny font-bold rounded border border-pink-500/40 text-pink-400 hover:bg-pink-900/30 transition-colors whitespace-nowrap flex-shrink-0"
          >⚡ 精彩片段</button>
        : <button
            onClick={(e) => { e.stopPropagation(); setCurrentPage(1); }}
            className="sm:hidden hit-44 px-2 py-0.5 text-tiny font-bold rounded border border-cyan-500/40 text-cyan-400 hover:bg-cyan-900/30 transition-colors whitespace-nowrap flex-shrink-0"
          >↩ 前百排行榜</button>;

    const title = (
        <span className="flex items-center gap-2 w-full">
            <span>{isHighlights ? '精彩片段 (Highlights)' : '前百排行榜 (Top 100 Rankings)'}</span>
            {highlightsToggleBtn}
        </span>
    );

    return (
        <CollapsibleSection title={title} isOpen={view.isRankingsOpen} onToggle={view.toggleRankings}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                {/* 手機端已由標題內的按鈕處理切換，桌面端保留 Pagination */}
                {!isMobile && <Pagination totalItems={100} itemsPerPage={ITEMS_PER_PAGE} currentPage={currentPage} onPageChange={setCurrentPage} activeSort={sortOption} />}
                <SortSelector activeSort={sortOption} onSortChange={changeSort} limitToScore={scoreOnly} />
            </div>
            <RankingList
                {...listProps}
                rankings={view.pageRankings}
                sortOption={sortOption}
                hideStats={scoreOnly}
                eventDuration={view.eventDuration}
            />
            {isMobile && !isHighlights && view.phoneListTotal > ITEMS_PER_PAGE && (
                <button
                    type="button"
                    onClick={view.toggleShowAll}
                    className="mt-4 w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 text-sm font-bold text-cyan-700 dark:text-cyan-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                >
                    {view.showAllOnPhone ? `收合為前 ${ITEMS_PER_PAGE} 名` : `顯示全部 ${view.phoneListTotal} 名`}
                </button>
            )}
        </CollapsibleSection>
    );
};

export default RankingSection;
