import React, { useRef } from 'react';

const DRAG = 8; // 超過這個距離才算拖曳

/**
 * 圖表整個繪圖區的觸控與鍵盤操作：點一下或左右拖曳選最近的點，方向鍵移動。
 * 繪圖區要加 touch-pan-y，上下滑動仍是捲動頁面。滑鼠由呼叫端另外處理。
 */
export const useChartTouch = (
    xPercents: number[],
    select: (index: number, plot: HTMLElement) => void,
    clear: () => void
) => {
    const start = useRef<{ x: number; y: number; dragging: boolean } | null>(null);
    const index = useRef(0);

    const pick = (i: number, plot: HTMLElement) => {
        index.current = Math.max(0, Math.min(xPercents.length - 1, i));
        select(index.current, plot);
    };
    const pickNearest = (clientX: number, plot: HTMLElement) => {
        const rect = plot.getBoundingClientRect();
        const percent = ((clientX - rect.left) / rect.width) * 100;
        let best = 0;
        xPercents.forEach((x, i) => { if (Math.abs(x - percent) < Math.abs(xPercents[best] - percent)) best = i; });
        pick(best, plot);
    };

    return {
        onPointerDown: (e: React.PointerEvent) => {
            if (e.pointerType !== 'mouse') start.current = { x: e.clientX, y: e.clientY, dragging: false };
        },
        onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
            const from = start.current;
            if (e.pointerType === 'mouse' || !from) return;
            const dx = Math.abs(e.clientX - from.x), dy = Math.abs(e.clientY - from.y);
            if (dx > DRAG && dx > dy) from.dragging = true;
            if (from.dragging) pickNearest(e.clientX, e.currentTarget);
        },
        onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
            const from = start.current;
            start.current = null;
            if (e.pointerType === 'mouse' || !from || from.dragging) return;
            if (Math.abs(e.clientX - from.x) <= DRAG && Math.abs(e.clientY - from.y) <= DRAG) pickNearest(e.clientX, e.currentTarget);
        },
        onPointerCancel: () => { start.current = null; },
        onFocus: (e: React.FocusEvent<HTMLElement>) => {
            if (e.currentTarget.matches(':focus-visible')) pick(index.current, e.currentTarget);
        },
        onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => {
            const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
            if (!step) return;
            e.preventDefault();
            pick(index.current + step, e.currentTarget);
        },
        onBlur: clear,
    };
};
