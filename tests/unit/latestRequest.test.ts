import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLatestTracker } from '../../src/hooks/useLatestRequest';

test('只有最後開始的請求算最新', () => {
    const begin = createLatestTracker();
    const first = begin();
    assert.equal(first(), true);
    const second = begin();
    assert.equal(first(), false);
    assert.equal(second(), true);
});

test('各個追蹤器互不影響', () => {
    const first = createLatestTracker()();
    createLatestTracker()();
    assert.equal(first(), true);
});
