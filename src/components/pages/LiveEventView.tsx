import React, { useState, useMemo } from 'react';
import { useLiveRankings } from '../../hooks/useLiveRankings';
import { useConfig } from '../../contexts/ConfigContext';
import { getAssetUrl } from '../../utils/gameUtils';
import { MS_PER_DAY, CHARACTERS } from '../../config/constants';
import { WlChapterTiming } from '../../utils/timeUtils';
import LoadingSpinner from '../ui/LoadingSpinner';
import ErrorMessage from '../ui/ErrorMessage';
import RefreshButton from '../ui/RefreshButton';
import EventHeaderCountdown from '../ui/EventHeaderCountdown';
import CountdownTimer from '../ui/CountdownTimer';
import StatsDisplay from '../shared/StatsDisplay';
import CollapsibleSection from '../ui/CollapsibleSection';
import ChartAnalysis from '../charts/ChartAnalysis';
import WorldLinkTabs from '../shared/WorldLinkTabs';
import { useCardData } from '../../services/cardService';
import { useRankingView } from '../../hooks/useRankingView';
import RankingSection from '../shared/RankingSection';
import LeaderStickerPanel from '../shared/LeaderStickerPanel';

const LiveEventView: React.FC = () => {
    const {
        worldLinkChapters, isLoading, error, eventName, liveEventId, liveEventTiming, lastUpdated, cachedLiveRankings,
        now, dataTime, requestedAt, isWl, chapterTimings, isCalculating, isRefreshing, refreshFailed, refresh
    } = useLiveRankings();

    const { getEventColor } = useConfig();
    const { cards } = useCardData();

    const [selectedChapter, setActiveChapter] = useState<string>('all');
    const [activeChartTab, setActiveChartTab] = useState<'chart' | 'leaders'>('chart');

    // 換成非 World Link 活動後，回到總榜
    const activeChapter = isWl ? selectedChapter : 'all';
    const rankings = useMemo(() =>
        activeChapter === 'all' ? cachedLiveRankings : worldLinkChapters[activeChapter] ?? [],
    [activeChapter, cachedLiveRankings, worldLinkChapters]);

    const activeChapterTiming: WlChapterTiming | null = useMemo(() =>
        chapterTimings.find(c => c.charId === activeChapter) ?? null,
    [chapterTimings, activeChapter]);

    // ── Duration for daily-avg & chart calculations ───────────────────────────
    const currentEventDuration = useMemo(() => {
        if (isWl && activeChapter !== 'all' && activeChapterTiming) {
            const s = new Date(activeChapterTiming.startAt).getTime();
            const e = new Date(activeChapterTiming.aggregateAt).getTime();
            return Math.max(0.01, (Math.min(now, e) - s) / MS_PER_DAY);
        }
        if (liveEventTiming) {
            const start = new Date(liveEventTiming.startAt).getTime();
            const agg   = new Date(liveEventTiming.aggregateAt).getTime();
            return Math.max(0.01, (Math.min(now, agg) - start) / MS_PER_DAY);
        }
        return 1;
    }, [isWl, activeChapter, activeChapterTiming, liveEventTiming, now]);

    // ── Countdown target ──────────────────────────────────────────────────────
    const countdownTarget = useMemo(() => {
        if (isWl && activeChapter !== 'all' && activeChapterTiming) {
            // Only show countdown while chapter is actively running
            if (activeChapterTiming.status === 'active') return activeChapterTiming.aggregateAt;
            return null;
        }
        return liveEventTiming?.aggregateAt ?? null;
    }, [isWl, activeChapter, activeChapterTiming, liveEventTiming]);

    // ── 排行狀態；換章節不重設分頁 ───────────────────────────────────────────
    const view = useRankingView(rankings, currentEventDuration, { topOnly: true });
    const { sortOption, isHighlights, chartRankings, competitiveStats } = view;

    // ── Chapter-level calculating guard ──────────────────────────────────────
    const isChapterCalculating = isWl && activeChapter !== 'all' && activeChapterTiming?.status === 'calculating';

    // ── Full-event calculating screen ─────────────────────────────────────────
    if (isCalculating && liveEventTiming) {
        return (
            <div className="flex flex-col items-center justify-center py-20 animate-fadeIn text-center">
                <div className="bg-amber-100 dark:bg-amber-900/30 p-8 rounded-2xl border border-amber-200 dark:border-amber-700 shadow-lg max-w-lg w-full mx-4">
                    <div className="mb-6 flex justify-center">
                        <div className="p-4 bg-amber-500/20 rounded-full">
                            <svg className="w-16 h-16 text-amber-500 dark:text-amber-400 animate-pulse" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                        </div>
                    </div>
                    <h3 className="text-2xl font-bold text-slate-800 dark:text-white mb-2">活動結算中請稍後...</h3>
                    <p className="text-slate-500 dark:text-slate-400 mb-6">正在統計最終排名數據，請耐心等待結果公佈。</p>
                    <div className="bg-white dark:bg-slate-800 rounded-xl p-4 border border-slate-200 dark:border-slate-700">
                        <p className="text-xs text-slate-400 uppercase tracking-widest mb-1">距離結果公佈 (Results in)</p>
                        <CountdownTimer targetDate={liveEventTiming.rankingAnnounceAt} />
                    </div>
                    <div className="mt-4 flex items-center justify-center gap-1 flex-wrap">
                        <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                            最後更新: {lastUpdated?.toLocaleTimeString()}
                        </span>
                        <RefreshButton onClick={refresh} busy={isRefreshing} failed={refreshFailed} />
                    </div>
                </div>
            </div>
        );
    }

    // ── aggregateAt for ChartAnalysis ─────────────────────────────────────────
    const chartAggregateAt = (isWl && activeChapter !== 'all' && activeChapterTiming)
        ? activeChapterTiming.aggregateAt
        : liveEventTiming?.aggregateAt;

    // ── Chapter-calculating replacement block ─────────────────────────────────
    const ChapterCalculatingBlock = isChapterCalculating && activeChapterTiming ? (
        <div className="space-y-4">
            <div className="flex flex-col items-center justify-center py-12 text-center">
                <div className="bg-amber-900/30 p-6 rounded-2xl border border-amber-700 max-w-sm w-full">
                    <svg className="w-12 h-12 text-amber-400 animate-pulse mx-auto mb-3"
                        fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                            d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <p className="text-slate-900 dark:text-white font-bold mb-1">章節結算中</p>
                    <p className="text-slate-400 text-sm mb-4">正在統計此章節最終排名</p>
                    <CountdownTimer targetDate={activeChapterTiming.rankingAnnounceAt} />
                </div>
            </div>
        </div>
    ) : null;

    return (
        <div className="animate-fadeIn">
            <div className="mb-4">
                {/* ── 手機端緊湊 Header（< sm）：小圖 + 名稱第一行，倒數+更新時間第二行 ── */}
                <div className="sm:hidden bg-white dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
                    <div className="flex items-start gap-2.5 px-3 py-2.5">
                        {/* 小圖 */}
                        {liveEventId && (
                            <img
                                src={getAssetUrl(liveEventId.toString(), 'event') || ''}
                                alt="Event Banner"
                                className="h-10 w-auto rounded-lg object-contain flex-shrink-0 mt-0.5"
                                onError={(e) => e.currentTarget.style.display = 'none'}
                            />
                        )}
                        {/* 名稱與計時區塊 */}
                        <div className="flex-1 min-w-0">
                            {/* 第一行：活動名稱 */}
                            <h2
                                className="ink font-black text-sm leading-snug line-clamp-2 mb-1"
                                style={{ color: (liveEventId && getEventColor(liveEventId)) || '#06b6d4' }}
                            >
                                {eventName}
                            </h2>
                            {/* 第二行：倒數計時 + 更新時間（裸文字，相同行） */}
                            <div className="flex items-center gap-1.5 flex-wrap">
                                {countdownTarget && (
                                    <EventHeaderCountdown
                                        targetDate={countdownTarget}
                                        bare
                                        className="text-tiny"
                                    />
                                )}
                                {countdownTarget && lastUpdated && (
                                    <span className="text-slate-300 dark:text-slate-600 text-tiny">·</span>
                                )}
                                <span className="text-tiny text-slate-400 font-mono">
                                    更新 {lastUpdated ? lastUpdated.toLocaleTimeString() : '載入中...'}
                                </span>
                                <RefreshButton onClick={refresh} busy={isLoading || isRefreshing} failed={refreshFailed} className="-my-2" />
                            </div>
                        </div>
                    </div>
                    {/* 統計區塊 */}
                    {competitiveStats && (
                        <div className="border-t border-slate-100 dark:border-slate-700 px-3 py-2">
                            <StatsDisplay stats={competitiveStats} />
                        </div>
                    )}
                </div>

                {/* ── 桌面端 Header（≥ sm）：保持原有 CSS Grid 佈局 ── */}
                <div className="hidden sm:block">
                    <h2 className="text-3xl font-bold text-slate-900 dark:text-white mb-4">現時活動 (Live Event)</h2>
                    <div className="bg-white dark:bg-slate-800/50 p-4 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm">
                        <div className="grid gap-4 lg:gap-6 lg:gap-y-1 w-full items-center grid-cols-1 lg:grid-cols-[auto_minmax(200px,auto)_auto_1fr] [grid-template-areas:'title'_'image'_'countdown'_'update'_'stats'] lg:[grid-template-areas:'image_title_countdown_stats'_'image_update_countdown_stats']">
                            {liveEventId && (
                                <img
                                    src={getAssetUrl(liveEventId.toString(), 'event') || ''}
                                    alt="Event Banner"
                                    className="[grid-area:image] w-full lg:w-auto lg:max-w-[170px] h-auto rounded-xl shadow-sm object-contain mx-auto lg:mx-0"
                                    onError={(e) => e.currentTarget.style.display = 'none'}
                                />
                            )}
                            <h2
                                className="ink [grid-area:title] text-xl sm:text-2xl font-bold leading-tight break-words text-center lg:text-left self-end"
                                style={{ color: (liveEventId && getEventColor(liveEventId)) || '#06b6d4' }}
                            >
                                {eventName}
                            </h2>
                            <div className="[grid-area:update] flex items-center justify-center lg:justify-start gap-1 flex-wrap self-start">
                                <p className="text-slate-500 dark:text-slate-400 text-xs font-mono">
                                    最後更新: {lastUpdated ? lastUpdated.toLocaleTimeString() : '更新中...'}
                                </p>
                                <RefreshButton onClick={refresh} busy={isLoading || isRefreshing} failed={refreshFailed} className="-my-2" />
                            </div>
                            {countdownTarget && (
                                <div className="[grid-area:countdown] w-full max-w-md mx-auto lg:mx-0 flex justify-center lg:justify-start lg:self-start lg:pt-1">
                                    <EventHeaderCountdown targetDate={countdownTarget} />
                                </div>
                            )}
                            <div className="[grid-area:stats] w-full lg:w-auto border-t lg:border-t-0 border-slate-100 dark:border-slate-700 pt-4 lg:pt-0 flex justify-center lg:justify-end">
                                <StatsDisplay stats={competitiveStats} />
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {isLoading ? <LoadingSpinner /> : error ? <ErrorMessage message={error} /> : (
                <>
                    {/* World Link Tabs */}
                    {isWl && chapterTimings.length > 0 && (
                        <div className="mb-6">
                            <WorldLinkTabs 
                                chapters={chapterTimings} 
                                activeChapter={activeChapter} 
                                onChapterChange={setActiveChapter} 
                            />
                        </div>
                    )}

                    {/* Chapter calculating replaces both chart and ranking sections */}
                    {ChapterCalculatingBlock ?? (
                        <>
                            <CollapsibleSection title="圖表分析 (Chart Analysis)" isOpen={view.isChartsOpen} onToggle={view.toggleCharts}>
                                <div className="flex border-b border-slate-200 dark:border-slate-800 mb-4 gap-4">
                                    <button
                                        onClick={() => setActiveChartTab('chart')}
                                        className={`max-sm:min-h-[36px] pb-2 text-sm font-bold transition-all border-b-2 px-1 ${
                                            activeChartTab === 'chart'
                                                ? 'border-cyan-500 text-cyan-500'
                                                : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-400'
                                        }`}
                                    >
                                        📊 趨勢與分佈圖
                                    </button>
                                    <button
                                        onClick={() => setActiveChartTab('leaders')}
                                        className={`max-sm:min-h-[36px] pb-2 text-sm font-bold transition-all border-b-2 px-1 ${
                                            activeChartTab === 'leaders'
                                                ? 'border-cyan-500 text-cyan-500'
                                                : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-400'
                                        }`}
                                    >
                                        👑 隊長應援貼紙牆
                                    </button>
                                </div>
                                {activeChartTab === 'chart' ? (
                                    <ChartAnalysis
                                        rankings={chartRankings}
                                        sortOption={sortOption}
                                        isHighlights={isHighlights}
                                        eventId={liveEventId || undefined}
                                        cards={cards || undefined}
                                        isLiveEvent={true}
                                        aggregateAt={chartAggregateAt}
                                        activeChapterId={activeChapter}
                                        scoreTime={requestedAt ?? undefined}
                                        dataTime={dataTime}
                                    />
                                ) : (
                                    <LeaderStickerPanel
                                        rankings={chartRankings}
                                        cardsMap={cards || undefined}
                                        eventName={eventName}
                                        isShown={view.isChartsOpen}
                                    />
                                )}
                            </CollapsibleSection>
                            <RankingSection
                                view={view}
                                scoreOnly={isHighlights}
                                aggregateAt={chartAggregateAt}
                                cardsMap={cards || undefined}
                                isLiveEvent={true}
                                scoreTime={requestedAt ?? undefined}
                                dataTime={dataTime}
                            />
                        </>
                    )}
                </>
            )}
        </div>
    );
};

export default LiveEventView;
