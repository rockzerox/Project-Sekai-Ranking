import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculateCV, calculateMean, calculateMedian, formatScoreForChart, formatScoreToChinese } from '../../src/utils/mathUtils';

test('平均、中位數、變異係數', () => {
    assert.equal(calculateMean([1, 2, 4]), 2);
    assert.equal(calculateMedian([4, 1, 3, 2]), 3);
    assert.equal(calculateCV([10, 10, 10]), 0);
    assert.equal(calculateCV([]), 0);
});

test('分數格式化為億萬', () => {
    assert.equal(formatScoreToChinese(123_456_789), '約 1 億 2,345 萬');
    assert.equal(formatScoreToChinese(9_999), '9,999');
    assert.equal(formatScoreForChart(100_000_000), '1億');
    assert.equal(formatScoreForChart(25_000), '2萬');
});
