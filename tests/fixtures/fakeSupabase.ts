// 記憶體版的 Supabase 用戶端：真的存資料列，支援測試需要的查詢、寫入、刪除與指定第幾次呼叫失敗

// 避免任何模組讀到真的連線設定
process.env.SUPABASE_URL = 'http://supabase.invalid';
process.env.VITE_SUPABASE_URL = 'http://supabase.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key';
process.env.VITE_SUPABASE_ANON_KEY = 'test-key';

export type Row = Record<string, any>;
export type Op = 'select' | 'upsert' | 'update' | 'delete';
export interface Call { table: string; op: Op; size: number }

const PAGE_LIMIT = 1000;

// 各資料表的唯一鍵
const KEYS: Record<string, string[]> = {
    events: ['id'],
    players: ['user_id'],
    event_rankings: ['event_id', 'chapter_char_id', 'rank'],
    event_border_stats: ['event_id'],
    wl_chapter_border_stats: ['event_id', 'chapter_char_id'],
    player_activity_stats: ['user_id', 'dimension_type', 'dimension_id'],
};

const compare = (a: any, b: any) => {
    if (typeof a === 'string' && typeof b === 'string' && /^\d{4}-\d\d-\d\dT/.test(a)) {
        return new Date(a).getTime() - new Date(b).getTime();
    }
    return a < b ? -1 : a > b ? 1 : 0;
};

export class FakeSupabase {
    tables: Record<string, Row[]> = {};
    calls: Call[] = [];
    /** 回傳 true 的那次呼叫會失敗，且不改任何資料 */
    failWhen: (call: Call, index: number) => boolean = () => false;
    /** 這些欄位的數字在查詢時以字串回傳（如同資料庫的 numeric、bigint） */
    textColumns = new Set<string>();
    private nextId = 1;

    constructor(seed: Record<string, Row[]> = {}) {
        for (const table of Object.keys(KEYS)) this.tables[table] = [];
        for (const [table, rows] of Object.entries(seed)) {
            this.tables[table] = rows.map(row => this.withId(table, structuredClone(row)));
        }
    }

    private withId(table: string, row: Row) {
        if (table === 'event_rankings' && row.id === undefined) row.id = this.nextId++;
        return row;
    }

    snapshot() {
        return structuredClone(this.tables);
    }

    writes() {
        return this.calls.filter(c => c.op !== 'select');
    }

    from(table: string) {
        const filters: ((row: Row) => boolean)[] = [];
        const orders: { column: string; ascending: boolean }[] = [];
        let op: Op = 'select';
        let columns = '*';
        let head = false;
        let wantCount = false;
        let payload: any;
        let conflict: string[] = KEYS[table];
        let from = 0;
        let to = Infinity;

        const run = () => {
            const matched = () => this.tables[table].filter(row => filters.every(f => f(row)));
            const size = op === 'upsert' ? payload.length : 0;
            const call = { table, op, size };
            this.calls.push(call);
            if (this.failWhen(call, this.calls.length - 1)) {
                return { data: null, count: null, error: { message: `injected ${op} ${table}` } };
            }
            if (op === 'upsert') {
                const keyOf = (row: Row) => JSON.stringify(conflict.map(c => row[c]));
                const index = new Map(this.tables[table].map(row => [keyOf(row), row]));
                const seen = new Set<string>();
                for (const row of payload) {
                    const key = keyOf(row);
                    if (seen.has(key)) return { data: null, error: { message: 'duplicate key in one upsert' } };
                    seen.add(key);
                }
                for (const row of payload) {
                    const existing = index.get(keyOf(row));
                    if (existing) Object.assign(existing, structuredClone(row));
                    else this.tables[table].push(this.withId(table, structuredClone(row)));
                }
                return { data: null, error: null };
            }
            if (op === 'update') {
                matched().forEach(row => Object.assign(row, payload));
                return { data: null, error: null };
            }
            if (op === 'delete') {
                if (filters.length === 0) return { data: null, error: { message: 'DELETE requires a WHERE clause' } };
                const gone = new Set(matched());
                this.tables[table] = this.tables[table].filter(row => !gone.has(row));
                return { data: null, error: null };
            }
            const rows = matched().sort((a, b) => {
                for (const { column, ascending } of orders) {
                    const diff = compare(a[column], b[column]);
                    if (diff) return ascending ? diff : -diff;
                }
                return 0;
            });
            const count = wantCount ? rows.length : null;
            if (head) return { data: null, count, error: null };
            const names = columns.split(',').map(c => c.trim());
            const asReturned = ([name, value]: [string, any]) =>
                [name, typeof value === 'number' && this.textColumns.has(name) ? String(value) : value];
            const data = rows.slice(from, Math.min(to + 1, from + PAGE_LIMIT)).map(row =>
                structuredClone(Object.fromEntries((columns === '*' ? Object.keys(row) : names)
                    .map(n => asReturned([n, row[n]])))));
            return { data, count, error: null };
        };

        const builder = {
            select(cols = '*', options: { count?: string; head?: boolean } = {}) {
                columns = cols;
                head = !!options.head;
                wantCount = !!options.count;
                return builder;
            },
            upsert(rows: Row | Row[], options: { onConflict?: string } = {}) {
                op = 'upsert';
                payload = Array.isArray(rows) ? rows : [rows];
                if (options.onConflict) conflict = options.onConflict.split(',').map(c => c.trim());
                return builder;
            },
            update(values: Row) { op = 'update'; payload = values; return builder; },
            delete() { op = 'delete'; return builder; },
            eq(column: string, value: any) { filters.push(row => row[column] === value); return builder; },
            match(values: Row) { Object.entries(values).forEach(([c, v]) => builder.eq(c, v)); return builder; },
            lt(column: string, value: any) { filters.push(row => compare(row[column], value) < 0); return builder; },
            lte(column: string, value: any) { filters.push(row => compare(row[column], value) <= 0); return builder; },
            in(column: string, values: any[]) { filters.push(row => values.includes(row[column])); return builder; },
            order(column: string, options: { ascending?: boolean } = {}) {
                orders.push({ column, ascending: options.ascending !== false });
                return builder;
            },
            range(start: number, end: number) { from = start; to = end; return builder; },
            limit(n: number) { to = from + n - 1; return builder; },
            then(resolve: (value: any) => any, reject?: (reason: unknown) => any) {
                return Promise.resolve().then(run).then(resolve, reject);
            },
        };
        return builder;
    }
}
