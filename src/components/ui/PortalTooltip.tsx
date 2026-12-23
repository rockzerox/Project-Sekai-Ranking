import React, { useState, useImperativeHandle, forwardRef, useRef, useLayoutEffect, useEffect, useCallback, useId } from 'react';
import ReactDOM from 'react-dom';
import { calculateTooltipPosition } from '../../utils/tooltipUtils';

export interface TooltipOptions {
    /** 觸發提示的元素：點它不關閉、位置變了（捲動）才關閉，並以 aria-describedby 指向提示 */
    trigger?: Element;
    /** 貼著觸發元素上方顯示；未指定時顯示在 (x, y) 上方 */
    anchored?: boolean;
    /** 貼著元素時靠左對齊（預設置中） */
    alignStart?: boolean;
    onHide?: () => void;
}

export interface TooltipHandle {
    show: (x: number, y: number, content: React.ReactNode, options?: TooltipOptions) => void;
    hide: () => void;
}

interface PortalTooltipProps {
    className?: string;
}

// 全站同時只開一個提示
let closeActive: (() => void) | null = null;

export const PortalTooltip = forwardRef<TooltipHandle, PortalTooltipProps>(({ className = '' }, ref) => {
    const id = useId();
    const [visible, setVisible] = useState(false);
    const [targetPos, setTargetPos] = useState({ x: 0, y: 0 });
    const [content, setContent] = useState<React.ReactNode>(null);
    const [tooltipStyle, setTooltipStyle] = useState<React.CSSProperties>({ opacity: 0 });
    const tooltipRef = useRef<HTMLDivElement>(null);
    const current = useRef<TooltipOptions & { left?: number; top?: number }>({});

    const release = useCallback(() => {
        const { trigger, onHide } = current.current;
        current.current = {};
        trigger?.removeAttribute('aria-describedby');
        onHide?.();
    }, []);

    const hide = useCallback(() => {
        release();
        setVisible(false);
        if (closeActive === hide) closeActive = null;
    }, [release]);

    useImperativeHandle(ref, () => ({
        show: (x, y, content, options = {}) => {
            if (closeActive && closeActive !== hide) closeActive();
            closeActive = hide;
            if (current.current.trigger !== options.trigger) release();
            const rect = options.trigger?.getBoundingClientRect();
            current.current = { ...options, left: rect?.left, top: rect?.top };
            options.trigger?.setAttribute('aria-describedby', id);
            setTargetPos({ x, y });
            setContent(content);
            setVisible(true);
            setTooltipStyle({ opacity: 0 }); // Reset style for measurement
        },
        hide
    }), [hide, release, id]);

    useLayoutEffect(() => {
        if (visible && tooltipRef.current) {
            const rect = tooltipRef.current.getBoundingClientRect();
            const { trigger, anchored, alignStart } = current.current;
            // Mock DOMRect for mouse position
            const mockRect = {
                left: targetPos.x,
                right: targetPos.x,
                top: targetPos.y,
                bottom: targetPos.y,
                width: 0,
                height: 0,
            } as DOMRect;
            let target = anchored && trigger ? trigger.getBoundingClientRect() : mockRect;
            if (alignStart) target = { left: target.left, top: target.top, bottom: target.bottom, width: rect.width } as DOMRect;

            const { left, top } = calculateTooltipPosition(target, rect.width, rect.height, anchored ? 6 : 15);
            setTooltipStyle({ left, top, opacity: 1 });
        }
    }, [visible, targetPos, content]);

    // 開啟中：點別處、捲動、改變視窗大小或按 Esc 都關閉
    useEffect(() => {
        if (!visible) return;
        const onPointerDown = (e: PointerEvent) => {
            if (!current.current.trigger?.contains(e.target as Node)) hide();
        };
        const onScroll = () => {
            const { trigger, left, top } = current.current;
            const rect = trigger?.getBoundingClientRect();
            // 鍵盤聚焦造成的捲動發生在顯示之前，元素沒再移動就不關
            if (!rect || Math.abs(rect.left - left!) > 1 || Math.abs(rect.top - top!) > 1) hide();
        };
        const onKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape') hide(); };
        document.addEventListener('pointerdown', onPointerDown, true);
        document.addEventListener('keydown', onKeyDown);
        window.addEventListener('scroll', onScroll, { capture: true, passive: true });
        window.addEventListener('resize', hide);
        return () => {
            document.removeEventListener('pointerdown', onPointerDown, true);
            document.removeEventListener('keydown', onKeyDown);
            window.removeEventListener('scroll', onScroll, { capture: true });
            window.removeEventListener('resize', hide);
        };
    }, [visible, hide]);

    // 觸發元素所在頁面離開時一併清掉
    useEffect(() => () => {
        current.current.trigger?.removeAttribute('aria-describedby');
        if (closeActive === hide) closeActive = null;
    }, [hide]);

    if (!visible) return null;

    return ReactDOM.createPortal(
        <div
            ref={tooltipRef}
            id={id}
            role="tooltip"
            className={`fixed z-[9999] max-w-[calc(100vw-12px)] pointer-events-none transition-opacity duration-150 bg-white/95 dark:bg-slate-900/95 text-slate-900 dark:text-white p-3 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-700 backdrop-blur-md ${className}`}
            style={tooltipStyle}
        >
            {content}
        </div>,
        document.body
    );
});

PortalTooltip.displayName = 'PortalTooltip';
