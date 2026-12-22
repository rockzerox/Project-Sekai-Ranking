import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculateDisplayDuration, calculatePreciseDuration, formatCountdown, getEndedEvents, getEventStatus, getWlChapterTimings, getWlRound } from '../../src/utils/timeUtils';

const HOUR = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString();

test('活動天數：精確值與顯示值', () => {
    const start = '2025-01-01T00:00:00Z';
    const end = '2025-01-08T12:00:00Z';
    assert.equal(calculatePreciseDuration(start, end), 7.5);
    assert.equal(calculateDisplayDuration(start, end), 8);
});

test('活動狀態隨現在時間分段', () => {
    const now = Date.now();
    const status = (start: number, aggregate: number, announce: number) =>
        getEventStatus(iso(now + start), iso(now + aggregate), iso(now + announce), iso(now + announce));
    assert.equal(status(HOUR, 2 * HOUR, 3 * HOUR), 'upcoming');
    assert.equal(status(-HOUR, HOUR, 2 * HOUR), 'live');
    assert.equal(status(-2 * HOUR, -HOUR, HOUR), 'aggregating');
    assert.equal(status(-3 * HOUR, -2 * HOUR, -HOUR), 'past');
});

test('World Link 輪次以每年 9/30 換輪', () => {
    assert.equal(getWlRound('2024-10-01T00:00:00Z'), 1);
    assert.equal(getWlRound('2025-09-29T23:59:59Z'), 1);
    assert.equal(getWlRound('2025-09-30T00:00:00Z'), 2);
    assert.equal(getWlRound('2024-10-01T00:00:00Z', 3), 3);
});

test('World Link 章節狀態', () => {
    const start = Date.parse('2025-01-01T00:00:00Z');
    const chapter = [{ charId: '1', startAt: iso(start), aggregateAt: iso(start + 10 * HOUR), chapterOrder: 1 }];
    const statusAt = (now: number) => getWlChapterTimings(chapter, now)[0].status;
    assert.equal(statusAt(start - 1), 'not_started');
    assert.equal(statusAt(start + 60_000), 'warming');
    assert.equal(statusAt(start + HOUR), 'active');
    assert.equal(statusAt(start + 10 * HOUR), 'calculating');
    assert.equal(statusAt(start + 11 * HOUR), 'ended');
});

test('倒數文字：超過一天顯示天數', () => {
    assert.equal(formatCountdown(2 * 24 * HOUR + 3 * HOUR + 4 * 60_000 + 5_000), '2天 3小時 4分 5秒');
    assert.equal(formatCountdown(24 * HOUR), '1天 0小時 0分 0秒');
    assert.equal(formatCountdown(24 * HOUR - 1000), '23小時 59分 59秒');
    assert.equal(formatCountdown(0), '0小時 0分 0秒');
    assert.equal(formatCountdown(-1), '即將公佈');
});

test('已結束活動以排名公佈時間為準', () => {
    const now = Date.now();
    const event = (id: number, start: number, aggregate: number, announce: number) => ({
        id, start_at: iso(now + start), aggregate_at: iso(now + aggregate),
        ranking_announce_at: iso(now + announce), closed_at: iso(now + announce),
    });
    const events = [
        event(1, -3 * HOUR, -2 * HOUR, -HOUR),
        event(2, -2 * HOUR, -HOUR, HOUR),
        event(3, -HOUR, HOUR, 2 * HOUR),
        event(4, HOUR, 2 * HOUR, 3 * HOUR),
    ];
    assert.deepEqual(getEndedEvents(events).map(e => e.id), [1]);
});
