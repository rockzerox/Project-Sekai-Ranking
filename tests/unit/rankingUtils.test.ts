import { test } from 'node:test';
import assert from 'node:assert/strict';
import { limitToTop100, selectChartPoints, sortRankings, getCompetitiveStats } from '../../src/utils/rankingUtils';
import type { RankEntry } from '../../src/types';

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

const stat = (count: number) => ({ count, score: 0, speed: 0, average: 0 });
const player = (rank: number, score: number, lastPlayedAt = '', count = 0): RankEntry => ({
    rank, score, lastPlayedAt,
    user: { id: String(rank), username: '', display_name: '', avatar: '', supporter_tier: 0 },
    stats: { last1h: stat(count), last3h: stat(0), last24h: stat(0) },
});

test('排序由大到小；沒有最後上線時間的排最後；不改動原陣列', () => {
    const list = [player(1, 10, '', 1), player(2, 30, '2026-01-01T00:00:00Z', 3), player(3, 20, '2026-02-01T00:00:00Z', 2)];
    const ranks = (option: Parameters<typeof sortRankings>[1]) => sortRankings(list, option, 2).map(e => e.rank);
    assert.deepEqual(ranks('score'), [2, 3, 1]);
    assert.deepEqual(ranks('dailyAvg'), [2, 3, 1]);
    assert.deepEqual(ranks('lastPlayedAt'), [3, 2, 1]);
    assert.deepEqual(ranks('last1h_count'), [2, 3, 1]);
    assert.deepEqual(list.map(e => e.rank), [1, 2, 3]);
});

test('統計卡：未滿 100 筆不顯示前百；缺名次的精彩片段顯示 —', () => {
    assert.equal(getCompetitiveStats([player(1, 10)], false), null);
    const top = Array.from({ length: 100 }, (_, i) => player(i + 1, 1000 - i));
    assert.deepEqual(getCompetitiveStats(top, false)!.stats.map(s => s.label), ['T1/T10', 'T10/T50', 'T50/T100', 'T50-100 CV']);
    const [first, second] = getCompetitiveStats([player(100, 300), player(200, 200)], true)!.stats;
    assert.deepEqual(first, { label: 'T100/T200', diff: 100, ratio: '1.5', color: 'text-yellow-500' });
    assert.deepEqual(second, { label: 'T200/T300', diff: 200, ratio: '—', color: 'text-slate-600' });
});
