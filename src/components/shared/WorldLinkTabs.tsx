import React from 'react';
import { CHARACTERS } from '../../config/constants';
import { getAssetUrl } from '../../utils/gameUtils';
import { WlChapterStatus } from '../../utils/timeUtils';

export interface WorldLinkChapterTab {
    charId: string;
    status?: WlChapterStatus;
    startAt?: string;
    chapterOrder?: number;
}

interface WorldLinkTabsProps {
    chapters: WorldLinkChapterTab[];
    activeChapter: string;
    onChapterChange: (charId: string) => void;
}

const WorldLinkTabs: React.FC<WorldLinkTabsProps> = ({
    chapters,
    activeChapter,
    onChapterChange
}) => {
    // 捲動容器會裁掉超出的可點範圍：手機上下各留 10px，再用負外距抵銷
    return (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar max-sm:py-[10px] max-sm:-my-[10px]">
            {/* 總榜 tab */}
            <button
                onClick={(e) => { e.stopPropagation(); onChapterChange('all'); }}
                className={`hit-44 max-sm:min-w-[44px] px-3 py-1 text-xs font-bold rounded-full transition-all whitespace-nowrap border flex-shrink-0 ${
                    activeChapter === 'all'
                        ? 'bg-slate-700 text-white border-transparent shadow-md'
                        : 'bg-transparent text-slate-600 dark:text-slate-400 border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
            >
                總榜<span className="hidden sm:inline"> (Total)</span>
            </button>

            {chapters.map((ct) => {
                const isActive    = activeChapter === ct.charId;
                const char        = CHARACTERS[ct.charId];
                const isDisabled  = ct.status === 'not_started' || ct.status === 'warming';
                const canClick    = !isDisabled;

                let tooltip = '';
                if (ct.status === 'not_started' && ct.startAt) {
                    tooltip = `${new Date(ct.startAt).toLocaleString('zh-TW', {
                        month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit'
                    })} 開始`;
                } else if (ct.status === 'warming') {
                    tooltip = '資料尚未就緒，請稍後';
                }

                return (
                    <div key={ct.charId} className="relative group/tab flex-shrink-0">
                        <button
                            disabled={!canClick}
                            onClick={(e) => { e.stopPropagation(); if (canClick) onChapterChange(ct.charId); }}
                            className={`hit-44 max-sm:min-w-[44px] max-sm:justify-center flex items-center gap-1.5 px-2 py-1 text-xs font-bold rounded-full transition-all whitespace-nowrap border ${
                                isDisabled
                                    ? 'cursor-not-allowed bg-transparent border-dashed text-[#64748b] border-slate-400 dark:border-solid dark:opacity-30 dark:grayscale dark:text-slate-400 dark:border-slate-600'
                                    : isActive
                                        ? 'shade text-white border-transparent shadow-md'
                                        : 'bg-transparent text-slate-600 dark:text-slate-400 border-slate-300 dark:border-slate-600 hover:opacity-80'
                            }`}
                            style={{ 
                                backgroundColor: isActive ? (char?.color || '#999') : 'transparent',
                                borderColor: isActive ? 'transparent' : undefined
                            }}
                        >
                            {getAssetUrl(ct.charId, 'character') && (
                                <img
                                    src={getAssetUrl(ct.charId, 'character')}
                                    alt=""
                                    className={`w-4 h-4 rounded-full border border-white/30 ${isDisabled ? 'opacity-40 grayscale dark:opacity-100' : ''}`}
                                />
                            )}
                            {ct.chapterOrder !== undefined && (
                                <span className={`text-tiny font-mono tracking-tighter -mr-0.5 ${isDisabled ? 'dark:opacity-90' : 'opacity-90'}`}>
                                    Ch.{ct.chapterOrder}
                                </span>
                            )}
                            <span className={ct.charId === '0' ? '' : 'hidden sm:inline'}>{char?.name || ct.charId}</span>
                        </button>

                        {tooltip && (
                            <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5
                                bg-slate-900/95 text-white text-tiny px-2 py-1 rounded whitespace-nowrap
                                pointer-events-none opacity-0 group-hover/tab:opacity-100 transition-opacity z-50">
                                {tooltip}
                            </div>
                        )}
                    </div>
                );
            })}
        </div>
    );
};

export default WorldLinkTabs;
