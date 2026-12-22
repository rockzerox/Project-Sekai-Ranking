import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatWlRoundLabel, getDefaultWlRound, getWlRounds } from '../../src/utils/wlRounds';

const info = (round: number) => ({ round, chorder: [], chDavg: 3, isfinal: false });
const details = { 10: info(2), 20: info(1), 30: info(2), 40: info(3), 41: info(3) };

test('輪次清單不重複、由小到大', () => {
    assert.deepEqual(getWlRounds(details), [1, 2, 3]);
    assert.deepEqual(getWlRounds({}), []);
});

test('最新一輪只有尚未開始（沒有統計）的活動時，預設前一輪', () => {
    assert.equal(getDefaultWlRound(details, [10, 20, 30]), 2);
});

test('第四輪以後不需改程式', () => {
    const more = { ...details, 50: info(4) };
    assert.deepEqual(getWlRounds(more), [1, 2, 3, 4]);
    assert.equal(getDefaultWlRound(more, [20, 50]), 4);
    assert.equal(formatWlRoundLabel(4), '第四輪 (Round 4)');
});

test('沒有任何統計時取最新一輪；沒有活動時沒有預設', () => {
    assert.equal(getDefaultWlRound(details, []), 3);
    assert.equal(getDefaultWlRound(details, [999]), 3);
    assert.equal(getDefaultWlRound({}, [10]), undefined);
});

test('輪次名稱', () => {
    assert.equal(formatWlRoundLabel(1), '第一輪 (Round 1)');
    assert.equal(formatWlRoundLabel(10), '第十輪 (Round 10)');
    assert.equal(formatWlRoundLabel(21), '第二十一輪 (Round 21)');
});
