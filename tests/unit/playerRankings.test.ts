import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createResponse } from '../fixtures/fakeResponse';

// 假的連線設定；fetch 整個被替換，不會有任何網路請求
process.env.SUPABASE_URL = 'http://supabase.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key';

test.after(() => { mock.restoreAll(); });

test('單人排名：直接以 user_id 過濾、固定排序、超過 1000 筆時分頁', async () => {
    const id = '7461572594710387517';
    const urls: URL[] = [];
    const row = { event_id: 1, rank: 1, score: 10, chapter_char_id: -1 };
    mock.method(globalThis, 'fetch', async (input: string | URL) => {
        const url = new URL(String(input));
        urls.push(url);
        const offset = Number(url.searchParams.get('offset'));
        return Response.json(Array.from({ length: offset === 0 ? 1000 : 1 }, () => row));
    });

    const mod = await import('../../api/user/[id]/rankings');
    const handler = (mod.default as unknown as { default?: typeof mod.default }).default ?? mod.default;
    const res = createResponse();
    await handler({ query: { id } } as unknown as VercelRequest, res as unknown as VercelResponse);

    assert.equal((res.body as { data: unknown[] }).data.length, 1001);
    assert.equal(urls.length, 2);
    for (const url of urls) {
        assert.equal(url.searchParams.get('user_id'), `eq.${id}`);
        assert.equal(url.searchParams.get('select'), 'event_id,rank,score,chapter_char_id');
        assert.equal(url.searchParams.get('order'), 'event_id.asc,id.asc');
    }
});
