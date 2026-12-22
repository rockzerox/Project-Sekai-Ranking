import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { ViewType } from '../types';
import { buildHash, HOME, parseRoute, Route } from '../utils/route';
import { retryFailedPages } from '../utils/lazyPage';

// 目前頁面只以網址的 # 片段為準。entry 在「進入一頁」時加一（前往、上一頁、下一頁、改網址），
// 只改寫目前網址時不變
let hash = window.location.hash;
let entry = 0;
const listeners = new Set<() => void>();

const sync = (entered: boolean) => {
    if (window.location.hash === hash) return;
    hash = window.location.hash;
    if (entered) {
        entry++;
        retryFailedPages();
    }
    listeners.forEach(listener => listener());
};

// 同一次跳轉可能兩個事件都發生，sync 只處理一次
window.addEventListener('popstate', () => sync(true));
window.addEventListener('hashchange', () => sync(true));

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
};

const url = (route: Route) => buildHash(route) || window.location.pathname + window.location.search;

// state.from 記住上一筆紀錄是哪一頁
const push = (route: Route) => {
    window.history.pushState({ from: window.location.hash }, '', url(route));
    sync(true);
};

const replace = (route: Route, entered: boolean) => {
    window.history.replaceState(window.history.state, '', url(route));
    sync(entered);
};

/** 導覽列與首頁的前往頁面；已在該頁時不新增紀錄 */
const navigate = (view: ViewType) => {
    const current = parseRoute(window.location.hash) ?? HOME;
    if (current.view === view && current.eventId === undefined) return;
    push({ view });
};

const openEvent = (eventId: number) => push({ view: 'past', eventId });

/** 詳情頁的返回鈕：上一筆就是列表時退回去，否則把目前這筆換成列表 */
const closeEvent = () => {
    const list: Route = { view: 'past' };
    if (window.history.state?.from === buildHash(list)) window.history.back();
    else replace(list, true);
};

/** 換到別的頁面，不新增紀錄 */
const redirect = (route: Route) => replace(route, true);

/** 把目前頁面的內容寫進網址，不重新進入頁面 */
const annotate = (route: Route) => replace(route, false);

export const useRoute = () => {
    const currentHash = useSyncExternalStore(subscribe, () => hash);
    const pageKey = useSyncExternalStore(subscribe, () => entry);
    const route = useMemo(() => parseRoute(currentHash) ?? HOME, [currentHash]);

    // 認不得或寫法不標準的片段改成標準寫法
    useEffect(() => {
        if (currentHash !== buildHash(route)) annotate(route);
    }, [currentHash, route]);

    return { route, pageKey, navigate, openEvent, closeEvent, redirect, annotate };
};
