import { test } from 'node:test';
import assert from 'node:assert/strict';
import { limitToTop100, selectChartPoints } from '../../src/utils/rankingUtils';

const points = [
    { rank: 3, value: 0 },
    { rank: 1, value: 5 },
    { rank: 2, value: NaN },
    { rank: 200, value: 9 },
    { rank: 100, value: 1 },
];
const ranks = (list: { rank: number }[]) => list.map(p => p.rank);

test('統計序列保留 0，排除無法計算的值', () => {
    assert.deepEqual(ranks(selectChartPoints(points, 'default')), [1, 3, 100]);
});

test('分數序列排除 0 以下的值', () => {
    assert.deepEqual(ranks(selectChartPoints(points, 'live')), [1, 100]);
    assert.deepEqual(ranks(selectChartPoints(points, 'highlights')), [100, 200]);
});

test('前百限制排除邊界榜名次', () => {
    assert.deepEqual(ranks(limitToTop100([{ rank: 100 }, { rank: 101 }, { rank: 1 }])), [100, 1]);
});
