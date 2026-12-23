import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence, PanInfo } from 'framer-motion';
import SongCard, { SongCardProps } from './SongCard';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { ASSET_BASE_URL, LAZY_IMG } from '../../config/constants';

interface SongCarouselProps {
    songs: SongCardProps[];
}

const SongCarousel: React.FC<SongCarouselProps> = ({ songs }) => {
    const [activeIndex, setActiveIndex] = useState(0);

    // Reset index if songs change drastically
    useEffect(() => {
        if (activeIndex >= songs.length) {
            setTimeout(() => setActiveIndex(0), 0);
        }
    }, [songs.length, activeIndex]);

    const handleNext = useCallback(() => {
        setActiveIndex((prev) => (prev + 1) % songs.length);
    }, [songs.length]);

    const handlePrev = useCallback(() => {
        setActiveIndex((prev) => (prev - 1 + songs.length) % songs.length);
    }, [songs.length]);

    // Keyboard navigation
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            // 打字、選單或對話框開著時，方向鍵是它們的
            if ((e.target as Element).closest('input, select, textarea') || document.querySelector('[role="dialog"]')) return;
            if (e.key === 'ArrowLeft') handlePrev();
            if (e.key === 'ArrowRight') handleNext();
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [handleNext, handlePrev]);

    const onPanEnd = (event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
        const threshold = 50;
        if (info.offset.x > threshold) {
            handlePrev();
        } else if (info.offset.x < -threshold) {
            handleNext();
        }
    };

    if (songs.length === 0) return <div className="text-center py-20 text-slate-500 text-xl font-medium">沒有符合條件的曲目</div>;

    // Determine how many neighbors to show based on total songs
    // We want up to 3 neighbors on each side, but no duplicates
    const maxNeighbors = Math.min(3, Math.floor((songs.length - 1) / 2));
    const offsets = [];
    for (let i = -maxNeighbors; i <= maxNeighbors; i++) {
        offsets.push(i);
    }

    const getStyle = (offset: number) => {
        const absOffset = Math.abs(offset);
        const isCenter = offset === 0;
        
        // Z-index: Center is highest
        const zIndex = 50 - absOffset * 10;
        
        // Opacity
        const opacity = 1 - absOffset * 0.2;
        
        // Scale
        const scale = isCenter ? 1 : 1 - absOffset * 0.15;
        
        // X Position
        // Center: 0
        // Neighbors need to be spaced out
        // We use a non-linear spacing to create depth or just linear
        // Let's use linear for simplicity but wider for the first step to clear the center card
        let x = 0;
        if (offset !== 0) {
            const direction = offset > 0 ? 1 : -1;
            const baseSpacing = 550; // Distance from center to first neighbor
            const stepSpacing = 220; // Distance between neighbors
            
            x = direction * (baseSpacing + (absOffset - 1) * stepSpacing);
        }

        return { zIndex, opacity, scale, x };
    };

    // Helper to get song cover for previews
    const getSongCover = (index: number) => {
        const song = songs[index];
        if (!song) return '';
        return `${ASSET_BASE_URL}/songs/${song.songId.padStart(3, '0')}.webp`;
    };

    const prevIndex = (activeIndex - 1 + songs.length) % songs.length;
    const nextIndex = (activeIndex + 1) % songs.length;

    return (
        <motion.div 
            className="relative isolate w-full h-[calc(100vh-10rem)] supports-[height:100dvh]:h-[calc(100dvh-10rem)] min-h-[420px] max-h-[750px] md:!h-[750px] flex justify-center items-center overflow-hidden bg-slate-100 dark:bg-slate-900 rounded-3xl md:rounded-[3rem] border-4 md:border-8 border-slate-200 dark:border-slate-800 shadow-2xl ring-1 ring-white/10 group touch-pan-y"
            onPanEnd={onPanEnd}
        >
            {/* Speaker Mesh Texture Background */}
            <div className="absolute inset-0 opacity-30 pointer-events-none bg-slate-200 dark:bg-[#1e293b]" 
                 style={{ 
                     backgroundImage: 'radial-gradient(#000 15%, transparent 16%), radial-gradient(#000 15%, transparent 16%)', 
                     backgroundSize: '6px 6px', 
                     backgroundPosition: '0 0, 3px 3px'
                 }} 
            />
            
            {/* Decorative Screws */}
            <div className="absolute top-6 left-6 w-4 h-4 rounded-full bg-slate-300 dark:bg-slate-700 shadow-inner border border-slate-400 dark:border-slate-600 flex items-center justify-center z-20">
                <div className="w-2 h-0.5 bg-slate-500 dark:bg-slate-900 rotate-45"></div>
                <div className="w-2 h-0.5 bg-slate-500 dark:bg-slate-900 -rotate-45 absolute"></div>
            </div>
            <div className="absolute top-6 right-6 w-4 h-4 rounded-full bg-slate-300 dark:bg-slate-700 shadow-inner border border-slate-400 dark:border-slate-600 flex items-center justify-center z-20">
                <div className="w-2 h-0.5 bg-slate-500 dark:bg-slate-900 rotate-45"></div>
                <div className="w-2 h-0.5 bg-slate-500 dark:bg-slate-900 -rotate-45 absolute"></div>
            </div>
            <div className="absolute bottom-6 left-6 w-4 h-4 rounded-full bg-slate-300 dark:bg-slate-700 shadow-inner border border-slate-400 dark:border-slate-600 flex items-center justify-center z-20">
                <div className="w-2 h-0.5 bg-slate-500 dark:bg-slate-900 rotate-45"></div>
                <div className="w-2 h-0.5 bg-slate-500 dark:bg-slate-900 -rotate-45 absolute"></div>
            </div>
            <div className="absolute bottom-6 right-6 w-4 h-4 rounded-full bg-slate-300 dark:bg-slate-700 shadow-inner border border-slate-400 dark:border-slate-600 flex items-center justify-center z-20">
                <div className="w-2 h-0.5 bg-slate-500 dark:bg-slate-900 rotate-45"></div>
                <div className="w-2 h-0.5 bg-slate-500 dark:bg-slate-900 -rotate-45 absolute"></div>
            </div>

            {/* Mobile Top Navigation Previews */}
            <div className="absolute top-12 left-0 right-0 flex justify-between px-8 md:hidden z-30">
                {/* Prev Preview */}
                <button 
                    type="button"
                    aria-label="上一首"
                    onClick={(e) => { e.stopPropagation(); handlePrev(); }}
                    className="flex flex-col items-center gap-1 cursor-pointer dark:opacity-70 dark:hover:opacity-100 transition-opacity"
                >
                    <div className="w-16 h-16 rounded-lg border-2 border-slate-300 dark:border-slate-600 overflow-hidden shadow-lg bg-white dark:bg-slate-800">
                        <img 
                            {...LAZY_IMG} 
                            src={getSongCover(prevIndex)} 
                            alt="" 
                            className="w-full h-full object-cover"
                            onError={(e) => e.currentTarget.style.display = 'none'}
                        />
                    </div>
                    <span className="text-tiny text-slate-600 dark:text-slate-400 font-bold uppercase tracking-wider">PREV</span>
                </button>

                {/* Next Preview */}
                <button 
                    type="button"
                    aria-label="下一首"
                    onClick={(e) => { e.stopPropagation(); handleNext(); }}
                    className="flex flex-col items-center gap-1 cursor-pointer dark:opacity-70 dark:hover:opacity-100 transition-opacity"
                >
                    <div className="w-16 h-16 rounded-lg border-2 border-slate-300 dark:border-slate-600 overflow-hidden shadow-lg bg-white dark:bg-slate-800">
                        <img 
                            {...LAZY_IMG} 
                            src={getSongCover(nextIndex)} 
                            alt="" 
                            className="w-full h-full object-cover"
                            onError={(e) => e.currentTarget.style.display = 'none'}
                        />
                    </div>
                    <span className="text-tiny text-slate-600 dark:text-slate-400 font-bold uppercase tracking-wider">NEXT</span>
                </button>
            </div>

            {/* Items：手機上避開上方的預覽與下方的頁碼 */}
            <div className="absolute inset-x-0 top-36 bottom-12 md:inset-0 flex justify-center items-center z-10">
                <AnimatePresence initial={false} mode="popLayout">
                    {offsets.map((offset) => {
                        const safeIndex = ((activeIndex + offset) % songs.length + songs.length) % songs.length;
                        const song = songs[safeIndex];
                        const style = getStyle(offset);
                        const isCenter = offset === 0;

                        if (!song) return null;

                        // 旁邊看得到的卡片是「切到這首」的按鈕，裡面的連結要等它到中間才能操作
                        const selectable = !isCenter && style.opacity > 0;
                        const select = () => { if (offset > 0) handleNext(); else handlePrev(); };

                        return (
                            <motion.div
                                key={song.songId} // Key by songId for smooth sliding
                                layout
                                initial={{ 
                                    x: style.x + (offset > 0 ? 100 : -100), 
                                    opacity: 0, 
                                    scale: style.scale * 0.8 
                                }}
                                animate={{
                                    x: style.x,
                                    scale: style.scale,
                                    opacity: style.opacity,
                                    zIndex: style.zIndex,
                                }}
                                exit={{ 
                                    opacity: 0,
                                    scale: 0.5,
                                    transition: { duration: 0.2 }
                                }}
                                transition={{ 
                                    type: "spring", 
                                    stiffness: 300, 
                                    damping: 30,
                                    mass: 1
                                }}
                                className="absolute flex justify-center items-center cursor-pointer"
                                style={{
                                    width: isCenter ? 900 : 300,
                                    height: isCenter ? 550 : 300,
                                    // 不超過視窗與輪播本身
                                    maxWidth: 'min(90vw, calc(100% - 8px))',
                                    maxHeight: '100%',
                                }}
                                onClick={() => { if (!isCenter) select(); }}
                                role={selectable ? 'button' : undefined}
                                tabIndex={selectable ? 0 : undefined}
                                aria-label={selectable ? `切到 ${song.title}` : undefined}
                                onKeyDown={(e) => {
                                    if (!selectable || (e.key !== 'Enter' && e.key !== ' ')) return;
                                    e.preventDefault();
                                    select();
                                }}
                            >
                                <div className="w-full h-full" {...(isCenter ? {} : { inert: '' })}>
                                <SongCard 
                                    {...song} 
                                    variant={isCenter ? 'full' : 'compact'} 
                                    isActive={isCenter}
                                />
                                </div>
                            </motion.div>
                        );
                    })}
                </AnimatePresence>
            </div>

            {/* Controls */}
            <button 
                onClick={(e) => { e.stopPropagation(); handlePrev(); }}
                className="hidden md:block absolute left-4 md:left-8 top-1/2 -translate-y-1/2 p-4 bg-white/80 dark:bg-slate-800/80 rounded-full shadow-lg hover:bg-white dark:hover:bg-slate-700 transition-all hover:scale-110 z-[60] backdrop-blur-sm border border-slate-200 dark:border-slate-700 group ring-1 ring-white/10"
                aria-label="上一首"
            >
                <ChevronLeft className="w-8 h-8 text-slate-700 dark:text-slate-200 group-hover:text-cyan-700 dark:group-hover:text-cyan-400 transition-colors" />
            </button>
            <button 
                onClick={(e) => { e.stopPropagation(); handleNext(); }}
                className="hidden md:block absolute right-4 md:right-8 top-1/2 -translate-y-1/2 p-4 bg-white/80 dark:bg-slate-800/80 rounded-full shadow-lg hover:bg-white dark:hover:bg-slate-700 transition-all hover:scale-110 z-[60] backdrop-blur-sm border border-slate-200 dark:border-slate-700 group ring-1 ring-white/10"
                aria-label="下一首"
            >
                <ChevronRight className="w-8 h-8 text-slate-700 dark:text-slate-200 group-hover:text-cyan-700 dark:group-hover:text-cyan-400 transition-colors" />
            </button>

            {/* Pagination Dots (Optional, but nice for context) */}
            <div className="absolute bottom-3 md:bottom-8 left-1/2 -translate-x-1/2 flex gap-2 z-[60]">
                {songs.length <= 20 && songs.map((_, idx) => (
                    <div 
                        key={idx}
                        className={`h-2 rounded-full transition-all ${idx === activeIndex ? 'w-6 bg-cyan-500 shadow-[0_0_10px_rgba(6,182,212,0.5)]' : 'w-2 bg-slate-300 dark:bg-slate-700'}`}
                    />
                ))}
                {songs.length > 20 && (
                    <div className="px-4 py-1 bg-black/60 dark:bg-black/50 text-white text-xs rounded-full backdrop-blur-sm border border-white/10 font-mono">
                        {activeIndex + 1} / {songs.length}
                    </div>
                )}
            </div>
        </motion.div>
    );
};

export default SongCarousel;
