import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import type { VercelResponse } from '@vercel/node';
import { withFallback } from '../../api/_lib/withFallback';
import { createResponse } from '../fixtures/fakeResponse';

const NORMAL = 's-maxage=86400';
const fail = async (): Promise<never> => { throw new Error('down'); };

const run = async (
    key: string,
    primary: () => Promise<unknown>,
    secondary: (() => Promise<unknown>) | null,
) => {
    const res = createResponse();
    await withFallback(res as unknown as VercelResponse, key, primary, secondary, NORMAL);
    return res;
};

test.beforeEach(() => { mock.method(console, 'warn', () => {}); });
test.afterEach(() => { mock.restoreAll(); });

test('主要來源成功：200 與端點的快取時間', async () => {
    const res = await run('ok', async () => [1], null);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, { source: 'supabase', data: [1] });
    assert.equal(res.headers['Cache-Control'], NORMAL);
});

test('主要來源失敗且有舊資料：回舊資料、短快取', async () => {
    await run('stale', async () => [1], null);
    for (const primary of [fail, async () => null]) {
        const res = await run('stale', primary, null);
        assert.equal(res.statusCode, 200);
        assert.deepEqual(res.body, { source: 'stale-cache', data: [1] });
        assert.equal(res.headers['Cache-Control'], 'public, s-maxage=60');
    }
});

test('舊資料超過 30 分鐘不再使用', async () => {
    mock.timers.enable({ apis: ['Date'] });
    await run('expired', async () => [1], null);
    mock.timers.tick(30 * 60 * 1000);
    const res = await run('expired', fail, null);
    mock.timers.reset();
    assert.equal(res.statusCode, 503);
});

test('主要來源失敗、無舊資料、無備援：503 且不快取', async () => {
    for (const primary of [fail, async () => null]) {
        const res = await run('none', primary, null);
        assert.equal(res.statusCode, 503);
        assert.equal(res.headers['Cache-Control'], 'no-store');
        assert.equal((res.body as { source: string }).source, 'error');
    }
});

test('主要來源與備援都失敗：503 且不快取', async () => {
    const res = await run('both', fail, fail);
    assert.equal(res.statusCode, 503);
    assert.equal(res.headers['Cache-Control'], 'no-store');
});

test('有備援時，主要來源失敗或為空都改用備援', async () => {
    for (const primary of [fail, async () => null, async () => []]) {
        const res = await run('backup', primary, async () => ['b']);
        assert.equal(res.statusCode, 200);
        assert.deepEqual(res.body, { source: 'hisekai', data: ['b'] });
        assert.equal(res.headers['Cache-Control'], NORMAL);
    }
});

test('無備援時，空陣列是有效答案', async () => {
    const res = await run('empty', async () => [], null);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, { source: 'supabase', data: [] });
    assert.equal(res.headers['Cache-Control'], NORMAL);
});
