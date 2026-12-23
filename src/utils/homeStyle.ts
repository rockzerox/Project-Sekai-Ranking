export type HomeStyle = 'sekai' | 'classic';

const KEY = 'homeStyle';

/** 沒有紀錄或讀不到（私密模式等）時為世界互動版 */
export const readHomeStyle = (): HomeStyle => {
    try {
        return localStorage.getItem(KEY) === 'classic' ? 'classic' : 'sekai';
    } catch {
        return 'sekai';
    }
};

export const saveHomeStyle = (style: HomeStyle) => {
    try {
        localStorage.setItem(KEY, style);
    } catch {
        // 存不了就只在這次瀏覽有效
    }
};
