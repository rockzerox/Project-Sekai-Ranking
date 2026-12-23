import React, { useState } from 'react';
import TrophyIcon from '../../components/icons/TrophyIcon';
import { CHARACTERS } from '../../config/constants';
import { HIDDEN_VIEWS } from '../../config/navConfig';
import { UI_TEXT } from '../../config/uiText';
import { ViewType } from '../../types';
import SekaiHomeView from './SekaiHomeView';
import { HomeStyle, readHomeStyle, saveHomeStyle } from '../../utils/homeStyle';

interface HomeViewProps {
    setCurrentView: (view: ViewType) => void;
}

interface Feature {
    id: string;
    title: string;
    description: string;
    icon: React.ReactNode;
    charColor: string;
    charId?: string; // 角色 ID
}

interface FeatureSection {
    category: string;
    color: string;
    features: Feature[];
}

const HomeView: React.FC<HomeViewProps> = ({ setCurrentView }) => {
    const [viewStyle, setStyle] = useState<HomeStyle>(readHomeStyle);
    const setViewStyle = (style: HomeStyle) => {
        setStyle(style);
        saveHomeStyle(style);
    };

    const sections: FeatureSection[] = [
        {
            category: "查榜SEKAI",
            color: "#4455DD",
            features: [
                { id: 'live', title: UI_TEXT.home.features.live.title, description: UI_TEXT.home.features.live.desc, charColor: CHARACTERS['1'].color, charId: '1', icon: <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg> },
                { id: 'past', title: UI_TEXT.home.features.past.title, description: UI_TEXT.home.features.past.desc, charColor: CHARACTERS['2'].color, charId: '2', icon: <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg> },
                { id: 'distribution', title: UI_TEXT.home.features.distribution.title, description: UI_TEXT.home.features.distribution.desc, charColor: CHARACTERS['3'].color, charId: '3', icon: <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z" /></svg> }
            ]
        },
        {
            category: "分析SEKAI",
            color: "#88DD44",
            features: [
                { id: 'comparison', title: UI_TEXT.home.features.comparison.title, description: UI_TEXT.home.features.comparison.desc, charColor: CHARACTERS['5'].color, charId: '5', icon: <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M3 18l4-6 4 4 10-10 M3 14l4-6 4 4 10-10" /></svg> },
                { id: 'analysis', title: UI_TEXT.home.features.analysis.title, description: UI_TEXT.home.features.analysis.desc, charColor: CHARACTERS['6'].color, charId: '6', icon: <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 20h16M6 20v-4h3v4M11 20v-8h3v8M16 20v-13h3v13" /></svg> },
                { id: 'trend', title: UI_TEXT.home.features.trend.title, description: UI_TEXT.home.features.trend.desc, charColor: CHARACTERS['7'].color, charId: '7', icon: <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" /></svg> }
            ]
        },
        {
            category: "角色SEKAI",
            color: "#EE1166",
            features: [
                { id: 'worldLink', title: UI_TEXT.home.features.worldLink.title, description: UI_TEXT.home.features.worldLink.desc, charColor: CHARACTERS['9'].color, charId: '9', icon: <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg> },
                { id: 'finaleStats', title: UI_TEXT.home.features.finaleStats.title, description: UI_TEXT.home.features.finaleStats.desc, charColor: CHARACTERS['10'].color, charId: '10', icon: <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24"><circle cx="12" cy="9" r="6" strokeWidth={2} /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 14.2L7 21l5-2.5 5 2.5-2-6.8" /></svg> },
                { id: 'unitAnalysis', title: UI_TEXT.home.features.unitAnalysis.title, description: UI_TEXT.home.features.unitAnalysis.desc, charColor: CHARACTERS['11'].color, charId: '11', icon: <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" /></svg> },
                { id: 'characterAnalysis', title: UI_TEXT.home.features.characterAnalysis.title, description: UI_TEXT.home.features.characterAnalysis.desc, charColor: CHARACTERS['12'].color, charId: '12', icon: <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg> }
            ]
        },
        {
            category: "玩家SEKAI",
            color: "#FF9900",
            features: [
                { id: 'playerAnalysis', title: UI_TEXT.home.features.playerAnalysis.title, description: UI_TEXT.home.features.playerAnalysis.desc, charColor: CHARACTERS['13'].color, charId: '13', icon: <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1m0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" /></svg> },
                { id: 'playerStructure', title: UI_TEXT.home.features.playerStructure.title, description: UI_TEXT.home.features.playerStructure.desc, charColor: CHARACTERS['14'].color, charId: '14', icon: <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" /></svg> },
                { id: 'playerProfile', title: UI_TEXT.home.features.playerProfile.title, description: UI_TEXT.home.features.playerProfile.desc, charColor: CHARACTERS['15'].color, charId: '15', icon: <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 7a2 2 0 012-2h14a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V7z M7 10h2 M7 14h6" /></svg> }
            ]
        },
        {
            category: "工具SEKAI",
            color: "#884499",
            features: [
                { id: 'resourceEstimator', title: UI_TEXT.home.features.resourceEstimator.title, description: UI_TEXT.home.features.resourceEstimator.desc, charColor: CHARACTERS['17'].color, charId: '17', icon: <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 7h6m0 10v-3m-3 3h.01M9 17h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z" /></svg> },
                { id: 'mySekaiMining', title: UI_TEXT.home.features.mySekaiMining.title, description: UI_TEXT.home.features.mySekaiMining.desc, charColor: '#8888CC', charId: '18', icon: <svg className="w-7 h-7" viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="2" stroke="currentColor" strokeWidth="2" fill="none"/><circle cx="9" cy="10" r="1.5" fill="currentColor"/><circle cx="15" cy="10" r="1.5" fill="currentColor"/><path d="M10 15h4" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg> },
                { id: 'eventSongs', title: UI_TEXT.eventSongs.title, description: UI_TEXT.eventSongs.description, charColor: CHARACTERS['20'].color, charId: '20', icon: <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3" /></svg> },
            ]
        }
    ];

    const visibleSections = sections
        .map(section => ({ ...section, features: section.features.filter(f => !HIDDEN_VIEWS.has(f.id as ViewType)) }))
        .filter(section => section.features.length > 0);

    if (viewStyle === 'sekai') {
        return (
            <SekaiHomeView
                setCurrentView={setCurrentView}
                sections={visibleSections}
                setViewStyle={setViewStyle}
            />
        );
    }

    return (
        <div className="w-full animate-fadeIn motion-reduce:animate-none py-6 px-4 max-w-[1800px] mx-auto relative select-none">
            {/* 右上角切回世界互動版 */}
            <div className="absolute top-2 right-4 z-40">
                <button
                    onClick={() => setViewStyle('sekai')}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-white/90 dark:bg-slate-900/90 text-[11px] font-bold text-slate-700 dark:text-slate-300 rounded-full border border-slate-300 dark:border-slate-700/60 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shadow-lg backdrop-blur-md"
                >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364-6.364l-.707.707M6.343 17.657l-.707.707m0-12.728l.707.707m11.314 11.314l.707.707M12 5a7 7 0 100 14 7 7 0 000-14z" /></svg>
                    世界 Select 互動風格
                </button>
            </div>

            <div className="text-center mb-10">
                {/* 標題列：[ICON][站名][ICON] 佈局 */}
                <div className="flex items-center justify-center gap-4 mb-4">
                    <div className="p-2.5 bg-cyan-500/10 rounded-full ring-2 ring-cyan-500/10 transition-transform motion-safe:hover:rotate-12 duration-500">
                        <TrophyIcon className="w-8 h-8 text-cyan-600 dark:text-cyan-400" />
                    </div>
                    
                    <h1 className="text-3xl md:text-4xl font-black text-slate-900 dark:text-white tracking-tight">
                        {UI_TEXT.home.title}
                    </h1>
                    
                    <div className="p-2.5 bg-cyan-500/10 rounded-full ring-2 ring-cyan-500/10 transition-transform motion-safe:hover:-rotate-12 duration-500">
                        <TrophyIcon className="w-8 h-8 text-cyan-600 dark:text-cyan-400" />
                    </div>
                </div>

                <p className="text-sm text-slate-500 dark:text-slate-400 max-w-3xl mx-auto font-bold leading-relaxed px-4">
                    {UI_TEXT.home.description}
                </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-6 xl:gap-8">
                {visibleSections.map((section, sIdx) => (
                    <div key={sIdx} className="space-y-5">
                        <div className="px-4 py-3 rounded-2xl border-2 font-black text-xl uppercase tracking-[0.1em] text-center shadow-lg transition-all" style={{ backgroundColor: `${section.color}15`, color: section.color, borderColor: `${section.color}50` }}><span className="ink">{section.category}</span></div>
                        <div className="space-y-3">
                            {section.features.map((feature) => (
                                <button key={feature.id} onClick={() => setCurrentView(feature.id as ViewType)} className="w-full text-left bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 transition-all duration-300 shadow-sm flex flex-col group hover:shadow-2xl motion-safe:hover:-translate-y-1.5 motion-safe:active:scale-95 min-h-[110px]" onMouseEnter={(e) => e.currentTarget.style.borderColor = `${feature.charColor}80`} onMouseLeave={(e) => e.currentTarget.style.borderColor = ''}>
                                    <div className="flex items-center gap-3 mb-2">
                                        <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800 group-hover:bg-white dark:group-hover:bg-slate-700 transition-colors flex-shrink-0" style={{ color: feature.charColor }}><span className="ink block">{feature.icon}</span></div>
                                        <h3 className="ink text-lg font-black text-slate-800 dark:text-white group-hover:text-cyan-600 dark:group-hover:text-cyan-400 leading-tight" style={{ color: feature.charColor }}>{feature.title}</h3>
                                    </div>
                                    <p className="text-sm text-slate-500 dark:text-slate-400 font-bold leading-relaxed px-1">{feature.description}</p>
                                </button>
                            ))}
                        </div>
                    </div>
                ))}
            </div>
            <div className="mt-16 text-center text-xs text-slate-400 dark:text-slate-500 font-bold">
                <p>{UI_TEXT.common.unofficialLabel} • {UI_TEXT.common.dataBy} <a href="https://hisekai.org" target="_blank" rel="noopener noreferrer" className="text-cyan-500 hover:text-cyan-800 dark:hover:text-cyan-400 transition-colors underline decoration-dotted">Hi Sekai API</a></p>
            </div>
        </div>
    );
};

export default HomeView;
