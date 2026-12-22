import { test, mock } from 'node:test';
import assert from 'node:assert/strict';

// 假的連線設定；fetch 整個被替換，不會有任何網路請求
process.env.SUPABASE_URL = 'http://supabase.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key';

// 12 個章節各 100 名，共 1200 筆，超過單次上限
const rows = Array.from({ length: 1200 }, (_, i) => ({
    user_id: String(i), rank: Math.floor(i / 12) + 1, score: 10, last_played_at: null,
    chapter_char_id: (i % 12) + 1, players: { user_name: 'p' }, raw_user_card: [1],
}));
let failSecondPage = false;
let urls: URL[] = [];

test.before(() => {
    mock.method(console, 'error', () => {});
    mock.method(globalThis, 'fetch', async (input: string | URL) => {
        const url = new URL(String(input));
        if (url.pathname.endsWith('/events')) return Response.json({ name: 'e', aggregate_at: null });
        urls.push(url);
        const offset = Number(url.searchParams.get('offset'));
        if (offset > 0 && failSecondPage) return new Response('{"message":"down"}', { status: 500 });
        return Response.json(rows.slice(offset, offset + Number(url.searchParams.get('limit'))));
    });
});
test.after(() => { mock.restoreAll(); });

const service = () => import('../../api/_lib/rankingsService');
const count = (chapters: { rankings?: unknown[]; borderRankings?: unknown[] }[]) =>
    chapters.reduce((sum, c) => sum + (c.rankings ?? c.borderRankings)!.length, 0);

test('過往榜單超過 1000 筆時分頁讀完，固定排序，只在完整榜單取卡片', async () => {
    failSecondPage = false;
    const { getUnifiedRankings, getPastRankings, getBorderRankings } = await service();
    const cases = [
        { run: () => getUnifiedRankings('1', false), key: 'chapters', card: true },
        { run: () => getPastRankings('1'), key: 'userWorldBloomChapterRankings', card: false },
        { run: () => getBorderRankings('1', false), key: 'userWorldBloomChapterRankingBorders', card: false },
    ];
    for (const { run, key, card } of cases) {
        urls = [];
        assert.equal(count(JSON.parse(await run())[key]), 1200);
        assert.equal(urls.length, 2);
        for (const url of urls) {
            assert.equal(url.searchParams.get('order'), 'rank.asc,chapter_char_id.asc');
            assert.equal(url.searchParams.get('select')!.includes('raw_user_card'), card);
            assert.ok(!url.searchParams.get('select')!.includes('*'));
        }
    }
});

test('任一頁失敗就拋出，不回傳部分資料', async () => {
    failSecondPage = true;
    const { getUnifiedRankings, getPastRankings, getBorderRankings } = await service();
    await assert.rejects(getUnifiedRankings('1', false));
    await assert.rejects(getPastRankings('1'));
    await assert.rejects(getBorderRankings('1', false));
});
