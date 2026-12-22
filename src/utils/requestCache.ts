export interface CachedBody {
    body: string;
    /** 取得這份內容的請求送出時間（毫秒）；重複使用時不變 */
    requestedAt: number;
}

export interface RequestOptions {
    /** 只取消這個呼叫端的等待；共用中的請求照常進行 */
    signal?: AbortSignal;
    /** 不沿用快取與進行中的請求，一定送出新請求並以它更新快取 */
    fresh?: boolean;
}

const abortable = <T>(promise: Promise<T>, signal?: AbortSignal) => {
    if (!signal) return promise;
    return new Promise<T>((resolve, reject) => {
        const abort = () => reject(new DOMException('Aborted', 'AbortError'));
        signal.addEventListener('abort', abort, { once: true });
        promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
    });
};

/**
 * 同一網址進行中的請求共用一次；成功的回應在 ttlMs（自送出時起算）內重複使用。
 * 失敗與空回應不保留。保存的是原始字串，各呼叫端自行解析，修改結果不會影響他人
 */
export const createRequestCache = (load: (url: string) => Promise<string>, now: () => number = Date.now) => {
    const entries = new Map<string, { result: Promise<CachedBody>; requestedAt: number; pending: boolean }>();

    return (url: string, ttlMs: number, { signal, fresh = false }: RequestOptions = {}): Promise<CachedBody> => {
        if (signal?.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'));

        const cached = entries.get(url);
        if (!fresh && cached && (cached.pending || now() - cached.requestedAt < ttlMs)) {
            return abortable(cached.result, signal);
        }

        const requestedAt = now();
        const entry = { requestedAt, pending: true } as { result: Promise<CachedBody>; requestedAt: number; pending: boolean };
        // 較舊的請求晚回來時，不可動到較新的項目
        const drop = () => { if (entries.get(url) === entry) entries.delete(url); };
        entry.result = load(url).then(
            body => {
                entry.pending = false;
                if (!body.trim()) drop();
                return { body, requestedAt };
            },
            error => { drop(); throw error; },
        );
        entries.set(url, entry);
        return abortable(entry.result, signal);
    };
};
