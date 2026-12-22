import type { EventSummary, ViewType } from '../types';
import { getEndedEvents } from './timeUtils';

/**
 * 網址 # 片段與目前頁面的對應：
 * 首頁沒有片段；`#/<頁面>`；`#/past/<期數>`；`#/comparison/<期數>/<期數>`
 */
export interface Route {
    view: ViewType;
    /** 歷代活動詳情 */
    eventId?: number;
    /** 活動比較的兩期（World Link 比較不寫入網址） */
    compare?: [number, number];
}

export const HOME: Route = { view: 'home' };

// 用 Record 讓型別檢查保證每個 ViewType 都列到
const VIEWS: Record<ViewType, true> = {
    home: true, live: true, past: true, distribution: true, comparison: true, analysis: true,
    trend: true, worldLink: true, finaleStats: true, unitAnalysis: true, characterAnalysis: true,
    playerAnalysis: true, playerStructure: true, resourceEstimator: true, playerProfile: true,
    mySekaiMining: true, eventSongs: true,
};

const parseId = (text: string) => /^[1-9]\d{0,8}$/.test(text) ? Number(text) : null;

/** 認不得的片段回傳 null */
export const parseRoute = (hash: string): Route | null => {
    if (hash === '' || hash === '#') return HOME;
    if (!hash.startsWith('#/')) return null;
    const [view, ...rest] = hash.slice(2).replace(/\/$/, '').split('/');
    if (view === '') return rest.length ? null : HOME;
    if (!Object.prototype.hasOwnProperty.call(VIEWS, view)) return null;
    if (rest.length === 0) return { view: view as ViewType };

    const ids = rest.map(parseId);
    if (ids.some(id => id === null)) return null;
    if (view === 'past' && ids.length === 1) return { view, eventId: ids[0]! };
    if (view === 'comparison' && ids.length === 2) return { view, compare: [ids[0]!, ids[1]!] };
    return null;
};

/** 首頁回傳空字串 */
export const buildHash = ({ view, eventId, compare }: Route): string => {
    if (view === 'home') return '';
    const params = eventId !== undefined ? [eventId] : compare ?? [];
    return ['#', view, ...params].join('/');
};

/** 以已載入的活動清單判斷網址裡的期數能不能顯示 */
export const canShowRoute = (
    { eventId, compare }: Route,
    events: EventSummary[],
    isWorldLink: (eventId: number) => boolean,
    now = new Date(),
): boolean => {
    // 與歷代活動列表相同：排名已公佈
    if (eventId !== undefined) return getEndedEvents(events).some(e => e.id === eventId);
    // 與比較頁的一般活動選單相同
    if (compare) {
        return compare.every(id => events.some(e => e.id === id && new Date(e.closed_at) < now && !isWorldLink(id)));
    }
    return true;
};
