import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createResponse } from '../fixtures/fakeResponse';

// 假的連線設定；fetch 整個被替換，不會有任何網路請求
process.env.SUPABASE_URL = 'http://supabase.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key';

test.before(() => {
    const row = { event_id: 1, user_id: '1', rank: 1, score: 10, chapter_char_id: -1, dimension_id: 1, top100_count: 1 };
    mock.method(globalThis, 'fetch', async () => Response.json([row]));
});
test.after(() => { mock.restoreAll(); });

const cacheControl = async (path: string) => {
    const mod = await import(path);
    const res = createResponse();
    await (mod.default.default ?? mod.default)(
        { query: {} } as unknown as VercelRequest,
        res as unknown as VercelResponse,
    );
    assert.equal(res.statusCode, 200);
    return res.headers['Cache-Control'];
};

test('榜線統計快取 30 分鐘', async () => {
    assert.equal(await cacheControl('../../api/stats/border-stats'), 'public, s-maxage=1800, stale-while-revalidate=600');
});

test('活躍玩家統計快取 10 分鐘', async () => {
    assert.equal(await cacheControl('../../api/stats/top-players'), 'public, s-maxage=600, stale-while-revalidate=120');
});
