import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createResponse } from '../fixtures/fakeResponse';

// 假的連線設定；fetch 整個被替換，不會有任何網路請求
process.env.SUPABASE_URL = 'http://supabase.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key';

// 1001 個活動各一筆第 1 名：第二頁只有最後一筆
const rows = Array.from({ length: 1001 }, (_, i) => ({ event_id: i + 1, rank: 1, score: 10, chapter_char_id: -1 }));
let failSecondPage = false;
let orders: (string | null)[] = [];

test.before(() => {
    mock.method(console, 'warn', () => {});
    mock.method(console, 'log', () => {});
    mock.method(globalThis, 'fetch', async (input: string | URL) => {
        const url = new URL(String(input));
        // 預算表故障，走備援
        if (!url.pathname.endsWith('/event_rankings')) return new Response('{"message":"down"}', { status: 500 });
        const offset = Number(url.searchParams.get('offset'));
        orders.push(url.searchParams.get('order'));
        if (offset > 0 && failSecondPage) return new Response('{"message":"down"}', { status: 500 });
        return Response.json(rows.slice(offset, offset + Number(url.searchParams.get('limit'))));
    });
});
test.after(() => { mock.restoreAll(); });

const call = async () => {
    const mod = await import('../../api/stats/border-stats');
    const handler = (mod.default as unknown as { default?: typeof mod.default }).default ?? mod.default;
    const res = createResponse();
    await handler({ query: {} } as unknown as VercelRequest, res as unknown as VercelResponse);
    return res;
};

// 順序相依：先測失敗，此時還沒有舊資料可退
test('備援第二頁失敗：503，不回傳不完整的資料', async () => {
    failSecondPage = true;
    const res = await call();
    assert.equal(res.statusCode, 503);
    assert.equal(res.headers['Cache-Control'], 'no-store');
});

test('備援超過 1000 筆時分頁讀完，且只短暫快取', async () => {
    failSecondPage = false;
    orders = [];
    const res = await call();
    const body = res.body as { source: string; data: { stats: unknown[] } };
    assert.equal(body.source, 'hisekai');
    assert.equal(body.data.stats.length, 1001);
    assert.deepEqual(orders, ['id.asc', 'id.asc']);
    assert.equal(res.headers['Cache-Control'], 's-maxage=300, stale-while-revalidate=60');
});
