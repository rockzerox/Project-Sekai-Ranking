import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { fetchCardData } from '../../src/services/cardService';

const CARDS = { '1': { characterId: 21 } };

// fetch 整個被替換，不會有任何網路請求
let respond: () => Promise<Response>;
let calls = 0;

test.before(() => {
    mock.method(console, 'error', () => {});
    mock.method(globalThis, 'fetch', () => { calls++; return respond(); });
});
test.after(() => { mock.restoreAll(); });

// 模組層級有快取，因此失敗案例必須排在成功案例之前
const failures: [string, () => Promise<Response>][] = [
    ['網路錯誤', () => Promise.reject(new TypeError('fetch failed'))],
    ['非 OK 回應', async () => new Response('404: Not Found', { status: 404 })],
    ['無效的 JSON', async () => new Response('<html>')],
    ['空的卡片表', async () => Response.json({})],
    ['null', async () => Response.json(null)],
];

test('卡片表載入失敗時 reject，且不快取失敗', async t => {
    for (const [name, response] of failures) {
        await t.test(name, async () => {
            respond = response;
            const before = calls;
            await assert.rejects(fetchCardData());
            assert.equal(calls, before + 1);
        });
    }
});

test('失敗後可重試成功，成功結果才快取', async () => {
    respond = async () => Response.json(CARDS);
    const before = calls;
    assert.deepEqual(await fetchCardData(), CARDS);
    assert.deepEqual(await fetchCardData(), CARDS);
    assert.equal(calls, before + 1);
});
