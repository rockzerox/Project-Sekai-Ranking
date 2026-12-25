
import React, { useState, useEffect, useMemo } from 'react';
import { EventSummary } from '../../types';
import { API_BASE_URL, MS_PER_DAY } from '../../config/constants';
import { calculatePreciseDuration } from '../../utils/timeUtils';
import DashboardTable from '../../components/ui/DashboardTable';
import Select from '../../components/ui/Select';
import EventFilterGroup, { EventFilterState } from '../../components/ui/EventFilterGroup';
import { useConfig } from '../../contexts/ConfigContext';
import { matchesEventFilters } from '../../utils/filterUtils';
import { fetchJsonWithBigInt } from '../../hooks/useRankings';
import { useMobile } from '../../hooks/useMobile';
import { BORDER_OPTIONS, getRankColor, getRankScore, parseRankMetric, RANK_METRIC_OPTIONS, type RankMetric } from '../../utils/rankMetric';
import { UI_TEXT } from '../../config/uiText';
import SegmentedSwitch from '../../components/ui/SegmentedSwitch';
import ErrorMessage from '../../components/ui/ErrorMessage';

interface EventStat {
    eventId: number;
    eventName: string;
    duration: number; 
    startYear: number; // New: 儲存活動年份
    isLive?: boolean;
    remainingDays?: number;
    top1: number;
    top10: number;
    top50: number;
    top100: number;
    borders: Record<number, number>;
}

const RankAnalysisView: React.FC = () => {
    const { eventDetails, getEventColor, isWorldLink } = useConfig();
    const [processedStats, setProcessedStats] = useState<EventStat[]>([]);
    const [isAnalyzing, setIsAnalyzing] = useState(true);
    const [loadFailed, setLoadFailed] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const [selectedBorderRank, setSelectedBorderRank] = useState<number>(1000);
    // 單欄排版時四張表無法並列，改為一張可選全部名次的表
    const isSingleColumn = useMobile(768);
    const [singleMetric, setSingleMetric] = useState<RankMetric>('top100');
    const [displayMode, setDisplayMode] = useState<'total' | 'daily'>('total');
    
    const [filters, setFilters] = useState<EventFilterState>({
        unit: 'all', banner: 'all', type: 'all', storyType: 'all', cardType: 'all', fourStar: 'all', theme: 'all'
    });

    useEffect(() => {
        let alive = true;
        const runAnalysis = async () => {
            try {
                setIsAnalyzing(true);
                setLoadFailed(false);
                const listData: EventSummary[] = await fetchJsonWithBigInt(`${API_BASE_URL}/event/list`);
                if (!alive || !listData) return;
                
                const now = new Date();
                const statsMap = new Map<number, EventStat>();

                // 1. 獲取正在進行中的活動即時數據 (使用大一統 API)
                try {
                    const liveData: any = await fetchJsonWithBigInt(`${API_BASE_URL}/event/live/rankings`);
                    // World Link 的總分不與一般活動並列（與下方歷代資料同一判斷）
                    if (liveData && alive && !isWorldLink(liveData.id)) {
                        const start = new Date(liveData.start_at);
                        const agg = new Date(liveData.aggregate_at);
                        const remainingMs = Math.max(0, agg.getTime() - now.getTime());
                        const isStillActive = remainingMs > 0;
                        const durationEnd = isStillActive ? now : agg;
                        const durationDays = Math.max(0.1, (durationEnd.getTime() - start.getTime()) / MS_PER_DAY);
                        
                        const topRankings = liveData.rankings || [];
                        const top1 = topRankings.find((r: any) => r.rank === 1)?.score || 0;
                        const top10 = topRankings.find((r: any) => r.rank === 10)?.score || 0;
                        const top50 = topRankings.find((r: any) => r.rank === 50)?.score || 0;
                        const top100 = topRankings.find((r: any) => r.rank === 100)?.score || 0;
                        
                        const borderScores: Record<number, number> = {};
                        (liveData.borders || []).forEach((item: any) => { borderScores[item.rank] = item.score; });
                        
                        const liveStat: EventStat = { 
                            eventId: liveData.id, 
                            eventName: liveData.name, 
                            duration: durationDays, 
                            startYear: start.getFullYear(),
                            remainingDays: remainingMs / MS_PER_DAY, 
                            isLive: isStillActive, 
                            top1, top10, top50, top100, 
                            borders: borderScores 
                        };
                        statsMap.set(liveStat.eventId, liveStat);
                    }
                } catch (liveErr) { console.warn("RankAnalysis: Failed to fetch live event", liveErr); }

                // 2. 一次性獲取所有過往活動的統計數據 (極速)
                try {
                    const borderStatsData = await fetchJsonWithBigInt(`${API_BASE_URL}/stats/border-stats`);
                    const statsArray = borderStatsData?.stats || borderStatsData; // 相容解包
                    
                    if (statsArray && Array.isArray(statsArray)) {
                        statsArray.forEach((stat: any) => {
                            // 避免覆蓋正在進行中的活動
                            if (statsMap.has(stat.eventId)) return;
                            
                            const eventInfo = listData.find(e => e.id === stat.eventId);
                            if (eventInfo && !isWorldLink(eventInfo.id)) {
                                const duration = calculatePreciseDuration(eventInfo.start_at, eventInfo.aggregate_at);
                                const startYear = new Date(eventInfo.start_at).getFullYear();
                                statsMap.set(stat.eventId, {
                                    eventId: stat.eventId,
                                    eventName: eventInfo.name,
                                    duration,
                                    startYear,
                                    isLive: false,
                                    top1: stat.top1,
                                    top10: stat.top10,
                                    top50: stat.top50,
                                    top100: stat.top100,
                                    borders: stat.borders || {}
                                });
                            }
                        });
                    }
                } catch (statsErr) { console.error("RankAnalysis: Failed to fetch historical border stats", statsErr); if (alive) setLoadFailed(true); }

                if (alive) {
                    setProcessedStats(Array.from(statsMap.values()));
                    setIsAnalyzing(false);
                }
            } catch (e) { console.error("Analysis failed", e); if (alive) { setLoadFailed(true); setIsAnalyzing(false); } }
        };
        runAnalysis();
        return () => { alive = false; };
    }, [isWorldLink, attempt]); 

    const { top1List, top10List, top100List, borderRankList, singleList } = useMemo(() => {
        const getMetric = (stat: EventStat, rawScore: number) => displayMode === 'total' ? rawScore : Math.ceil(rawScore / Math.max(0.1, stat.duration));
        const filteredStats = processedStats.filter(stat => matchesEventFilters(filters, eventDetails[stat.eventId]));

        const stableSort = (a: EventStat, b: EventStat, valA: number, valB: number) => valA !== valB ? valB - valA : b.eventId - a.eventId;
        
        // Revised Sorting Logic:
        // 1. Separate Live Event (if exists and matches filters)
        // 2. Sort Historical Events
        // 3. Take Top 15 Historical
        // 4. Prepend Live Event
        
        const getRankedList = (getValueFn: (s: EventStat) => number) => {
            const liveEvent = filteredStats.find(s => s.isLive);
            const pastEvents = filteredStats.filter(s => !s.isLive);
            
            const sortedPast = pastEvents
                .filter(s => getValueFn(s) > 0)
                .sort((a, b) => stableSort(a, b, getMetric(a, getValueFn(a)), getMetric(b, getValueFn(b))))
                .slice(0, 15); // Expand to 15
            
            // If live event matches filter (it's in filteredStats), put it at the top
            return liveEvent ? [liveEvent, ...sortedPast] : sortedPast;
        };

        return { 
            top1List: getRankedList(s => s.top1),
            top10List: getRankedList(s => s.top10), 
            top100List: getRankedList(s => s.top100), 
            borderRankList: getRankedList(s => s.borders[selectedBorderRank] || 0),
            singleList: getRankedList(s => getRankScore(s, singleMetric))
        };
    }, [processedStats, selectedBorderRank, singleMetric, displayMode, filters, eventDetails]);

    const getValue = (stat: EventStat, rawScore: number) => displayMode === 'total' ? rawScore : Math.ceil(rawScore / Math.max(0.1, stat.duration));
    
    // Updated Render Row
    const renderEventRow = (stat: EventStat, idx: number, score: number, hasLiveInList: boolean) => {
        // Calculate Rank:
        // If the list has a live event at index 0:
        //   - idx 0 (Live) -> Show "NOW" or Icon
        //   - idx 1 (Past Rank 1) -> Show "1"
        // If the list does NOT have a live event:
        //   - idx 0 (Past Rank 1) -> Show "1"
        const isLiveRow = stat.isLive;
        const historicalRank = hasLiveInList ? idx : idx + 1;
        
        let rankDisplay: React.ReactNode = historicalRank;
        let rankClass = "text-slate-400 dark:text-slate-500";

        if (isLiveRow) {
            rankDisplay = <span className="flex items-center justify-center w-full"><span className="relative flex h-2.5 w-2.5 mr-1"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75"></span><span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-cyan-500"></span></span><span className="text-tiny font-black tracking-wider">NOW</span></span>;
            rankClass = "text-cyan-600 dark:text-cyan-400";
        } else {
            if (historicalRank === 1) rankClass = "text-yellow-500 dark:text-yellow-400 text-lg";
            else if (historicalRank === 2) rankClass = "text-slate-500 dark:text-slate-300 text-lg"; // Silverish
            else if (historicalRank === 3) rankClass = "text-orange-600 dark:text-orange-400 text-lg"; // Bronze
        }

        return (
            <tr key={stat.eventId} className={`border-b border-slate-100 dark:border-slate-700/50 transition-colors ${isLiveRow ? 'bg-cyan-50/50 dark:bg-cyan-900/10 border-b-2 border-b-cyan-500/20' : 'hover:bg-slate-50 dark:hover:bg-slate-700/30'}`}>
                <td className={`px-3 py-2 font-black text-center ${rankClass}`}>{rankDisplay}</td>
                {/* 活動欄吃剩下的寬度，名稱太長就截短，分數欄固定看得到 */}
                <td className="px-3 py-2 w-full max-w-0">
                    <div className="ink font-medium truncate" title={stat.eventName} style={{ color: getEventColor(stat.eventId) || undefined }}>{stat.eventName}</div>
                    <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-1 mt-0.5">
                        <span className="font-mono font-bold text-slate-400">第 {stat.eventId} 期</span>
                        <span className="w-0.5 h-2.5 bg-slate-300 dark:bg-slate-600 rounded-full"></span>
                        {stat.isLive ? (
                            <span className="text-cyan-600 dark:text-cyan-400 font-bold bg-cyan-100 dark:bg-cyan-900/30 px-1.5 py-0.5 rounded text-tiny">剩 {stat.remainingDays?.toFixed(1)} 天</span>
                        ) : (
                            <span className="flex items-center gap-1">
                                {Math.round(stat.duration)} 天 
                                <span className="text-tiny text-slate-400 font-bold">({stat.startYear})</span>
                            </span>
                        )}
                    </div>
                </td>
                <td className="px-3 py-2 text-right whitespace-nowrap font-mono text-slate-700 dark:text-white font-bold">{score.toLocaleString()}</td>
            </tr>
        );
    };

    const modeLabel = displayMode === 'daily' ? UI_TEXT.rankAnalysis.modes.daily : UI_TEXT.rankAnalysis.modes.total;

    return (
        <div className="w-full py-4 animate-fadeIn">
            <div className="mb-6"><div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4 mb-4"><div><h2 className="text-3xl font-bold text-slate-900 dark:text-white mb-2">{UI_TEXT.rankAnalysis.title}</h2><p className="text-slate-500 dark:text-slate-400">{UI_TEXT.rankAnalysis.description}</p></div>
            <div className="flex flex-wrap items-center gap-3"><EventFilterGroup filters={filters} onFilterChange={setFilters} mode="multi" containerClassName="flex flex-wrap gap-2 items-center" />
            <SegmentedSwitch
                label="分數模式"
                size="xl"
                value={displayMode}
                onChange={setDisplayMode}
                options={[
                    { value: 'total', label: UI_TEXT.rankAnalysis.modes.total },
                    { value: 'daily', label: UI_TEXT.rankAnalysis.modes.daily, tone: 'pink' },
                ]}
            /></div></div>
            {isAnalyzing && (
                <div className="bg-white dark:bg-slate-800 rounded-lg p-4 border border-slate-200 dark:border-slate-700 mb-6 flex justify-center items-center shadow-sm">
                    <span className="text-cyan-600 dark:text-cyan-400 font-bold text-sm animate-pulse">正在載入歷史數據...</span>
                </div>
            )}
            </div>
            {loadFailed && !isAnalyzing && <ErrorMessage message={UI_TEXT.rankAnalysis.loadFailed} onRetry={() => setAttempt(n => n + 1)} className="mb-6" />}
            {isSingleColumn ? (
                <DashboardTable
                    className="mb-10"
                    title={`${modeLabel}排行`}
                    headerAction={<Select aria-label="排名指標" value={singleMetric} onChange={(val) => setSingleMetric(parseRankMetric(val))} className="w-32 text-sm font-bold" options={RANK_METRIC_OPTIONS} />}
                    data={singleList}
                    columns={[{ header: '#', className: 'w-14 text-center' }, { header: '活動 (Event)' }, { header: '分數 (Score)', className: 'text-right whitespace-nowrap' }]}
                    renderRow={(s: EventStat, idx: number) => renderEventRow(s, idx, getValue(s, getRankScore(s, singleMetric)), singleList[0]?.isLive ?? false)}
                    color={getRankColor(singleMetric)}
                />
            ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-4 gap-6 mb-10">
                <DashboardTable 
                    title={`Top 1 ${modeLabel}`} 
                    data={top1List} 
                    columns={[{ header: '#', className: 'w-14 text-center' }, { header: '活動 (Event)' }, { header: '分數 (Score)', className: 'text-right whitespace-nowrap' }]} 
                    renderRow={(s: EventStat, idx: number) => renderEventRow(s, idx, getValue(s, s.top1), top1List[0]?.isLive ?? false)} 
                    color="bg-yellow-500" 
                />
                <DashboardTable 
                    title={`Top 10 ${modeLabel}`} 
                    data={top10List} 
                    columns={[{ header: '#', className: 'w-14 text-center' }, { header: '活動 (Event)' }, { header: '分數 (Score)', className: 'text-right whitespace-nowrap' }]} 
                    renderRow={(s: EventStat, idx: number) => renderEventRow(s, idx, getValue(s, s.top10), top10List[0]?.isLive ?? false)} 
                    color="bg-purple-500" 
                />
                <DashboardTable 
                    title={`Top 100 ${modeLabel}`} 
                    data={top100List} 
                    columns={[{ header: '#', className: 'w-14 text-center' }, { header: '活動 (Event)' }, { header: '分數 (Score)', className: 'text-right whitespace-nowrap' }]} 
                    renderRow={(s: EventStat, idx: number) => renderEventRow(s, idx, getValue(s, s.top100), top100List[0]?.isLive ?? false)} 
                    color="bg-cyan-500" 
                />
                <DashboardTable 
                    title={`Top ${selectedBorderRank}`} 
                    headerAction={<Select aria-label="邊界名次" value={selectedBorderRank} onChange={(val) => setSelectedBorderRank(Number(val))} onClick={(e) => e.stopPropagation()} className="text-xs py-1" options={BORDER_OPTIONS.map(rank => ({ value: rank, label: `T${rank}` }))} />} 
                    data={borderRankList} 
                    columns={[{ header: '#', className: 'w-14 text-center' }, { header: '活動 (Event)' }, { header: '分數 (Score)', className: 'text-right whitespace-nowrap' }]} 
                    renderRow={(s: EventStat, idx: number) => renderEventRow(s, idx, getValue(s, s.borders[selectedBorderRank] || 0), borderRankList[0]?.isLive ?? false)} 
                    color="bg-teal-500" 
                />
            </div>
            )}
        </div>
    );
};

export default RankAnalysisView;
