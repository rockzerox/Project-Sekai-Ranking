import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequestCache } from '../../src/utils/requestCache';

const TTL = 30_000;

function setup() {
    const calls: { resolve: (body: string) => void; reject: (error: Error) => void }[] = [];
    let time = 1_000;
    const get = createRequestCache(() => new Promise<string>((resolve, reject) => calls.push({ resolve, reject })), () => time);
    return { get, calls, advance: (ms: number) => { time += ms; } };
}

test('進行中的請求共用，期限內重複使用且時間為原請求時間', async () => {
    const { get, calls, advance } = setup();
    const a = get('u', TTL);
    const b = get('u', TTL);
    assert.equal(calls.length, 1);
    calls[0].resolve('1');
    assert.deepEqual(await a, { body: '1', requestedAt: 1_000 });
    assert.deepEqual(await b, { body: '1', requestedAt: 1_000 });
    advance(TTL - 1);
    assert.deepEqual(await get('u', TTL), { body: '1', requestedAt: 1_000 });
    advance(1);
    get('u', TTL);
    assert.equal(calls.length, 2);
});

test('fresh 一定送新請求並更新快取，舊請求晚回來不覆蓋', async () => {
    const { get, calls, advance } = setup();
    const old = get('u', TTL);
    advance(5);
    const fresh = get('u', TTL, { fresh: true });
    assert.equal(calls.length, 2);
    calls[1].resolve('new');
    calls[0].resolve('old');
    await Promise.all([old, fresh]);
    assert.deepEqual(await get('u', TTL), { body: 'new', requestedAt: 1_005 });
    assert.equal(calls.length, 2);
});

test('失敗與空回應不快取', async () => {
    const { get, calls } = setup();
    const failed = get('u', TTL);
    calls[0].reject(new Error('boom'));
    await assert.rejects(failed, /boom/);
    const empty = get('u', TTL);
    calls[1].resolve('');
    await empty;
    get('u', TTL);
    assert.equal(calls.length, 3);
});

test('取消其中一個呼叫端不影響其他人', async () => {
    const { get, calls } = setup();
    const controller = new AbortController();
    const aborted = get('u', TTL, { signal: controller.signal });
    const other = get('u', TTL);
    controller.abort();
    await assert.rejects(aborted, { name: 'AbortError' });
    calls[0].resolve('1');
    assert.equal((await other).body, '1');
});
