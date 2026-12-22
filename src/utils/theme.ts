export type Theme = 'dark' | 'light';

// index.html 的行內腳本讀同一個鍵
const KEY = 'theme';

/** 沒有紀錄或讀不到（私密模式等）時為深色 */
export const readTheme = (): Theme => {
    try {
        return localStorage.getItem(KEY) === 'light' ? 'light' : 'dark';
    } catch {
        return 'dark';
    }
};

export const saveTheme = (theme: Theme) => {
    try {
        localStorage.setItem(KEY, theme);
    } catch {
        // 存不了就只在這次瀏覽有效
    }
};
