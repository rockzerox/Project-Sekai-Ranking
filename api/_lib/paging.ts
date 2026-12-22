// 資料庫單次查詢最多回 1000 筆；超過要分頁讀完，否則會被無聲截斷
export const PAGE_SIZE = 1000;

// 平行分頁：同時送出的請求上限，避免壓垮免費方案的資料庫
const CONCURRENCY = 4;
// 平行分頁時相鄰兩頁重疊的筆數：讀取期間資料筆數小幅變動也不會漏列
const OVERLAP = 50;

interface PageResult<T> {
    data: T[] | null;
    error: unknown;
    count?: number | null;
}

/**
 * 依序讀完所有分頁；任一頁失敗就整個拋出，不回傳部分資料。
 * query 必須以唯一欄位組合排序，分頁才不會重複或漏列
 */
export async function readAll<T = any>(query: (from: number, to: number) => PromiseLike<PageResult<T>>): Promise<T[]> {
    const rows: T[] = [];
    for (let from = 0; ; from += PAGE_SIZE) {
        const { data, error } = await query(from, from + PAGE_SIZE - 1);
        if (error) throw error;
        rows.push(...(data ?? []));
        if (!data || data.length < PAGE_SIZE) return rows;
    }
}

/**
 * 平行讀完所有分頁。query 必須依 keyOf 這個唯一鍵排序；第一頁 withCount 為 true，需附精確筆數。
 * 相鄰分頁重疊讀取並依鍵去重；若相鄰兩頁沒有任何共同列（可能漏列）則拋出
 */
export async function readAllParallel<T = any>(
    query: (from: number, to: number, withCount: boolean) => PromiseLike<PageResult<T>>,
    keyOf: (row: T) => unknown,
): Promise<T[]> {
    const step = PAGE_SIZE - OVERLAP;
    const readPage = async (index: number) => {
        const from = index * step;
        const { data, error, count } = await query(from, from + PAGE_SIZE - 1, index === 0);
        if (error) throw error;
        return { rows: data ?? [], count };
    };

    const first = await readPage(0);
    const pages = [first.rows];
    const planned = Math.max(1, Math.ceil(((first.count ?? 0) - OVERLAP) / step));
    for (let next = 1; next < planned; next += CONCURRENCY) {
        const size = Math.min(CONCURRENCY, planned - next);
        const batch = await Promise.all(Array.from({ length: size }, (_, i) => readPage(next + i)));
        pages.push(...batch.map(p => p.rows));
    }
    // 讀取期間筆數增加（或沒拿到筆數）時，最後一頁仍是滿的，繼續往後讀
    while (pages[pages.length - 1].length === PAGE_SIZE) {
        pages.push((await readPage(pages.length)).rows);
    }

    const byKey = new Map<unknown, T>();
    pages.forEach((rows, index) => {
        if (index > 0 && !rows.some(row => byKey.has(keyOf(row)))) {
            throw new Error('分頁之間資料變動過大，無法保證完整');
        }
        rows.forEach(row => byKey.set(keyOf(row), row));
    });
    return [...byKey.values()];
}
