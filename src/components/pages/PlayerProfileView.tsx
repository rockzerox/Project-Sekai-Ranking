
import React, { useState, useMemo, useRef } from 'react';
import { UserProfileResponse, PastEventApiResponse } from '../../types';
import LoadingSpinner from '../../components/ui/LoadingSpinner';
import ErrorMessage from '../../components/ui/ErrorMessage';
import { CHARACTER_MASTER, UNIT_ORDER, API_BASE_URL, UNIT_MASTER, LAZY_IMG, UNIT_LOGO_SIZE } from '../../config/constants';
import { getAssetUrl, getChar } from '../../utils/gameUtils';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import { fetchJsonWithBigInt } from '../../hooks/useRankings';
import { useEventList } from '../../hooks/useEventList';
import { useConfig } from '../../contexts/ConfigContext';
import { UI_TEXT } from '../../config/uiText';
import { useLatestRequest } from '../../hooks/useLatestRequest';

const difficultyStyles: Record<string, string> = {
  easy: 'text-lime-600 dark:text-lime-400',    
  normal: 'text-blue-600 dark:text-blue-400',  
  hard: 'text-amber-600 dark:text-amber-400',   
  expert: 'text-rose-600 dark:text-rose-500',  
  master: 'text-purple-600 dark:text-purple-400',
  append: 'text-fuchsia-600 dark:text-fuchsia-400'
};

const DIFFICULTIES = ['easy', 'normal', 'hard', 'expert', 'master', 'append'];

const CHAR_TO_UNIT_MAP: Record<string, string> = {
    "1": "1", "2": "1", "3": "1", "4": "1",
    "5": "2", "6": "2", "7": "2", "8": "2",
    "9": "3", "10": "3", "11": "3", "12": "3",
    "13": "4", "14": "4", "15": "4", "16": "4",
    "17": "5", "18": "5", "19": "5", "20": "5",
    "21": "0", "22": "0", "23": "0", "24": "0", "25": "0", "26": "0"
};

const DUMMY_PROFILE: UserProfileResponse = {
    user: { name: '世界的居民', userId: 'XXXXXXXX', rank: 0 },
    totalPower: {
        totalPower: 0,
        basicCardTotalPower: 0,
        areaItemBonus: 0,
        characterRankBonus: 0,
        honorBonus: 0,
        mysekaiFixtureGameCharacterPerformanceBonus: 0,
        mysekaiGateLevelBonus: 0
    },
    userCharacters: [],
    userChallengeLiveSoloStages: [],
    userMusicDifficultyClearCount: []
};

interface HonorRecord {
    eventId: number;
    eventName: string;
    rank: number;
    score: number;
    chapterCharId: number; // -1 for general/total, > 0 for WL chapter
}

// /api/user/:id/rankings 回傳的資料列
interface PlayerRankingRow {
    event_id: number;
    rank: number;
    score: number;
    chapter_char_id: number | null;
}

const fetchPlayerRankings = (userId: string) =>
    fetchJsonWithBigInt<PlayerRankingRow[]>(`${API_BASE_URL}/user/${userId}/rankings`);

const PlayerProfileView: React.FC = () => {
    const { events: allEvents } = useEventList();
    const { eventDetails, wlDetails } = useConfig(); // Structuring wlDetails as well
    const [userIdInput, setUserIdInput] = useState('');
    const [profileData, setProfileData] = useState<UserProfileResponse | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const [isScanning, setIsScanning] = useState(false);
    const [honorRecords, setHonorRecords] = useState<HonorRecord[]>([]);
    const [hasScanned, setHasScanned] = useState(false);
    const [honorPage, setHonorPage] = useState(1);
    
    // Tab 控制：'normal' = 一般活動與綜合排行, 'wlChapter' = WL 個人章節排行
    const [activeHonorTab, setActiveHonorTab] = useState<'normal' | 'wlChapter'>('normal');

    // 排序狀態
    const [sortKey, setSortKey] = useState<'eventId' | 'score'>('eventId');
    const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
    
    // 角色顯示模式
    const [charViewMode, setCharViewMode] = useState<'rank' | 'challenge'>('rank');

    const RECORDS_PER_PAGE = 5;

    const displayData = profileData || DUMMY_PROFILE;

    const beginScan = useLatestRequest();
    // 目前玩家的排名請求，搜尋時送出、掃描時取用；失敗後清掉，下次掃描重送
    const rankingsRequest = useRef<ReturnType<typeof fetchPlayerRankings> | null>(null);

    const handleFetchProfile = async () => {
        const input = userIdInput.trim();
        if (!input || isLoading) return;
        if (!/^\d+$/.test(input)) { setError(UI_TEXT.playerProfile.errorFormat); return; }

        setIsLoading(true); setError(null); setProfileData(null);
        setHasScanned(false); setHonorRecords([]); setHonorPage(1); 
        // 作廢上一位玩家尚未回來的掃描
        beginScan(); setIsScanning(false);

        try {
            // 排名請求失敗不影響個人資料，錯誤在掃描時才顯示
            const rankings = fetchPlayerRankings(input);
            rankingsRequest.current = rankings;
            const [profileResult] = await Promise.allSettled([
                fetchJsonWithBigInt(`${API_BASE_URL}/user/${input}/profile`),
                rankings
            ]);
            
            if (profileResult.status === 'fulfilled' && profileResult.value) {
                setProfileData(profileResult.value);
            } else {
                throw new Error(UI_TEXT.playerProfile.errorFetch);
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : UI_TEXT.playerProfile.errorFetch);
        } finally {
            setIsLoading(false);
        }
    };

    const startHonorScan = async () => {
        if (!profileData || !allEvents.length) return;
        const isLatest = beginScan();
        setIsScanning(true); setHonorRecords([]); setError(null);
        const targetUserId = profileData.user.userId;
        
        try {
            const request = rankingsRequest.current ?? fetchPlayerRankings(targetUserId);
            rankingsRequest.current = request;
            const data = await request;
            if (!isLatest()) return;

            if (data) {
                const results: HonorRecord[] = data.map(row => {
                    const eventInfo = allEvents.find(e => e.id === row.event_id);
                    return {
                        eventId: row.event_id,
                        eventName: eventInfo ? eventInfo.name : `Event ${row.event_id}`,
                        rank: row.rank,
                        score: row.score,
                        chapterCharId: row.chapter_char_id ?? -1
                    };
                });
                setHonorRecords(results);
            }
            setHasScanned(true);
        } catch (err) {
            console.error("Failed to fetch honor records", err);
            // 失敗時保留掃描按鈕，不顯示成「尚無紀錄」
            if (isLatest()) {
                rankingsRequest.current = null;
                setError(UI_TEXT.playerProfile.errorScan);
            }
        } finally {
            if (isLatest()) setIsScanning(false);
        }
    };

    // 先依據選取的 Tab 進行過濾
    const filteredHonors = useMemo(() => {
        return honorRecords.filter(record => 
            activeHonorTab === 'normal' 
                ? record.chapterCharId === -1 
                : record.chapterCharId > 0
        );
    }, [honorRecords, activeHonorTab]);

    // 處理排序後的紀錄 (改為排序過濾後的結果)
    const sortedHonorRecords = useMemo(() => {
        return [...filteredHonors].sort((a, b) => {
            const valA = a[sortKey];
            const valB = b[sortKey];
            if (sortOrder === 'desc') return valB - valA;
            return valA - valB;
        });
    }, [filteredHonors, sortKey, sortOrder]);

    const paginatedHonors = useMemo(() => {
        const start = (honorPage - 1) * RECORDS_PER_PAGE;
        return sortedHonorRecords.slice(start, start + RECORDS_PER_PAGE);
    }, [sortedHonorRecords, honorPage]);

    const totalHonorPages = Math.ceil(filteredHonors.length / RECORDS_PER_PAGE); // 改為依據過濾後的長度

    const toggleSortKey = (key: 'eventId' | 'score') => {
        if (sortKey === key) {
            // 如果點擊相同的 Key，就切換升降冪
            setSortOrder(prev => prev === 'desc' ? 'asc' : 'desc');
        } else {
            // 換 Key 時，預設一律降冪 (期數最新或分數最高)
            setSortKey(key);
            setSortOrder('desc');
        }
        setHonorPage(1);
    };

    const PowerBreakdownItem: React.FC<{ label: string, value: number }> = ({ label, value }) => (
        <div className="flex flex-col bg-slate-50 dark:bg-slate-900/50 p-2 rounded-xl border border-slate-100 dark:border-slate-800 shadow-sm transition-all hover:bg-white dark:hover:bg-slate-800">
            <span className="text-[10px] text-slate-400 dark:text-slate-500 mb-1 font-black uppercase tracking-tighter">{label}</span>
            <span className="font-mono font-black text-sm text-slate-800 dark:text-slate-200">{value.toLocaleString()}</span>
        </div>
    );

    return (
        <div className="w-full animate-fadeIn py-2">
            {/* Header */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-8 gap-4 px-1">
                <div>
                    <h2 className="text-3xl font-bold text-slate-900 dark:text-white mb-2">{UI_TEXT.playerProfile.title}</h2>
                    <p className="text-slate-500 dark:text-slate-400 text-sm font-bold">{UI_TEXT.playerProfile.description}</p>
                </div>
                <div className="flex gap-2 w-full sm:w-auto">
                    <input 
                        type="text" inputMode="numeric" pattern="[0-9]*"
                        value={userIdInput} 
                        onChange={(e) => setUserIdInput(e.target.value.replace(/\D/g, ''))} 
                        onKeyDown={(e) => e.key === 'Enter' && handleFetchProfile()}
                        placeholder={UI_TEXT.playerProfile.inputPlaceholder}
                        className="w-full sm:w-[280px] px-4 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:ring-2 focus:ring-cyan-500 outline-none font-mono font-bold text-sm tracking-widest shadow-inner transition-all" 
                    />
                    <Button onClick={handleFetchProfile} disabled={isLoading || !userIdInput.trim()} variant="gradient" className="px-6 py-2 h-auto text-sm font-black whitespace-nowrap shadow-lg">{UI_TEXT.playerProfile.btnSearch}</Button>
                </div>
            </div>

            {isLoading && <LoadingSpinner />}
            {error && <ErrorMessage message={error} />}

            <div className={`grid grid-cols-1 lg:grid-cols-12 gap-8 items-start transition-opacity duration-500 ${!profileData && !isLoading ? 'opacity-90' : 'opacity-100'}`}>
                
                {/* 左側：基礎資料 & 榮耀里程碑 (5/12) */}
                <div className="lg:col-span-5 flex flex-col gap-6 w-full">
                    <Card className="border-t-4 border-t-cyan-500 overflow-hidden shadow-lg">
                        <div className="flex items-center justify-between gap-4 mb-6 border-b border-slate-100 dark:border-slate-700/50 pb-5">
                            <div className="min-w-0 flex-1">
                                {/* 玩家名稱：套用 clamp 自動縮放 */}
                                <h3 
                                    className="font-black text-slate-900 dark:text-white mb-1 truncate tracking-tight leading-tight"
                                    style={{ fontSize: 'clamp(18px, 4vw, 24px)' }}
                                >
                                    {displayData.user.name}
                                </h3>
                                <div className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-slate-100 dark:bg-slate-800 rounded font-mono text-[10px] font-black text-slate-500 uppercase tracking-tighter">ID: {displayData.user.userId}</div>
                            </div>
                            <div className="flex items-center gap-4 flex-shrink-0">
                                <div className="text-right">
                                    <span className="block text-[9px] text-slate-400 uppercase font-black tracking-widest">Rank</span>
                                    <span className="text-2xl font-black text-slate-800 dark:text-white font-mono">{displayData.user.rank}</span>
                                </div>
                                <div className="w-px h-8 bg-slate-200 dark:bg-slate-700"></div>
                                <div className="text-right">
                                    <span className="block text-[9px] text-slate-400 uppercase font-black tracking-widest">Power</span>
                                    <span className="text-2xl font-black text-emerald-500 dark:text-emerald-400 font-mono">{displayData.totalPower.totalPower.toLocaleString()}</span>
                                </div>
                            </div>
                        </div>
                        <div className="grid grid-cols-3 gap-3">
                            <PowerBreakdownItem label="表現力" value={displayData.totalPower.basicCardTotalPower} />
                            <PowerBreakdownItem label="區域道具" value={displayData.totalPower.areaItemBonus} />
                            <PowerBreakdownItem label="角色等級" value={displayData.totalPower.characterRankBonus} />
                            <PowerBreakdownItem label="稱號加成" value={displayData.totalPower.honorBonus} />
                            <PowerBreakdownItem label="家具加成" value={displayData.totalPower.mysekaiFixtureGameCharacterPerformanceBonus} />
                            <PowerBreakdownItem label="大門加成" value={displayData.totalPower.mysekaiGateLevelBonus} />
                        </div>
                    </Card>

                    {/* 榮耀里程碑 */}
                    <Card title={
                        <div className="flex items-center justify-between w-full text-sm font-black">
                            <div className="flex items-center gap-2">
                                <svg className="w-4 h-4 text-cyan-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
                                {UI_TEXT.playerProfile.sectionGlory}
                            </div>
                            {/* Tab 切換按鈕 */}
                            {hasScanned && (
                                <div className="flex bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[10px] scale-90 sm:scale-95 origin-right">
                                    <button
                                        onClick={(e) => { e.stopPropagation(); setActiveHonorTab('normal'); setHonorPage(1); }}
                                        className={`px-2.5 py-0.5 rounded-md font-black transition-all ${
                                            activeHonorTab === 'normal'
                                                ? 'bg-white dark:bg-slate-600 text-cyan-600 dark:text-white shadow-sm'
                                                : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                                        }`}
                                    >
                                        一般榜
                                    </button>
                                    <button
                                        onClick={(e) => { e.stopPropagation(); setActiveHonorTab('wlChapter'); setHonorPage(1); }}
                                        className={`px-2.5 py-0.5 rounded-md font-black transition-all ${
                                            activeHonorTab === 'wlChapter'
                                                ? 'bg-white dark:bg-slate-600 text-cyan-600 dark:text-white shadow-sm'
                                                : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                                        }`}
                                    >
                                        WL章節榜
                                    </button>
                                </div>
                            )}
                        </div>
                    } className="shadow-md">
                        {!profileData ? (
                            <div className="py-6 text-center px-4 border-2 border-dashed border-slate-100 dark:border-slate-800 rounded-2xl"><p className="text-slate-400 text-[10px] font-black italic uppercase tracking-widest leading-relaxed">{UI_TEXT.playerProfile.gloryPlaceholder}</p></div>
                        ) : !hasScanned && !isScanning ? (
                            <div className="py-4 flex flex-col items-center justify-center">
                                <Button onClick={startHonorScan} variant="primary" className="px-8 py-2 text-xs">{UI_TEXT.playerProfile.btnScan}</Button>
                            </div>
                        ) : isScanning ? (
                            <div className="py-4 flex flex-col items-center">
                                <div className="w-8 h-8 border-4 border-cyan-500 border-t-transparent rounded-full animate-spin mb-3"></div>
                                <p className="text-cyan-600 dark:text-cyan-400 font-black text-sm">{UI_TEXT.playerProfile.processing}</p>
                            </div>
                        ) : filteredHonors.length === 0 ? ( // 改成依據過濾後的長度判斷
                            <div className="py-4 text-center text-slate-400 font-bold text-xs italic">{UI_TEXT.playerProfile.noRecord}</div>
                        ) : (
                            <div className="space-y-4">
                                {/* 排序控制列 */}
                                <div className="flex items-center justify-between px-1">
                                    <div className="flex bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700 scale-95 origin-left">
                                        <button 
                                            onClick={() => toggleSortKey('eventId')}
                                            className={`px-3 py-1 rounded-md text-[10px] font-black transition-all ${sortKey === 'eventId' ? 'bg-white dark:bg-slate-600 text-cyan-600 dark:text-white shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
                                        >
                                            {UI_TEXT.playerProfile.tableHeaders.event}
                                        </button>
                                        <button 
                                            onClick={() => toggleSortKey('score')}
                                            className={`px-3 py-1 rounded-md text-[10px] font-black transition-all ${sortKey === 'score' ? 'bg-white dark:bg-slate-600 text-cyan-600 dark:text-white shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
                                        >
                                            {UI_TEXT.playerProfile.tableHeaders.score}
                                        </button>
                                    </div>
                                    <button 
                                        onClick={() => setSortOrder(prev => prev === 'desc' ? 'asc' : 'desc')}
                                        className="w-7 h-7 flex items-center justify-center bg-slate-100 dark:bg-slate-800 rounded-lg text-cyan-600 dark:text-cyan-400 border border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-700 transition-colors shadow-sm"
                                    >
                                        <span className="text-lg leading-none font-black">{sortOrder === 'desc' ? '▼' : '▲'}</span>
                                    </button>
                                </div>

                                <div className="overflow-hidden border border-slate-200 dark:border-slate-800 rounded-xl">
                                    <table className="w-full text-left text-xs">
                                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                            {paginatedHonors.map((record) => {
                                                const details = eventDetails[record.eventId];
                                                const bannerChar = details ? getChar(details.banner) : null;
                                                const bannerColor = bannerChar?.color || '#94a3b8';
                                                return (
                                                    <tr key={`${record.eventId}-${record.chapterCharId}`} className="hover:bg-slate-50 dark:hover:bg-slate-900/50 transition-colors">
                                                        <td className="px-3 py-3 w-16 md:w-20">
                                                            <div className="flex flex-col justify-center">
                                                                <span className="font-mono font-black text-[10px] md:text-slate-400 whitespace-nowrap" style={{ color: window.innerWidth < 768 ? bannerColor : undefined }}>
                                                                    第 {record.eventId} 期
                                                                </span>
                                                                {/* 手機版 WL 章節小徽章 */}
                                                                {activeHonorTab === 'wlChapter' && (
                                                                    <div className="flex items-center gap-1 mt-0.5 md:hidden">
                                                                        {getAssetUrl(String(record.chapterCharId), 'character') && (
                                                                            <img
                                                                                {...LAZY_IMG}
                                                                                src={getAssetUrl(String(record.chapterCharId), 'character')}
                                                                                alt=""
                                                                                className="w-3.5 h-3.5 rounded-full border border-slate-200 dark:border-slate-700"
                                                                            />
                                                                        )}
                                                                        <span className="font-mono text-[9px] font-black text-slate-500">
                                                                            Ch.{wlDetails[record.eventId]?.chorder ? wlDetails[record.eventId].chorder.indexOf(String(record.chapterCharId)) + 1 : ''}
                                                                        </span>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </td>
                                                        <td className="px-2 py-3 w-20 md:w-24">
                                                            <div className="w-16 h-8 md:w-20 md:h-10 bg-black/10 rounded overflow-hidden flex items-center justify-center">
                                                                <img {...LAZY_IMG} src={getAssetUrl(record.eventId.toString(), 'event')} alt="logo" className="w-full h-full object-contain scale-110" />
                                                            </div>
                                                        </td>
                                                        <td className="px-2 py-3 hidden md:table-cell max-w-[180px] lg:max-w-[260px]">
                                                            {activeHonorTab === 'normal' ? (
                                                                /* 桌機版活動名稱：一般活動單行顯示 */
                                                                <span 
                                                                    className="font-bold whitespace-nowrap overflow-hidden block transition-all leading-normal" 
                                                                    style={{ 
                                                                        color: bannerColor,
                                                                        fontSize: 'clamp(9px, 1vw, 12px)',
                                                                        textOverflow: 'ellipsis'
                                                                    }}
                                                                >
                                                                    {record.eventName}
                                                                </span>
                                                            ) : (
                                                                /* 桌機版活動名稱：WL章節雙行顯示 */
                                                                <div className="flex flex-col gap-1">
                                                                    <span 
                                                                        className="whitespace-nowrap overflow-hidden block transition-all leading-normal text-slate-400 dark:text-slate-500 font-bold" 
                                                                        style={{ 
                                                                            fontSize: '10px',
                                                                            textOverflow: 'ellipsis'
                                                                        }}
                                                                    >
                                                                        {record.eventName}
                                                                    </span>
                                                                    {(() => {
                                                                        const wlInfo = wlDetails[record.eventId];
                                                                        const charIdStr = String(record.chapterCharId);
                                                                        const char = getChar(charIdStr);
                                                                        const chapterOrder = wlInfo?.chorder 
                                                                            ? wlInfo.chorder.indexOf(charIdStr) + 1 
                                                                            : undefined;
                                                                        return char ? (
                                                                            <div 
                                                                                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-black text-white w-fit shadow-sm border border-white/10"
                                                                                style={{ backgroundColor: char.color }}
                                                                            >
                                                                                {getAssetUrl(charIdStr, 'character') && (
                                                                                    <img
                                                                                        {...LAZY_IMG}
                                                                                        src={getAssetUrl(charIdStr, 'character')}
                                                                                        alt=""
                                                                                        className="w-3.5 h-3.5 rounded-full border border-white/20"
                                                                                    />
                                                                                )}
                                                                                {chapterOrder !== undefined && (
                                                                                    <span className="font-mono tracking-tighter opacity-90">
                                                                                        Ch.{chapterOrder}
                                                                                    </span>
                                                                                )}
                                                                                <span>{char.name}</span>
                                                                            </div>
                                                                        ) : null;
                                                                    })()}
                                                                </div>
                                                            )}
                                                        </td>
                                                        <td className="px-2 py-3 w-20 md:w-24">
                                                            {/* 名次顯示：微調桌機版大小 */}
                                                            <span 
                                                                className={`font-black font-mono whitespace-nowrap leading-normal ${record.rank <= 3 ? 'text-yellow-500' : 'text-cyan-600'}`}
                                                                style={{ fontSize: 'clamp(13px, 1.2vw, 15px)' }}
                                                            >
                                                                {UI_TEXT.playerProfile.tableHeaders.rank.replace('{rank}', record.rank.toString())}
                                                            </span>
                                                        </td>
                                                        <td className="px-3 py-3 text-right w-24 md:w-28">
                                                            <span className="font-mono font-black text-[10px] md:text-[12px] text-slate-500 dark:text-slate-400">
                                                                {record.score.toLocaleString()}
                                                            </span>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                                {totalHonorPages > 1 && (
                                    <div className="flex justify-center items-center gap-4 py-0.5">
                                        <button disabled={honorPage === 1} onClick={() => setHonorPage(p => p - 1)} className="p-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 disabled:opacity-20"><svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M15 19l-7-7 7-7" /></svg></button>
                                        <span className="text-[10px] font-black text-slate-500 font-mono">{honorPage} / {totalHonorPages}</span>
                                        <button disabled={honorPage === totalHonorPages} onClick={() => setHonorPage(p => p + 1)} className="p-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 disabled:opacity-20"><svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M9 5l7 7-7 7" /></svg></button>
                                    </div>
                                )}
                            </div>
                        )}
                    </Card>
                </div>

                    {/* 右側：角色等級 & 挑戰STAGE (7/12) */}
                <div className="lg:col-span-7 flex flex-col gap-6 w-full max-w-full">
                    {/* 角色等級 / 挑戰STAGE */}
                    <Card 
                        title={
                            <div 
                                className="flex items-center gap-2 font-black text-slate-800 dark:text-white uppercase tracking-tighter cursor-pointer select-none group"
                                onClick={() => setCharViewMode(prev => prev === 'rank' ? 'challenge' : 'rank')}
                            >
                                <svg className={`w-5 h-5 text-purple-500 transition-transform duration-300 ${charViewMode === 'challenge' ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    {charViewMode === 'rank' ? (
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M14.828 14.828a4 4 0 01-5.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                                    ) : (
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M13 10V3L4 14h7v7l9-11h-7z" />
                                    )}
                                </svg>
                                <span className="group-hover:text-purple-600 dark:group-hover:text-purple-400 transition-colors">
                                    {charViewMode === 'rank' ? UI_TEXT.playerProfile.sectionChars : '挑戰 STAGE'}
                                </span>
                                <svg className="w-4 h-4 text-slate-400 ml-1" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 9l4-4 4 4m0 6l-4 4-4-4" /></svg>
                            </div>
                        }
                        className="flex flex-col shadow-2xl border-t-4 border-t-purple-500"
                    >
                        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-x-4 gap-y-6">
                            {UNIT_ORDER.filter(id => id !== '99').map((unitId) => {
                                const unitInfo = UNIT_MASTER[unitId];
                                const unitChars = Object.values(CHARACTER_MASTER).filter(c => CHAR_TO_UNIT_MAP[c.id] === unitId);
                                return (
                                    <div key={unitId} className="flex flex-col bg-slate-50/50 dark:bg-slate-900/30 p-2 rounded-2xl border border-slate-100 dark:border-slate-800/50">
                                        <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-1.5 mb-2 px-1">
                                            {getAssetUrl(unitId, 'unit') && <img {...LAZY_IMG} {...UNIT_LOGO_SIZE} src={getAssetUrl(unitId, 'unit')} alt="u" className="h-4 w-auto" />}
                                            <span className="text-[10px] font-black uppercase tracking-[0.1em]" style={{ color: unitInfo.color }}>{unitInfo.name}</span>
                                        </div>
                                        <div className="grid grid-cols-2 gap-2">
                                            {unitChars.map((char) => {
                                                let displayValue = 0;
                                                let displayLabel = '';

                                                if (charViewMode === 'rank') {
                                                    const charData = displayData.userCharacters?.find(c => String(c.characterId) === char.id);
                                                    displayValue = charData?.characterRank || 0;
                                                    displayLabel = `Lv.${displayValue}`;
                                                } else {
                                                    const challengeData = displayData.userChallengeLiveSoloStages?.filter(c => String(c.characterId) === char.id) || [];
                                                    if (challengeData.length > 0) {
                                                        displayValue = Math.max(...challengeData.map(c => c.rank));
                                                    }
                                                    displayLabel = `St.${displayValue}`;
                                                }

                                                const imgUrl = getAssetUrl(char.id, 'character');
                                                return (
                                                    <div 
                                                        key={char.id} 
                                                        className="flex items-center gap-2 p-1.5 rounded-xl border transition-all hover:scale-105 shadow-sm min-w-0" 
                                                        style={{ backgroundColor: `${char.color}15`, borderColor: `${char.color}30` }}
                                                    >
                                                        <div className="relative w-9 h-9 flex-shrink-0">
                                                            <img {...LAZY_IMG} src={imgUrl} alt={char.name} className="w-full h-full rounded-full border border-white dark:border-slate-700 object-cover shadow-sm bg-white dark:bg-slate-800" />
                                                        </div>
                                                        <div className="flex flex-col min-w-0 leading-none">
                                                            <div className="text-[11px] font-black truncate tracking-tighter mb-0.5" style={{ color: char.color }}>{char.name}</div>
                                                            <div className="text-sm font-black text-slate-800 dark:text-white font-mono">{displayLabel}</div>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </Card>

                    {/* 歌曲通關數據 */}
                    <Card title={<div className="flex items-center gap-2 text-sm font-black text-slate-600 dark:text-slate-300 uppercase tracking-widest"><svg className="w-4 h-4 text-cyan-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3" /></svg>{UI_TEXT.playerProfile.sectionMusic}</div>} className="shadow-md">
                        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                            {DIFFICULTIES.map((diff) => {
                                const stat = displayData.userMusicDifficultyClearCount?.find(s => s.musicDifficultyType.toLowerCase() === diff);
                                return (
                                    <div key={diff} className="bg-slate-50 dark:bg-slate-900/50 rounded-xl px-3 py-2 border border-slate-100 dark:border-slate-800 flex items-center justify-between shadow-sm">
                                        <div className={`font-black uppercase text-[10px] w-12 tracking-tighter ${difficultyStyles[diff] || 'text-slate-400'}`}>{diff}</div>
                                        <div className="flex-1 flex justify-end gap-3 font-mono">
                                            <div className="flex flex-col items-end"><span className="text-[8px] text-slate-400 font-black leading-none mb-0.5">CLR</span><span className="text-[11px] font-black text-slate-700 dark:text-white leading-none">{stat?.liveClear || 0}</span></div>
                                            <div className="flex flex-col items-end"><span className="text-[8px] text-pink-500 font-black leading-none mb-0.5">FC</span><span className="text-[11px] font-black text-pink-600 dark:text-pink-400 leading-none">{stat?.fullCombo || 0}</span></div>
                                            <div className="flex flex-col items-end"><span className="text-[8px] text-yellow-500 font-black leading-none mb-0.5">AP</span><span className="text-[11px] font-black text-yellow-600 dark:text-yellow-400 leading-none">{stat?.allPerfect || 0}</span></div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </Card>
                </div>
            </div>
        </div>
    );
};

export default PlayerProfileView;
