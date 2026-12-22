import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createResponse } from '../fixtures/fakeResponse';

// 假的連線設定；fetch 整個被替換，不會有任何網路請求
process.env.SUPABASE_URL = 'http://supabase.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key';

type Rows = Record<string, unknown[]>;

// tables 為 null 代表資料來源故障；否則依表名回傳資料列
let tables: Rows | null = null;

test.before(() => {
    mock.method(console, 'warn', () => {});
    mock.method(console, 'error', () => {});
    mock.method(console, 'log', () => {});
    mock.method(globalThis, 'fetch', async (input: string | URL) => {
        if (!tables) return new Response('{"message":"down"}', { status: 500 });
        const table = new URL(String(input)).pathname.split('/').pop()!;
        return Response.json(tables[table] ?? []);
    });
});
test.after(() => { mock.restoreAll(); });

const call = async (path: string, query: Record<string, string>) => {
    const mod = await import(path);
    const res = createResponse();
    await (mod.default.default ?? mod.default)(
        { query } as unknown as VercelRequest,
        res as unknown as VercelResponse,
    );
    return res;
};

const finale = () => call('../../api/user/[id]/rankings', { id: 'finale', anchorEvent: '180' });
const player = (id: string) => call('../../api/user/[id]/rankings', { id });
const topPlayers = (dimension_type = 'all') => call('../../api/stats/top-players', { dimension_type });
const borderStats = () => call('../../api/stats/border-stats', {});

const assertUnavailable = (res: ReturnType<typeof createResponse>) => {
    assert.equal(res.statusCode, 503);
    assert.equal(res.headers['Cache-Control'], 'no-store');
};
const source = (res: ReturnType<typeof createResponse>) => (res.body as { source: string }).source;

test('資料來源故障且無舊資料：503', async () => {
    tables = null;
    assertUnavailable(await finale());
    assertUnavailable(await player('1'));
    assertUnavailable(await topPlayers());
    assertUnavailable(await borderStats());
});

test('終章查無資料列視為故障', async () => {
    tables = {};
    assertUnavailable(await finale());
});

test('border-stats 的備援查無資料列視為故障', async () => {
    mock.method(globalThis, 'fetch', async (input: string | URL) =>
        String(input).includes('_border_stats')
            ? new Response('{"message":"down"}', { status: 500 })
            : Response.json([]),
    { times: 3 });
    assertUnavailable(await borderStats());
});

test('沒有任何排名的玩家：200 與空陣列', async () => {
    tables = {};
    const res = await player('2');
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, { source: 'supabase', data: [] });
});

test('成功過之後故障：回舊資料', async () => {
    const row = { user_id: '1', rank: 1, score: 10, dimension_id: 1, top100_count: 1, specific_rank_counts: { 1: 1 } };
    tables = { event_rankings: [row], player_activity_stats: [row], players: [] };
    const requests = [finale, () => player('3'), () => topPlayers('unit_id')];
    for (const request of requests) assert.equal(source(await request()), 'supabase');

    tables = null;
    for (const request of requests) {
        const res = await request();
        assert.equal(res.statusCode, 200);
        assert.equal(source(res), 'stale-cache');
        assert.equal(res.headers['Cache-Control'], 'public, s-maxage=60');
    }
});
