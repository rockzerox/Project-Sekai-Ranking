
import React, { useState, useEffect, useMemo } from 'react';
import { useMobile } from '../../hooks/useMobile';
import { WorldBloomChapter, WorldBloomChapterBorder } from '../../types';
import { CHARACTERS, API_BASE_URL, LAZY_IMG } from '../../config/constants';
import { getAssetUrl } from '../../utils/gameUtils';
import DashboardTable from '../../components/ui/DashboardTable';
import Select from '../../components/ui/Select';
import Tip from '../../components/ui/Tip';
import { fetchJsonWithBigInt } from '../../hooks/useRankings';
import { useConfig } from '../../contexts/ConfigContext';
import { UI_TEXT } from '../../config/uiText';
import { useLatestRequest } from '../../hooks/useLatestRequest';
import { formatWlRoundLabel, getDefaultWlRound, getWlRounds } from '../../utils/wlRounds';
import { BORDER_OPTIONS, getRankColor, getRankScore, parseRankMetric, RANK_METRIC_OPTIONS, type RankMetric } from '../../utils/rankMetric';
import SegmentedSwitch from '../../components/ui/SegmentedSwitch';
import LoadingSpinner from '../../components/ui/LoadingSpinner';
import ErrorMessage from '../../components/ui/ErrorMessage';

interface AggregatedCharStat {
    charName: string;
    charId: string;
    color: string;
    eventId: number;
    top1: number;
    top10: number;
    top100: number;
    borders: Record<number, number>;
    duration: number;
    chapterOrder: number;
}

/** 圖表分數：以萬為單位取一位小數；不足 0.1 萬時顯示原數字 */
const formatWan = (score: number) => score < 500 ? score.toLocaleString() : `${(score / 10000).toFixed(1)}萬`;

/** 圖表每列最右側的分數欄：固定寬度，容得下七個半形字元加「萬」（如 16222.9萬） */
const SCORE_CLASS = 'w-[calc(7ch+1.25em)] flex-shrink-0 text-right whitespace-nowrap font-mono tabular-nums text-xs font-bold text-slate-700 dark:text-slate-200';

/** 提示框裡的角色名：深色下把角色色調亮（index.css 的 .ink-tip），淺色下由 .ink 壓暗 */
const NameTip: React.FC<{ name: string; color: string }> = ({ name, color }) => (
    <span className="ink ink-tip text-xs font-bold" style={{ color, '--tip': color } as React.CSSProperties}>{name}</span>
);

const HorizontalBarChart: React.FC<{
    data: AggregatedCharStat[];
    dataKey: RankMetric;
    displayMode: 'total' | 'daily';
    isMobile?: boolean;
}> = ({ data, dataKey, displayMode, isMobile }) => {
    const getValue = (char: AggregatedCharStat) => {
        const raw = getRankScore(char, dataKey);
        return displayMode === 'daily' ? Math.ceil(raw / char.duration) : raw;
    };
    const sortedData = [...data].sort((a, b) => getValue(b) - getValue(a));
    const maxVal = Math.max(...sortedData.map(d => getValue(d)));
    // Compact sizes for mobile
    const barH   = isMobile ? 'h-5' : 'h-8';
    const imgSz  = isMobile ? 'w-5 h-5' : 'w-8 h-8';
    const gap    = isMobile ? 'gap-1' : 'gap-2';
    // 長條右側留給頭像的空間
    const mr     = isMobile ? 'mr-7'  : 'mr-11';
    return (
        <div className={`flex flex-col ${gap}`}>
            {sortedData.map((char) => {
                const val = getValue(char);
                const percentage = maxVal > 0 ? (val / maxVal) * 100 : 0;
                const charImg = getAssetUrl(char.charId, 'character');
                return (
                    <Tip as="div" key={`${char.eventId}-${char.charId}`} className="flex items-center text-xs sm:text-sm relative" alignStart
                        content={isMobile ? <NameTip name={char.charName} color={char.color} /> : undefined}>
                        <div className="ink hidden sm:block w-24 flex-shrink-0 text-right pr-3 truncate font-bold" style={{ color: char.color }}>{char.charName}</div>
                        <div className={`flex-1 ${mr} ${barH} rounded-r relative flex items-center overflow-visible`}>
                            <div className={`tint h-full rounded-r transition-all duration-500 ease-out flex items-center justify-end px-1`} style={{ width: `${percentage}%`, backgroundColor: char.color, opacity: 0.85 }}></div>
                            {charImg && <img {...LAZY_IMG} src={charImg} alt="" className={`absolute ${imgSz} rounded-full border border-slate-200 dark:border-slate-600 object-cover z-20 transition-all duration-500 ease-out`} style={{ left: `${percentage}%`, marginLeft: '0.35rem' }} />}
                        </div>
                        <div className={SCORE_CLASS}>{formatWan(val)}</div>
                    </Tip>
                );
            })}
        </div>
    );
};

/** 圖表卡片實際呈現的底色：墊在長條與頭像下，讓後方的格線不透出來 */
const CARD_BG = 'bg-white dark:bg-[#10182a]';

/** 刻度間距：取最接近 raw 的整齊數 */
const niceStep = (raw: number) => {
    const magnitude = 10 ** Math.floor(Math.log10(raw));
    return [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map(m => m * magnitude).reduce((a, b) => Math.abs(b - raw) < Math.abs(a - raw) ? b : a);
};

const RankShape: React.FC<{ rank: number; color: string }> = ({ rank, color }) => {
    const classes = "w-3 h-3 drop-shadow-md hover:scale-150 transition-transform cursor-help";
    const stroke = "#fff";
    switch (rank) {
        case 200: return <svg viewBox="0 0 10 10" className={classes}><circle cx="5" cy="5" r="4" fill={color} stroke={stroke} strokeWidth="1" /></svg>;
        case 300: return <svg viewBox="0 0 10 10" className={classes}><rect x="2" y="2" width="6" height="6" fill={color} stroke={stroke} strokeWidth="1" /></svg>;
        case 400: return <svg viewBox="0 0 10 10" className={classes}><polygon points="5,1 9,8 1,8" fill={color} stroke={stroke} strokeWidth="1" /></svg>;
        case 500: return <svg viewBox="0 0 10 10" className={classes}><polygon points="5,1 9,5 5,9 1,5" fill={color} stroke={stroke} strokeWidth="1" /></svg>;
        case 1000: return <svg viewBox="0 0 10 10" className={classes}><polygon points="5,1 6.3,3.5 9,3.9 7,5.7 7.5,8.5 5,7.2 2.5,8.5 3,5.7 1,3.9 3.7,3.5" fill={color} stroke={stroke} strokeWidth="1" /></svg>;
        case 2000: return <svg viewBox="0 0 10 10" className={classes}><path d="M2.5 1 L7.5 1 L10 5 L7.5 9 L2.5 9 L0 5 Z" fill={color} stroke={stroke} strokeWidth="1" /></svg>;
        case 5000: return <svg viewBox="0 0 10 10" className={classes}><polygon points="1,1 9,1 5,9" fill={color} stroke={stroke} strokeWidth="1" /></svg>;
        case 10000: return <svg viewBox="0 0 10 10" className={classes}><path d="M2 2 L8 8 M8 2 L2 8" stroke={color} strokeWidth="2.5" /></svg>;
        default: return <div className="w-2 h-2 rounded-full bg-white" />;
    }
};

const GlobalScoreChart: React.FC<{
    data: AggregatedCharStat[];
    displayMode: 'total' | 'daily';
    globalBase: 'T100' | 'T500';
    isMobile?: boolean;
}> = ({ data, displayMode, globalBase, isMobile }) => {
    const getVal = (char: AggregatedCharStat, raw: number) => displayMode === 'daily' ? Math.ceil(raw / char.duration) : raw;
    const getBaseValue = (char: AggregatedCharStat) => globalBase === 'T100' ? getVal(char, char.top100) : getVal(char, char.borders[500] || 0);
    const sortedData = [...data].sort((a, b) => getBaseValue(b) - getBaseValue(a));
    const highest = Math.max(...data.map(d => getBaseValue(d)));
    const globalMax = highest * 1.05;
    // X 軸刻度：0 起到最高分為止，約分四段
    const step = niceStep(highest / 4);
    const ticks = highest > 0 ? Array.from({ length: Math.floor(highest / step) + 1 }, (_, i) => i * step) : [];
    const scatterRanks = globalBase === 'T100' ? [200, 300, 400, 500, 1000] : [1000, 2000, 5000, 10000];
    // Compact sizes for mobile
    const barH   = isMobile ? 'h-5' : 'h-8';
    const imgSz  = isMobile ? 'w-5 h-5' : 'w-8 h-8';
    const gap    = isMobile ? 'gap-1' : 'gap-3';
    // 長條右側留給頭像的空間
    const mr     = isMobile ? 'mr-7'  : 'mr-11';
    return (
        <div className={`flex flex-col ${gap}`}>
            <div className="flex flex-wrap justify-end items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-300 mb-1 pl-2">
                <div className="flex items-center gap-1"><div className="w-6 h-3 bg-slate-300/50 dark:bg-slate-500/30 border border-slate-400 dark:border-slate-500 rounded-sm"></div><span className={isMobile ? 'text-tiny' : ''}>{globalBase}</span></div>
                {scatterRanks.map(rank => (<div key={rank} className="flex items-center gap-0.5" title={`Rank ${rank}`}><RankShape rank={rank} color="#71717a" /><span className={`font-mono ${isMobile ? 'text-mini' : ''}`}>T{rank}</span></div>))}
            </div>
            <div className={`relative isolate flex flex-col ${gap} ${ticks.length ? 'py-6' : ''}`}>
            {/* 刻度與格線墊在資料後面；欄位配置和資料列相同，位置才會和分數一致 */}
            {ticks.length > 0 && (
                <div aria-hidden="true" className="absolute inset-0 -z-10 flex pointer-events-none">
                    <div className="hidden sm:block w-24 flex-shrink-0"></div>
                    <div className={`flex-1 ${mr} relative border-l border-transparent`}>
                        {ticks.map(tick => {
                            const label = tick === 0 ? '0' : `${tick / 10000}萬`;
                            const text = 'absolute -translate-x-1/2 whitespace-nowrap font-mono text-tiny leading-4 text-slate-600 dark:text-slate-300';
                            const mark = 'absolute h-1 w-px bg-slate-400 dark:bg-slate-500';
                            // 0 的線與長條左側的零線重合
                            const edge = tick === 0 ? '-ml-px' : '';
                            return (
                                <div key={tick} data-tick={tick} className="absolute inset-y-0" style={{ left: `${(tick / globalMax) * 100}%` }}>
                                    <span className={`${text} top-0`}>{label}</span>
                                    <div className={`${mark} ${edge} top-4`}></div>
                                    <div className={`absolute top-5 bottom-5 w-px bg-slate-200 dark:bg-slate-700/70 ${edge}`}></div>
                                    <div className={`${mark} ${edge} bottom-4`}></div>
                                    <span className={`${text} bottom-0`}>{label}</span>
                                </div>
                            );
                        })}
                    </div>
                    <div className={SCORE_CLASS}></div>
                </div>
            )}
            {sortedData.map((char) => {
                const val = getBaseValue(char);
                const barWidth = (val / globalMax) * 100;
                const charImg = getAssetUrl(char.charId, 'character');
                return (
                    <Tip as="div" key={`${char.eventId}-${char.charId}`} className="flex items-center text-xs sm:text-sm relative" alignStart
                        content={isMobile ? <NameTip name={char.charName} color={char.color} /> : undefined}>
                        <div className="ink hidden sm:block w-24 flex-shrink-0 text-right pr-3 truncate font-bold" style={{ color: char.color }}>{char.charName}</div>
                        <div className={`flex-1 ${mr} ${barH} rounded-r relative border-l border-slate-300 dark:border-slate-700 overflow-visible`}>
                            <div className={`absolute top-0 left-0 h-full rounded-r transition-all duration-500 ease-out ${CARD_BG}`} style={{ width: `${barWidth}%` }}></div>
                            <div className="tint absolute top-0 left-0 h-full rounded-r transition-all duration-500 ease-out" style={{ width: `${barWidth}%`, backgroundColor: char.color, opacity: 0.4 }}></div>
                            {scatterRanks.map(rank => {
                                const rawScore = char.borders[rank] || 0;
                                if (rawScore === 0) return null;
                                const score = getVal(char, rawScore);
                                const pos = (score / globalMax) * 100;
                                return (<div key={rank} className="absolute top-1/2 -translate-y-1/2 transform -translate-x-1/2 z-10" style={{ left: `${pos}%` }} title={`Top ${rank}: ${score.toLocaleString()}`}><RankShape rank={rank} color={char.color} /></div>);
                            })}
                            {charImg && <img {...LAZY_IMG} src={charImg} alt="" className={`absolute top-0 ${imgSz} ${CARD_BG} rounded-full border border-slate-200 dark:border-slate-600 object-cover z-20 transition-all duration-500 ease-out`} style={{ left: `${barWidth}%`, marginLeft: '0.35rem' }} />}
                        </div>
                        <div className={SCORE_CLASS}>{formatWan(val)}</div>
                    </Tip>
                );
            })}
            </div>
        </div>
    );
};

const WorldLinkView: React.FC = () => {
    const { wlDetails, getWlIdsByRound, getWlDetail, isLoading: isConfigLoading, eventListFailed, retryEventList } = useConfig();
    const isMobile = useMobile();
    // 單欄排版時四張表無法並列，改為一張可選全部名次的表
    const isSingleColumn = useMobile(768);
    // null = 尚未取得統計資料
    const [wlStats, setWlStats] = useState<any[] | null>(null);
    const [statsFailed, setStatsFailed] = useState(false);
    const [statsAttempt, setStatsAttempt] = useState(0);
    
    // View States
    // null = 使用者尚未選擇，跟著預設輪次
    const [selectedRound, setSelectedRound] = useState<number | null>(null);
    const [contentMode, setContentMode] = useState<'chart' | 'table'>('chart');
    const [chartViewMode, setChartViewMode] = useState<'activity' | 'global'>('activity');
    const [displayMode, setDisplayMode] = useState<'total' | 'daily'>('total');
    const [chartMetric, setChartMetric] = useState<RankMetric>('top1');
    const [singleMetric, setSingleMetric] = useState<RankMetric>('top100');
    const [selectedBorderRank, setSelectedBorderRank] = useState<number>(1000);
    const [globalBase, setGlobalBase] = useState<'T100' | 'T500'>('T100');

    const beginRequest = useLatestRequest();

    // 一次取得所有輪次的 WL 章節統計，切換輪次不再重新請求
    useEffect(() => {
        const isLatest = beginRequest();
        const fetchData = async () => {
            setStatsFailed(false);
            setWlStats(null);
            try {
                const borderStatsData = await fetchJsonWithBigInt(`${API_BASE_URL}/stats/border-stats`);
                if (isLatest()) setWlStats(borderStatsData?.wlStats || []);
            } catch (e) {
                console.error("WorldLink Analysis Error:", e);
                if (isLatest()) { setWlStats([]); setStatsFailed(true); }
            }
        };
        fetchData();
    }, [beginRequest, statsAttempt]);

    const isAnalyzing = wlStats === null || isConfigLoading;
    const roundOptions = useMemo(
        () => getWlRounds(wlDetails).map(round => ({ value: round, label: formatWlRoundLabel(round) })),
        [wlDetails]
    );
    // 統計到齊前不決定預設輪次，避免先顯示一輪再跳到另一輪
    const currentRound = selectedRound
        ?? (isAnalyzing ? undefined : getDefaultWlRound(wlDetails, wlStats.map(s => s.eventId)));

    const aggregatedData = useMemo(() => {
        if (currentRound === undefined) return [];
        const targetIds = getWlIdsByRound(currentRound);
        const tempStats: AggregatedCharStat[] = [];

        // 只篩選目前輪次 (currentRound) 的活動
        (wlStats || []).filter((s: any) => targetIds.includes(s.eventId)).forEach((stat: any) => {
            const eventId = stat.eventId;
            const charId = String(stat.chapterCharId);
            const wlDetail = getWlDetail(eventId);
            const chapterIds = wlDetail?.chorder || [];
            const duration = wlDetail?.chDavg || 3;
            const orderIdx = chapterIds.indexOf(charId);
            const charInfo = CHARACTERS[charId];

            if (charInfo && orderIdx !== -1 && charId !== '0') {
                tempStats.push({
                    charName: charInfo.name,
                    charId: charInfo.id,
                    color: charInfo.color,
                    eventId,
                    top1: stat.top1,
                    top10: stat.top10,
                    top100: stat.top100,
                    borders: stat.borders || {},
                    duration,
                    chapterOrder: orderIdx + 1
                });
            }
        });

        // 照 eventId 和 chapterOrder 排序
        return tempStats.sort((a, b) => a.eventId !== b.eventId ? a.eventId - b.eventId : a.chapterOrder - b.chapterOrder);
    }, [wlStats, currentRound, getWlIdsByRound, getWlDetail]);

    const getValue = (stat: AggregatedCharStat, raw: number) => displayMode === 'daily' ? Math.ceil(raw / stat.duration) : raw;
    const getSortedList = (metric: RankMetric) => [...aggregatedData].sort((a, b) => getValue(b, getRankScore(b, metric)) - getValue(a, getRankScore(a, metric)));

    const renderRow = (stat: AggregatedCharStat, idx: number, value: number) => (
        <tr key={`${stat.eventId}-${stat.charId}`} className="border-b border-slate-100 dark:border-slate-700/50 hover:bg-slate-50 dark:hover:bg-slate-700/30 transition-colors">
            <td className={`px-3 py-2 font-bold ${idx < 3 ? 'text-yellow-500 dark:text-yellow-400' : 'text-slate-400 dark:text-slate-500'}`}>{idx + 1}</td>
            <td className="px-3 py-2"><div className="flex items-center gap-2"><div className="w-2 h-8 rounded-sm flex-shrink-0" style={{ backgroundColor: stat.color }}></div><div className="min-w-0"><div className="ink font-bold truncate" title={stat.charName} style={{ color: stat.color }}>{stat.charName}</div><div className="text-tiny text-slate-500 font-mono flex items-center gap-1"><span>Event #{stat.eventId}</span><span className="bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 px-1 rounded text-mini font-bold">Ch.{stat.chapterOrder}</span></div></div></div></td>
            <td className="px-3 py-2 text-right font-mono text-slate-700 dark:text-white font-medium">{value.toLocaleString()}</td>
        </tr>
    );

    return (
        <div className="w-full animate-fadeIn py-4">
             <div className="mb-6">
                <div className="mb-4">
                    <h2 className="text-3xl font-bold text-slate-900 dark:text-white mb-2">{UI_TEXT.worldLink.title}</h2>
                    <p className="text-slate-500 dark:text-slate-400">{UI_TEXT.worldLink.description}</p>
                </div>

                {/* Control Dashboard */}
                <div className="bg-white dark:bg-slate-800 p-3 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm flex flex-col md:flex-row gap-4 items-center justify-between">
                    
                    {/* Left: Data Settings */}
                    <div className="flex flex-wrap gap-3 items-center w-full md:w-auto">
                        <Select 
                            label="活動輪次 (Round)"
                            options={roundOptions}
                            value={currentRound ?? ''}
                            placeholder={currentRound === undefined && !eventListFailed ? '載入中...' : undefined}
                            onChange={(val) => setSelectedRound(Number(val))}
                            className="w-full sm:w-48 text-sm font-bold"
                            containerClassName="w-full sm:w-auto"
                        />
                        
                        <div className="flex flex-col w-full sm:w-auto">
                            <span className="text-tiny font-bold text-slate-500 dark:text-slate-400 mb-1 ml-1">分數模式</span>
                            <SegmentedSwitch
                                label="分數模式"
                                size="lg"
                                className="w-full sm:w-auto"
                                buttonClassName="flex-1 sm:flex-none"
                                value={displayMode}
                                onChange={setDisplayMode}
                                options={[{ value: 'total', label: '總分' }, { value: 'daily', label: '日均', tone: 'pink' }]}
                            />
                        </div>
                    </div>

                    {/* Right: View Mode Toggle */}
                    <SegmentedSwitch
                        label="檢視方式"
                        size="xl"
                        variant="raised"
                        className="w-full md:w-auto"
                        buttonClassName="flex-1 md:flex-none md:px-6"
                        value={contentMode}
                        onChange={setContentMode}
                        options={[
                            { value: 'chart', label: <><svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>圖表分析</> },
                            { value: 'table', label: <><svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M3 14h18m-9-4v8m-7-4h14M2 20.535V3.465C2 2.656 2.656 2 3.465 2h17.07C21.344 2 22 2.656 22 3.465v17.07c0 .809-.656 1.465-1.465 1.465H3.465C2.656 22 2 21.344 2 20.535z" /></svg>排行榜</>, tone: 'emerald' },
                        ]}
                    />
                </div>
            </div>

            {eventListFailed ? (
                <ErrorMessage message={UI_TEXT.common.listFailed} onRetry={retryEventList} />
            ) : isAnalyzing ? (
                <div className="bg-white dark:bg-slate-800 rounded-lg p-8 border border-slate-200 dark:border-slate-700 relative overflow-hidden shadow-sm flex flex-col items-center justify-center">
                    <LoadingSpinner stacked className="" label="正在同步跨期數據..." labelClassName="text-cyan-600 dark:text-cyan-400 font-bold text-sm animate-pulse" />
                </div>
            ) : statsFailed ? (
                <ErrorMessage message={UI_TEXT.worldLink.statsFailed} onRetry={() => setStatsAttempt(n => n + 1)} />
            ) : aggregatedData.length === 0 ? (
                <p className="py-20 text-center text-slate-500 dark:text-slate-400">{UI_TEXT.worldLink.empty}</p>
            ) : (
                <div className="min-h-[400px]">
                    {contentMode === 'chart' ? (
                        <div className="animate-fadeIn bg-white dark:bg-slate-800/50 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 lg:p-6 shadow-lg">
                            <div className="mb-6 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 border-b border-slate-100 dark:border-slate-700/50 pb-4">
                                <SegmentedSwitch
                                    label="圖表範圍"
                                    size="lg"
                                    value={chartViewMode}
                                    onChange={setChartViewMode}
                                    options={[
                                        { value: 'activity', label: UI_TEXT.worldLink.modes.activity },
                                        { value: 'global', label: UI_TEXT.worldLink.modes.global, tone: 'purple' },
                                    ]}
                                />
                                
                                {chartViewMode === 'activity' && (
                                    <Select 
                                        value={typeof chartMetric === 'string' ? chartMetric : chartMetric.toString()} 
                                        onChange={(val) => setChartMetric(parseRankMetric(val))} 
                                        className="text-xs w-40" 
                                        aria-label="排名指標"
                                        options={RANK_METRIC_OPTIONS} 
                                    />
                                )}

                                {chartViewMode === 'global' && (
                                    <SegmentedSwitch
                                        label="比較基準"
                                        value={globalBase}
                                        onChange={setGlobalBase}
                                        options={[
                                            { value: 'T100', label: 'T100 起', tone: 'purple' },
                                            { value: 'T500', label: 'T500 起', tone: 'purple' },
                                        ]}
                                    />
                                )}
                            </div>
                            
                            {chartViewMode === 'activity' ? <HorizontalBarChart data={aggregatedData} dataKey={chartMetric} displayMode={displayMode} isMobile={isMobile} /> : <GlobalScoreChart data={aggregatedData} displayMode={displayMode} globalBase={globalBase} isMobile={isMobile} />}
                        </div>
                    ) : isSingleColumn ? (
                        <DashboardTable
                            className="animate-fadeIn"
                            title={`${displayMode === 'daily' ? '日均' : '總分'}排行`}
                            headerAction={<Select aria-label="排名指標" value={singleMetric} onChange={(val) => setSingleMetric(parseRankMetric(val))} className="w-32 text-sm font-bold" options={RANK_METRIC_OPTIONS} />}
                            data={getSortedList(singleMetric)}
                            columns={[{ header: '#', className: 'w-10' }, { header: '角色' }, { header: '分數', className: 'text-right' }]}
                            renderRow={(d, idx) => renderRow(d, idx, getValue(d, getRankScore(d, singleMetric)))}
                            color={getRankColor(singleMetric)}
                        />
                    ) : (
                        <div className="animate-fadeIn grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
                            <DashboardTable title={`Top 1 ${displayMode === 'daily' ? '(日均)' : ''}`} data={getSortedList('top1')} columns={[{ header: '#', className: 'w-10' }, { header: '角色' }, { header: '分數', className: 'text-right' }]} renderRow={(d, idx) => renderRow(d, idx, getValue(d, d.top1))} color="bg-yellow-500" />
                            <DashboardTable title={`Top 10 ${displayMode === 'daily' ? '(日均)' : ''}`} data={getSortedList('top10')} columns={[{ header: '#', className: 'w-10' }, { header: '角色' }, { header: '分數', className: 'text-right' }]} renderRow={(d, idx) => renderRow(d, idx, getValue(d, d.top10))} color="bg-purple-500" />
                            <DashboardTable title={`Top 100 ${displayMode === 'daily' ? '(日均)' : ''}`} data={getSortedList('top100')} columns={[{ header: '#', className: 'w-10' }, { header: '角色' }, { header: '分數', className: 'text-right' }]} renderRow={(d, idx) => renderRow(d, idx, getValue(d, d.top100))} color="bg-cyan-500" />
                            <DashboardTable title={`T${selectedBorderRank} ${displayMode === 'daily' ? '(日均)' : ''}`} headerAction={<Select aria-label="邊界名次" value={selectedBorderRank} onChange={(val) => setSelectedBorderRank(Number(val))} className="text-xs" options={BORDER_OPTIONS.map(r => ({ value: r, label: `T${r}` }))} />} data={getSortedList(selectedBorderRank)} columns={[{ header: '#', className: 'w-10' }, { header: '角色' }, { header: '分數', className: 'text-right' }]} renderRow={(d, idx) => renderRow(d, idx, getValue(d, d.borders[selectedBorderRank] || 0))} color="bg-teal-500" />
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

export default WorldLinkView;
