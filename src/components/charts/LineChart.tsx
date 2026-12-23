import React, { useMemo, useState, useEffect, useLayoutEffect, useRef } from 'react';
import { getAssetUrl } from '../../utils/gameUtils';
import { CardsMap } from '../../types';
import { PortalTooltip, TooltipHandle } from '../ui/PortalTooltip';
import { selectChartPoints } from '../../utils/rankingUtils';
import { useChartTouch } from '../../hooks/useChartTouch';

interface ChartData {
  label: string;
  value: number;
  rank?: number;
  isHighlighted?: boolean;
  pointColor?: string;
  year?: number;
  captainCharacterId?: number;
}

type ChartVariant = 'live' | 'trend' | 'highlights' | 'default';

// 淺色底取較深的色階，深色底除 cyan 外取較亮的色階
const LINE_COLORS: Record<string, string> = {
  cyan: 'stroke-cyan-600 dark:stroke-cyan-500',
  teal: 'stroke-teal-600 dark:stroke-teal-400',
  indigo: 'stroke-indigo-500 dark:stroke-indigo-400',
  purple: 'stroke-purple-600 dark:stroke-purple-400',
};

// X 軸刻度的估計字寬與最小間隔（px）
const TICK_CHAR_WIDTH = 7.2;
const TICK_GAP = 4;

/** 依序保留不會和前一個保留者重疊的刻度；尚未量到寬度時全部保留 */
function spaceTicks<T>(ticks: T[], width: number, percent: (tick: T) => number, labelWidth: (tick: T) => number): T[] {
  if (!width) return ticks;
  const kept: T[] = [];
  for (const tick of ticks) {
      const last = kept[kept.length - 1];
      if (!last || Math.abs(percent(tick) - percent(last)) / 100 * width >= (labelWidth(tick) + labelWidth(last)) / 2 + TICK_GAP) kept.push(tick);
  }
  return kept;
}

const formatRankTick = (rank: number) => rank >= 1000 ? `${rank / 1000}k` : String(rank);

interface LineChartProps {
  data: ChartData[];
  variant?: ChartVariant;
  lineColor?: string;
  valueFormatter?: (value: number) => string;
  yAxisFormatter?: (value: number) => string;
  xAxisLabel?: string;
  yAxisLabel?: string;
  meanValue?: number;
  medianValue?: number;
  safeThreshold?: number; 
  safeRankCutoff?: number; 
  giveUpThreshold?: number; 
  giveUpRankCutoff?: number; 
  cardsMap?: CardsMap;
  historicalLine?: { score: number; color?: string; label?: string };
}

const LineChart: React.FC<LineChartProps> = ({ 
  data, 
  variant = 'default',
  lineColor = 'cyan', 
  valueFormatter = (v) => v.toLocaleString(),
  yAxisFormatter,
  xAxisLabel = 'Rank',
  yAxisLabel = 'Value',
  meanValue,
  medianValue,
  safeThreshold,
  safeRankCutoff,
  giveUpThreshold,
  giveUpRankCutoff,
  historicalLine
}) => {
  const axisFormatter = yAxisFormatter || valueFormatter;
  const [isMobile, setIsMobile] = useState(false);
  const tooltipRef = useRef<TooltipHandle>(null);
  // 觸控或鍵盤選到的點（滑鼠靠熱區的 hover 樣式）
  const [selected, setSelected] = useState<number | null>(null);
  // X 軸實際寬度，用來避免刻度重疊
  const [xAxis, setXAxis] = useState<HTMLDivElement | null>(null);
  const [xAxisWidth, setXAxisWidth] = useState(0);

  useLayoutEffect(() => {
    if (!xAxis) return;
    const observer = new ResizeObserver(() => setXAxisWidth(xAxis.clientWidth));
    setXAxisWidth(xAxis.clientWidth);
    observer.observe(xAxis);
    return () => observer.disconnect();
  }, [xAxis]);

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 640);
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  const sortedData = useMemo(() => selectChartPoints(data, variant), [data, variant]);

  const hasEnoughData = sortedData && sortedData.length >= 2;

  const hasFiltering = useMemo(() => {
      if (!hasEnoughData) return false;
      return sortedData.some(d => d.isHighlighted === false);
  }, [sortedData, hasEnoughData]);

  const isTrend = variant === 'trend';
  const isHighlights = variant === 'highlights';
  const containerHeightClass = isTrend ? "h-64 md:h-[500px]" : "h-48 md:h-64";

  const chartMetrics = useMemo(() => {
      if (!hasEnoughData) return null;
      
      const maxScore = Math.max(...sortedData.map(d => d.value));
      const minScore = Math.min(...sortedData.map(d => d.value));
      
      const yDomainMin = Math.max(0, minScore - (maxScore - minScore) * 0.05);
      const yDomainMax = maxScore + (maxScore - minScore) * 0.1;
      // 全部同值時給 4 的範圍，五條刻度才是不重複的整數
      const yRange = yDomainMax - yDomainMin || 4;

      const minRank = sortedData[0].rank || 1;
      const maxRank = sortedData[sortedData.length - 1].rank || sortedData.length;

      // 資料座標 → 百分比；折線、滑鼠熱區、標記與刻度共用
      const getXPercent = (rank: number) => {
          if (isHighlights) {
              // T100–T1000 與 T1000–T10000 各佔一半寬度
              const clamp = (ratio: number) => Math.max(0, Math.min(1, ratio));
              return rank <= 1000
                  ? clamp((rank - 100) / 900) * 50
                  : 50 + clamp((rank - 1000) / 9000) * 50;
          }
          const range = maxRank - minRank;
          return range === 0 ? 50 : ((rank - minRank) / range) * 100;
      };
      const getYPercent = (score: number) => 100 - ((score - yDomainMin) / yRange) * 100;

      return { yDomainMin, yDomainMax, yRange, minRank, maxRank, getXPercent, getYPercent };
  }, [sortedData, hasEnoughData, isHighlights]);

  const points = useMemo(() => {
      if (!chartMetrics) return [];
      const { getXPercent, getYPercent } = chartMetrics;

      return sortedData.map(d => ({
          x: getXPercent(d.rank || 0),
          y: getYPercent(d.value),
          ...d
      }));
  }, [sortedData, chartMetrics]);

  const pathD = useMemo(() => {
      if (!chartMetrics || points.length === 0) return "";
      const { getXPercent, getYPercent } = chartMetrics;

      if (isHighlights) {
          let path = "";
          for (let i = 0; i < sortedData.length - 1; i++) {
              const p1 = sortedData[i];
              const p2 = sortedData[i+1];
              if (i === 0) path += `M ${getXPercent(p1.rank!)} ${getYPercent(p1.value)}`;
              const steps = 30; 
              for (let j = 1; j <= steps; j++) {
                  const t_linear = j / steps; 
                  const t_curved = (1 - Math.cos(t_linear * Math.PI)) / 2;
                  const currentRank = p1.rank! + (p2.rank! - p1.rank!) * t_linear;
                  let interpolatedScore;
                  if (p1.value <= 0 || p2.value <= 0) {
                       interpolatedScore = p1.value + (p2.value - p1.value) * t_curved;
                  } else {
                       const lnY1 = Math.log(p1.value);
                       const lnY2 = Math.log(p2.value);
                       const lnY = lnY1 + (lnY2 - lnY1) * t_curved;
                       interpolatedScore = Math.exp(lnY);
                  }
                  path += ` L ${getXPercent(currentRank)} ${getYPercent(interpolatedScore)}`;
              }
          }
          return path;
      } else {
          return points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
      }
  }, [sortedData, isHighlights, points, chartMetrics]);

  const renderTooltipContent = (point: (typeof points)[number]) => {
      const eventLogoUrl = isTrend ? getAssetUrl(point.rank?.toString(), 'event') : undefined;
      return (
            <div className={`flex flex-col gap-1 ${isMobile ? 'w-[180px]' : 'w-56'}`}>
                <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-700/50 pb-1 mb-0.5">
                    <span className="text-tiny font-mono text-cyan-700 dark:text-cyan-400 font-black">
                        {isTrend ? `第 ${point.rank} 期` : `Rank ${point.rank}`}
                    </span>
                </div>
                
                <div className={`flex ${isTrend ? 'flex-col' : 'flex-row'} items-center gap-2 py-1`}>
                    {(() => {
                        if (eventLogoUrl) {
                            return (
                                <img src={eventLogoUrl} alt="event logo" className="w-2/3 h-auto object-contain rounded-sm bg-slate-100 dark:bg-white/5" onError={(e) => e.currentTarget.style.display = 'none'} />
                            );
                        }
                        const charId = point.captainCharacterId;
                        return charId ? (
                            <img src={getAssetUrl(charId.toString(), 'character')} alt="captain" className="w-8 h-8 rounded-full border border-slate-300 dark:border-slate-600 object-cover" />
                        ) : null;
                    })()}
                    <div className={`ink font-bold text-xs leading-tight ${isTrend ? 'text-center w-full' : 'truncate'}`} style={{ color: point.pointColor || 'inherit' }}>
                        {point.label.replace(/^#\d+\s/, '')}
                    </div>
                </div>
                
                <div className="flex justify-between items-center bg-slate-100 dark:bg-black/30 px-2 py-1 rounded border border-slate-200 dark:border-white/5">
                    <span className="text-mini text-slate-600 dark:text-slate-400 font-bold uppercase">分數</span>
                    <span className="text-xs font-mono font-black text-slate-900 dark:text-white">
                        {valueFormatter(point.value)}
                    </span>
                </div>
            </div>
      );
  };

  const clearSelected = () => { setSelected(null); tooltipRef.current?.hide(); };
  const touchHandlers = useChartTouch(points.map(p => p.x), (index, plot) => {
      const point = points[index];
      const rect = plot.getBoundingClientRect();
      tooltipRef.current?.show(rect.left + (rect.width * point.x) / 100, rect.top + (rect.height * point.y) / 100,
          renderTooltipContent(point), { trigger: plot, onHide: () => setSelected(null) });
      setSelected(index);
  }, clearSelected);

  if (!hasEnoughData || !chartMetrics) {
    return <p className="text-slate-500 dark:text-slate-400 text-center py-10">Not enough data to draw a chart.</p>;
  }

  const { yDomainMin, yDomainMax, yRange, minRank, maxRank, getXPercent, getYPercent } = chartMetrics;

  const yGridLines = [0, 0.25, 0.5, 0.75, 1].map(ratio => {
      const val = yDomainMin + (yRange * ratio);
      const y = 100 - (ratio * 100);
      return { y, label: axisFormatter(val) };
  });

  let xGridRanks: number[] = [];
  const yearTicks: { x: number, year: number }[] = [];
  
  if (isTrend) {
      for (let i = minRank; i <= maxRank; i++) {
          if (i % 9 === 0) xGridRanks.push(i);
      }
      let lastYear = -1;
      sortedData.forEach(d => {
          if (d.year && d.year !== lastYear) {
              yearTicks.push({ x: getXPercent(d.rank || 0), year: d.year });
              lastYear = d.year;
          }
      });
  } else if (isHighlights) {
      xGridRanks = [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000, 2000, 3000, 4000, 5000, 6000, 7000, 8000, 9000, 10000];
      if (isMobile) xGridRanks = [100, 500, 1000, 5000, 10000];
  } else {
      xGridRanks = [1, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
  }
  
  xGridRanks = xGridRanks.filter(r => r <= maxRank && r >= minRank);
  xGridRanks = Array.from(new Set(xGridRanks)).sort((a, b) => a - b);
  if (isMobile && isHighlights) xGridRanks = xGridRanks.filter(rank => [100, 1000, 10000].includes(rank));
  const rankTicks = spaceTicks(xGridRanks, xAxisWidth, getXPercent, rank => formatRankTick(rank).length * TICK_CHAR_WIDTH);
  // 年份由新到舊挑，太擠時留下涵蓋較多活動的後一年
  const shownYears = spaceTicks([...yearTicks].reverse(), xAxisWidth, tick => tick.x, () => 4 * TICK_CHAR_WIDTH + 5);

  // 判斷線條是否在顯示範圍內
  const isSafeLineVisible = safeThreshold !== undefined && safeThreshold >= yDomainMin && safeThreshold <= yDomainMax;
  const isGiveUpLineVisible = giveUpThreshold !== undefined && giveUpThreshold >= yDomainMin && giveUpThreshold <= yDomainMax;
  const isHistoricalLineVisible = historicalLine !== undefined && historicalLine.score >= yDomainMin && historicalLine.score <= yDomainMax;

  return (
    <div className="bg-white dark:bg-slate-900/70 p-4 pb-12 rounded-lg w-full border border-slate-200 dark:border-slate-800">
      {/* Y 軸欄寬跟著最長的標籤 */}
      <div className={`${containerHeightClass} w-full grid grid-cols-[auto_minmax(0,1fr)] grid-rows-[100%] transition-all duration-300`}>
            <div className="min-w-[4.5rem] sm:min-w-[3rem] md:min-w-[4rem] h-full flex flex-col justify-between text-tiny md:text-xs text-slate-600 dark:text-slate-500 font-mono pt-2 pb-4 pointer-events-none">
                 {yGridLines.slice().reverse().map((grid, i) => (
                     <span key={i} className="whitespace-nowrap text-right pr-1 sm:pr-2 -mt-2">{grid.label}</span>
                 ))}
            </div>

            <div className="relative">
            <div className="absolute -top-3 left-0 whitespace-nowrap text-tiny md:text-sm text-cyan-700 dark:text-cyan-400 font-bold uppercase tracking-wider">
                {yAxisLabel}
            </div>

            <div
                className="absolute left-0 right-4 top-0 bottom-6 touch-pan-y touch-pinch-zoom select-none"
                tabIndex={0}
                role="group"
                aria-label={`${yAxisLabel} 圖表，左右鍵查看各點`}
                {...touchHandlers}
            >
                <svg viewBox="0 0 100 100" className="w-full h-full overflow-visible" preserveAspectRatio="none">
                    {/* 安全區渲染 */}
                    {isSafeLineVisible && safeThreshold !== undefined && safeRankCutoff !== undefined && (
                        <rect x="0" y="0" width={getXPercent(safeRankCutoff)} height={100} fill="rgba(16, 185, 129, 0.2)" className="transition-all duration-500" />
                    )}

                    {/* 死心區渲染 - 修改點：增加 isGiveUpLineVisible 判斷 */}
                    {isGiveUpLineVisible && giveUpThreshold !== undefined && giveUpRankCutoff !== undefined && (
                        <rect x={getXPercent(giveUpRankCutoff)} y="0" width={100 - getXPercent(giveUpRankCutoff)} height={100} fill="rgba(244, 63, 94, 0.2)" className="transition-all duration-500" />
                    )}

                    {yGridLines.map((grid, i) => (
                        <line key={`h-${i}`} x1="0" y1={grid.y} x2="100" y2={grid.y} className="stroke-slate-200 dark:stroke-slate-600" strokeWidth="0.5" vectorEffect="non-scaling-stroke" strokeOpacity="0.6" />
                    ))}

                    {isHighlights && (
                        <line x1="50" y1="0" x2="50" y2="100" stroke="#94a3b8" strokeWidth="1" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" opacity="0.5" />
                    )}
                    
                    <path d={pathD} fill="none" strokeWidth={isTrend ? 1.5 : 2} vectorEffect="non-scaling-stroke" strokeOpacity={hasFiltering ? 0.4 : 1} className={`drop-shadow-sm transition-all duration-300 ${hasFiltering ? 'stroke-slate-400' : LINE_COLORS[lineColor] ?? LINE_COLORS.cyan}`} strokeDasharray="none" />

                    {meanValue !== undefined && (
                        <line x1="0" y1={getYPercent(meanValue)} x2="100" y2={getYPercent(meanValue)} stroke="#a855f7" strokeWidth="1.5" strokeDasharray="5 3" vectorEffect="non-scaling-stroke" />
                    )}

                    {medianValue !== undefined && (
                        <line x1="0" y1={getYPercent(medianValue)} x2="100" y2={getYPercent(medianValue)} stroke="#f59e0b" strokeWidth="1.5" strokeDasharray="3 2" vectorEffect="non-scaling-stroke" />
                    )}

                    {/* 安全線顯示 */}
                    {isSafeLineVisible && safeThreshold !== undefined && (
                        <line x1="0" y1={getYPercent(safeThreshold)} x2="100" y2={getYPercent(safeThreshold)} stroke="#10b981" strokeWidth="1" strokeDasharray="4 2" strokeOpacity="0.7" vectorEffect="non-scaling-stroke" />
                    )}

                    {/* 死心線顯示 - 修改點：增加 isGiveUpLineVisible 判斷 */}
                    {isGiveUpLineVisible && giveUpThreshold !== undefined && (
                        <line x1="0" y1={getYPercent(giveUpThreshold)} x2="100" y2={getYPercent(giveUpThreshold)} stroke="#f43f5e" strokeWidth="1" strokeDasharray="4 2" strokeOpacity="0.7" vectorEffect="non-scaling-stroke" />
                    )}

                    {/* 歷史線顯示 */}
                    {isHistoricalLineVisible && historicalLine !== undefined && (
                        <line 
                            x1="0" y1={getYPercent(historicalLine.score)} 
                            x2="100" y2={getYPercent(historicalLine.score)} 
                            stroke={historicalLine.color || "#94a3b8"} 
                            strokeWidth="1.5" 
                            strokeDasharray="6 4" 
                            strokeOpacity="0.85" 
                            vectorEffect="non-scaling-stroke" 
                        />
                    )}
                </svg>

                {hasFiltering && points.map((point, index) => {
                    if (!point.isHighlighted) return null;
                    return (
                        <div key={`dot-${index}`} className="absolute w-1.5 h-1.5 rounded-full -ml-[3px] -mt-[3px] shadow-sm pointer-events-none z-10 border border-white/20" style={{ left: `${point.x}%`, top: `${point.y}%`, backgroundColor: point.pointColor || "#06b6d4" }} />
                    );
                })}

                {selected !== null && points[selected] && (
                    <div className="absolute w-3 h-3 -ml-[6px] -mt-[6px] rounded-full border-2 border-cyan-600 dark:border-cyan-400 bg-white dark:bg-slate-900 pointer-events-none z-10" style={{ left: `${points[selected].x}%`, top: `${points[selected].y}%` }} />
                )}

                {points.map((point, index) => {
                    return (
                        <div 
                            key={`hit-${index}`} 
                            className="absolute w-4 h-4 -ml-[8px] -mt-[8px] rounded-full cursor-pointer z-20 hover:bg-slate-900/10 dark:hover:bg-white/10" 
                            style={{ left: `${point.x}%`, top: `${point.y}%` }}
                            onPointerEnter={(e) => { if (e.pointerType === 'mouse') tooltipRef.current?.show(e.clientX, e.clientY, renderTooltipContent(point), { trigger: e.currentTarget }); }}
                            onPointerMove={(e) => { if (e.pointerType === 'mouse') tooltipRef.current?.show(e.clientX, e.clientY, renderTooltipContent(point), { trigger: e.currentTarget }); }}
                            onPointerLeave={(e) => { if (e.pointerType === 'mouse') tooltipRef.current?.hide(); }}
                        />
                    );
                })}
            </div>

            <div ref={setXAxis} className="absolute left-0 right-4 bottom-0 h-6 overflow-visible">
                 {rankTicks.map(rank => (
                     <div key={`xl-${rank}`} data-x-tick className="absolute top-1 transform -translate-x-1/2 text-tiny md:text-xs text-slate-600 dark:text-slate-500 font-mono" style={{ left: `${getXPercent(rank)}%` }}>
                         {formatRankTick(rank)}
                     </div>
                 ))}

                 {shownYears.map(tick => (
                     <div key={`year-${tick.year}`} data-x-year className="absolute top-5 transform -translate-x-1/2 text-tiny md:text-xs text-slate-600 dark:text-slate-400 font-bold border-l border-slate-300 dark:border-slate-700 pl-1" style={{ left: `${tick.x}%` }}>
                         {tick.year}
                     </div>
                 ))}
            </div>

             <div className="absolute bottom-0 right-4 text-tiny md:text-sm text-slate-600 dark:text-slate-400 font-bold uppercase tracking-wider transform translate-y-full mt-1">
                {xAxisLabel}
            </div>
            </div>
      </div>
      
      {/* \u5efa\u8b70\u6a6a\u5411\u89c0\u770b\u63d0\u793a \u2014 \u5df2\u4fdd\u7559\u4ee3\u78bc\u4f46\u66ab\u505c\u986f\u793a\uff08\u624b\u6a5f\u7248\u9010\u6b65\u4f18\u5316\u5f8c\u5df2\u4e0d\u9700\u8981\uff09 */}
      {false && isMobile && (
          <div className="mt-4 p-2 bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 text-xs text-center rounded border border-amber-200 dark:border-amber-800">
              建議橫向觀看以獲得最佳體驗 (Landscape mode recommended)
          </div>
      )}
      <PortalTooltip ref={tooltipRef} />
    </div>
  );
};

export default React.memo(LineChart);