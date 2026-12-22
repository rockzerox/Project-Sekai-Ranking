import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ENERGY_SCALING } from '../../src/config/energyScaling';

test('火數倍率表 0–10', () => {
    assert.deepEqual(ENERGY_SCALING, {
        0: 1, 1: 5, 2: 10, 3: 15, 4: 20, 5: 25, 6: 27, 7: 29, 8: 31, 9: 33, 10: 35
    });
});
