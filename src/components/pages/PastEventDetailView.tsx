import React, { useState, useEffect, useMemo } from 'react';
import { useRankings } from '../../hooks/useRankings';
import { useConfig } from '../../contexts/ConfigContext';
import { EventSummary } from '../../types';
import { getAssetUrl, getChar } from '../../utils/gameUtils';
import { calculatePreciseDuration } from '../../utils/timeUtils';
import { UNIT_MASTER, CHARACTERS } from '../../config/constants';
import LoadingSpinner from '../ui/LoadingSpinner';
import ErrorMessage from '../ui/ErrorMessage';
import { UI_TEXT } from '../../config/uiText';
import StatsDisplay from '../shared/StatsDisplay';
import CollapsibleSection from '../ui/CollapsibleSection';
import ChartAnalysis from '../charts/ChartAnalysis';
import WorldLinkTabs from '../shared/WorldLinkTabs';
import { useCardData } from '../../services/cardService';
import { useRankingView } from '../../hooks/useRankingView';
import RankingSection from '../shared/RankingSection';

interface PastEventDetailViewProps {
    event: { id: number, name: string };
    onBack: () => void;
    allEvents: EventSummary[];
    onRetry: () => void;
}

const PastEventDetailView: React.FC<PastEventDetailViewProps> = ({ event, onBack, allEvents, onRetry }) => {
    const {
        worldLinkChapters, isLoading, error,
        cachedPastRankings, fetchRankings
    } = useRankings();

    const { eventDetails, getEventColor, isWorldLink, getWlDetail } = useConfig();
    const { cards } = useCardData();
    
    const [activeChapter, setActiveChapter] = useState<string>('all');
    const rankings = useMemo(() =>
        activeChapter === 'all' ? cachedPastRankings : worldLinkChapters[activeChapter] ?? [],
    [activeChapter, cachedPastRankings, worldLinkChapters]);

    // Initial fetch
    const [isAnswered, setIsAnswered] = useState(false);
    useEffect(() => {
        fetchRankings(event.id).then(() => setIsAnswered(true));
    }, [event.id, fetchRankings]);

    const currentEventDuration = useMemo(() => {
        if (isWorldLink(event.id) && activeChapter !== 'all') {
            const wlInfo = getWlDetail(event.id);
            const specificCh = wlInfo?.chapters?.find(c => String(c.character) === activeChapter);
            if (specificCh?.start_at && (specificCh?.aggregate_at || specificCh?.closed_at)) {
                return calculatePreciseDuration(specificCh.start_at, specificCh.aggregate_at || specificCh.closed_at);
            }
            return wlInfo?.chDavg || 3;
        }
        const evt = allEvents.find(e => e.id === event.id);
        if (evt) return calculatePreciseDuration(evt.start_at, evt.aggregate_at);
        return 1;
    }, [event, allEvents, activeChapter, isWorldLink, getWlDetail]);

    // 排行狀態；換章節不重設分頁
    const view = useRankingView(rankings, currentEventDuration, { renumber: true });
    const { sortOption, isHighlights, chartRankings, competitiveStats } = view;

    // Header Info
    const details = eventDetails[event.id];
    const color = getEventColor(event.id);
    const unitLabel = UNIT_MASTER[details?.unit]?.name || "Unknown";
    const unitLogo = getAssetUrl(details?.unit, 'unit');
    const bannerChar = getChar(details?.banner || "");
    const bannerImg = (details?.banner !== '-') ? getAssetUrl(details?.banner, 'character') : null;
    const eventLogo = getAssetUrl(event.id.toString(), 'event');
    const unitStyle = UNIT_MASTER[details?.unit]?.style || "bg-slate-500 text-white";
    const evtInfo = allEvents.find(e => e.id === event.id);
    const dateRangeStr = evtInfo ? (() => {
        const start = new Date(evtInfo.start_at);
        const end = new Date(evtInfo.aggregate_at);
        const f = (d: Date) => d.toLocaleString(undefined, { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
        return `${f(start)} ~ ${f(end)}`;
    })() : '';

    // World Link Logic
    const isWl = isWorldLink(event.id);
    let worldLinkTabsNode = null;

    if (isWl) {
        const wlInfo = getWlDetail(event.id);
        const chapters = wlInfo?.chorder || [];
        const mappedChapters = chapters.map(charId => ({
            charId,
            status: 'ended' as const
        }));
        
        worldLinkTabsNode = (
            <WorldLinkTabs
                chapters={mappedChapters}
                activeChapter={activeChapter}
                onChapterChange={setActiveChapter}
            />
        );
    }

    const backButton = (
        <button onClick={onBack} className="flex items-center text-cyan-600 dark:text-cyan-400 hover:text-cyan-800 font-bold mb-4 transition-colors">
            <svg className="w-5 h-5 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
            返回列表 (Back)
        </button>
    );

    // 清單沒有這一期，排名也什麼都沒有：不顯示只有 "Unknown" 的空詳情
    const hasNothing = !evtInfo && isAnswered && !isLoading
        && cachedPastRankings.length === 0 && Object.keys(worldLinkChapters).length === 0;
    if (hasNothing) {
        return (
            <div className="animate-fadeIn">
                {backButton}
                <ErrorMessage message={error ?? UI_TEXT.pastEvents.detailFailed} onRetry={onRetry} />
            </div>
        );
    }

    return (
        <div className="animate-fadeIn">
            <div className="mb-6">
                {backButton}
                <div className="flex flex-col lg:flex-row justify-between items-center gap-4 bg-white dark:bg-slate-800/50 p-4 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
                    <div className="flex items-center gap-3 flex-1 overflow-hidden min-w-0">
                        {eventLogo && <img src={eventLogo} alt="Logo" className="h-10 sm:h-12 w-auto object-contain rounded flex-shrink-0" />}
                        <div className="flex flex-col min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                <span className="text-slate-400 font-mono text-xs sm:text-sm whitespace-nowrap">第{event.id}期</span>
                                <span style={{ color: color || 'inherit' }} className="ink font-black text-lg sm:text-xl truncate">{event.name}</span>
                                <div className={`flex items-center gap-1 px-2 py-0.5 rounded-full ${unitStyle} text-[10px] font-bold flex-shrink-0`}>
                                    {unitLogo && <img src={unitLogo} alt="Unit" className="h-3 w-auto" />}
                                    <span>{unitLabel}</span>
                                </div>
                                {details?.banner !== '-' && (
                                    <div className="flex items-center gap-1.5 ml-1">
                                        <span className="ink text-xs font-black" style={{ color: bannerChar?.color || 'inherit' }}>{bannerChar?.name}</span>
                                        {bannerImg && <img src={bannerImg} alt="Banner" className="w-7 h-7 rounded-full border border-slate-200 dark:border-slate-700 object-cover shadow-sm flex-shrink-0" />}
                                    </div>
                                )}
                            </div>
                            {dateRangeStr && <span className="text-[10px] sm:text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">{dateRangeStr}</span>}
                        </div>
                    </div>
                    <div className="flex-shrink-0 w-full lg:w-auto">
                        <StatsDisplay stats={competitiveStats} />
                    </div>
                </div>
            </div>

            {isLoading ? <LoadingSpinner /> : error ? <ErrorMessage message={error} /> : (
                <>
                    {worldLinkTabsNode && <div className="mb-6">{worldLinkTabsNode}</div>}
                    <CollapsibleSection title="圖表分析 (Chart Analysis)" isOpen={view.isChartsOpen} onToggle={view.toggleCharts}>
                        <ChartAnalysis rankings={chartRankings} sortOption={sortOption} isHighlights={isHighlights} eventId={event.id} cards={cards || undefined} aggregateAt={evtInfo?.aggregate_at} />
                    </CollapsibleSection>
                    {/* 過往榜單沒有區間統計與最後上線時間 */}
                    <RankingSection view={view} scoreOnly={true} cardsMap={cards || undefined} />
                </>
            )}
        </div>
    );
};

export default PastEventDetailView;
