import { useState } from 'react';

/** 每呼叫一次代表開始新的請求；回傳的函式用來判斷它是否仍是最新的 */
export const createLatestTracker = () => {
    let latest = 0;
    return () => {
        const id = ++latest;
        return () => id === latest;
    };
};

export const useLatestRequest = () => useState(createLatestTracker)[0];
