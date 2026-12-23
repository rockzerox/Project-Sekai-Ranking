import React, { useRef } from 'react';
import { PortalTooltip, TooltipHandle } from './PortalTooltip';

interface TipProps extends Omit<React.ButtonHTMLAttributes<HTMLElement>, 'content'> {
    as?: 'span' | 'div' | 'button';
    /** 沒有內容時就是一般元素 */
    content?: React.ReactNode;
    /** 滑鼠懸停是否顯示；已有原生 title 的元素關掉，只處理點按與鍵盤聚焦 */
    hover?: boolean;
    alignStart?: boolean;
}

/** 懸停、點按、鍵盤聚焦都看得到說明的元素 */
const Tip: React.FC<TipProps> = ({ as: Element = 'span', content, hover = true, alignStart, children, ...rest }) => {
    const tooltip = useRef<TooltipHandle>(null);
    const pointer = useRef('');

    if (!content) return <Element {...rest}>{children}</Element>;

    const show = (trigger: globalThis.Element) =>
        tooltip.current?.show(0, 0, content, { trigger, anchored: true, alignStart });

    return (
        <>
            <Element
                tabIndex={0}
                {...rest}
                onPointerEnter={e => { if (hover && e.pointerType === 'mouse') show(e.currentTarget); }}
                onPointerLeave={e => { if (e.pointerType === 'mouse') tooltip.current?.hide(); }}
                onPointerDown={e => { pointer.current = e.pointerType; }}
                onClick={e => {
                    rest.onClick?.(e);
                    // 滑鼠靠懸停，點擊不另外動作
                    if (pointer.current !== 'mouse') show(e.currentTarget);
                    pointer.current = '';
                }}
                onFocus={e => { if (e.currentTarget.matches(':focus-visible')) show(e.currentTarget); }}
                onBlur={() => tooltip.current?.hide()}
            >
                {children}
            </Element>
            <PortalTooltip ref={tooltip} />
        </>
    );
};

export default Tip;
