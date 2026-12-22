import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readAll, readAllParallel } from '../../api/_lib/paging';

interface Row { id: number }
const makeRows = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i + 1 }));
const keyOf = (row: Row) => row.id;

/** 假資料表；beforePage 可在第 n 次查詢前改動資料 */
function fakeTable(initial: number, beforePage?: (call: number, rows: Row[]) => void, withCount = true) {
    const rows = makeRows(initial);
    let calls = 0;
    let running = 0;
    let peak = 0;
    const query = async (from: number, to: number, count: boolean) => {
        beforePage?.(++calls, rows);
        peak = Math.max(peak, ++running);
        const data = rows.slice(from, to + 1);
        const total = rows.length;
        await new Promise(resolve => setImmediate(resolve));
        running--;
        return { data, error: null, count: count && withCount ? total : null };
    };
    return { rows, query, stats: () => ({ calls, peak }) };
}

test('平行分頁：任何筆數（含 1000 的整數倍）都不漏不重，同時最多 4 個請求', async () => {
    for (const n of [0, 1, 999, 1000, 1001, 1950, 2000, 9150, 10_000]) {
        for (const withCount of [true, false]) {
            const table = fakeTable(n, undefined, withCount);
            const rows = await readAllParallel(table.query, keyOf);
            assert.deepEqual(rows, table.rows, `${n} 筆`);
            assert.ok(table.stats().peak <= 4);
        }
    }
});

test('平行分頁：讀取期間新增或刪除少量資料，原有的列不漏不重', async () => {
    const changes = [
        (rows: Row[]) => { rows.unshift(...makeRows(30).map(r => ({ id: -r.id })).reverse()); },
        (rows: Row[]) => { rows.splice(10, 30); },
        (rows: Row[]) => { rows.push(...makeRows(1200).map(r => ({ id: 100_000 + r.id }))); },
    ];
    for (const change of changes) {
        const table = fakeTable(3000, (call, rows) => { if (call === 2) change(rows); });
        const ids = (await readAllParallel(table.query, keyOf)).map(keyOf);
        assert.equal(new Set(ids).size, ids.length);
        const found = new Set(ids);
        assert.ok(table.rows.every(row => row.id < 0 || found.has(row.id)));
    }
});

test('平行分頁：變動超過重疊範圍時拋出，不回傳缺漏的資料', async () => {
    const table = fakeTable(3000, (call, rows) => { if (call === 2) rows.splice(0, 200); });
    await assert.rejects(readAllParallel(table.query, keyOf), /無法保證完整/);
});

test('任一頁失敗就整個拋出', async () => {
    const failing = async (from: number) => from === 0
        ? { data: makeRows(1000), error: null, count: 5000 }
        : { data: null, error: new Error('down') };
    await assert.rejects(readAllParallel(failing, keyOf), /down/);
    await assert.rejects(readAll(failing), /down/);
});
