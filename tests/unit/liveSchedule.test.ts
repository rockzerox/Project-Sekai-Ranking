import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dueTargets, isCalculatingAt, nextBoundary, remainingSeconds } from '../../src/utils/liveSchedule';

const timing = { aggregateAt: '2026-01-01T12:00:00Z', rankingAnnounceAt: '2026-01-01T13:00:00Z' };
const aggregate = Date.parse(timing.aggregateAt);
const announce = Date.parse(timing.rankingAnnounceAt);

test('結算中只在截止到公佈之間', () => {
    assert.equal(isCalculatingAt(timing, aggregate - 1), false);
    assert.equal(isCalculatingAt(timing, aggregate), true);
    assert.equal(isCalculatingAt(timing, announce - 1), true);
    assert.equal(isCalculatingAt(timing, announce), false);
    assert.equal(isCalculatingAt(null, aggregate), false);
});

test('下一個時間點取最近的未來時間', () => {
    assert.equal(nextBoundary([announce, aggregate], aggregate - 1), aggregate);
    assert.equal(nextBoundary([announce, aggregate], aggregate), announce);
    assert.equal(nextBoundary([announce, aggregate], announce), null);
});

test('目標時間到達後只回報一次', () => {
    const handled = new Set<number>();
    const since = aggregate - 1000;
    assert.deepEqual(dueTargets([aggregate, announce], since, aggregate - 1, handled), []);
    assert.deepEqual(dueTargets([aggregate, announce], since, aggregate, handled), [aggregate]);
    handled.add(aggregate);
    assert.deepEqual(dueTargets([aggregate, announce], since, aggregate + 1, handled), []);
});

test('取得資料時已過去的時間不算', () => {
    assert.deepEqual(dueTargets([aggregate], aggregate + 1, announce, new Set()), []);
});

test('很久以後才醒來時，一次回報全部', () => {
    assert.deepEqual(dueTargets([aggregate, announce], 0, announce + 86_400_000, new Set()), [aggregate, announce]);
});

test('剩餘秒數由指定時間起算，截止後為 0', () => {
    assert.equal(remainingSeconds(timing.aggregateAt, aggregate - 90_000), 90);
    assert.equal(remainingSeconds(timing.aggregateAt, aggregate), 0);
    assert.equal(remainingSeconds(timing.aggregateAt, announce), 0);
});
