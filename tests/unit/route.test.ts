import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildHash, canShowRoute, HOME, parseRoute, type Route } from '../../src/utils/route';
import type { EventSummary } from '../../src/types';

test('各頁網址可互相轉換', () => {
    const routes: [Route, string][] = [
        [HOME, ''],
        [{ view: 'live' }, '#/live'],
        [{ view: 'past' }, '#/past'],
        [{ view: 'past', eventId: 180 }, '#/past/180'],
        [{ view: 'comparison' }, '#/comparison'],
        [{ view: 'comparison', compare: [12, 34] }, '#/comparison/12/34'],
        [{ view: 'mySekaiMining' }, '#/mySekaiMining'],
    ];
    for (const [route, hash] of routes) {
        assert.equal(buildHash(route), hash);
        assert.deepEqual(parseRoute(hash), route);
    }
    for (const hash of ['#', '#/', '#/home']) assert.deepEqual(parseRoute(hash), HOME);
});

test('不認得的頁面與格式錯誤的期數回傳 null', () => {
    for (const hash of [
        '#top', '#/nothing', '#/toString', '#//live', '#/live/1', '#/past/abc', '#/past/0', '#/past/-1', '#/past/1.5',
        '#/past/1/2', '#/past/9999999999', '#/comparison/1', '#/comparison/1/x', '#/comparison/1/2/3',
    ]) assert.equal(parseRoute(hash), null, hash);
});

const event = (id: number, end: string): EventSummary => ({
    id, name: `E${id}`, start_at: '2025-01-01', aggregate_at: end, closed_at: end, ranking_announce_at: end,
}) as EventSummary;

test('詳情只顯示已結束的期數，比較只接受已結束的非 World Link 活動', () => {
    const events = [event(1, '2025-01-10'), event(2, '2025-02-10'), event(3, '2999-01-01')];
    const isWorldLink = (id: number) => id === 2;
    const show = (hash: string) => canShowRoute(parseRoute(hash)!, events, isWorldLink);
    assert.equal(show('#/past/1'), true);
    assert.equal(show('#/past/2'), true);
    assert.equal(show('#/past/3'), false);
    assert.equal(show('#/past/4'), false);
    assert.equal(show('#/comparison/1/1'), true);
    assert.equal(show('#/comparison/1/2'), false);
    assert.equal(show('#/comparison/1/3'), false);
    assert.equal(show('#/live'), true);
});
