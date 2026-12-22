import { test } from 'node:test';
import assert from 'node:assert/strict';
import { quoteBigInts as fromSrc } from '../../src/utils/bigInt';
import { quoteBigInts as fromApi } from '../../api/_lib/upstream';

// 前端與伺服器各有一份，用同一組案例檢查
const CASES: [string, string][] = [
    ['{"userId":7024056264745294593}', '{"userId": "7024056264745294593"}'],
    ['{"a" : 123456789012345, "b":-123456789012345}', '{"a": "123456789012345", "b": "-123456789012345"}'],
    ['{"a":123456789012345\n}', '{"a": "123456789012345"\n}'],
    ['{"a":12345678901234,"score":237656944}', '{"a":12345678901234,"score":237656944}'],
    ['{"a":"7024056264745294593"}', '{"a":"7024056264745294593"}'],
    ['{"a":123456789012345.5}', '{"a":123456789012345.5}'],
    ['[7024056264745294593]', '[7024056264745294593]'],
    ['', ''],
];

for (const [name, quote] of [['src', fromSrc], ['api', fromApi]] as const) {
    test(`大整數加引號（${name}）`, () => {
        for (const [input, expected] of CASES) {
            assert.equal(quote(input), expected, input);
            // 全域比對的正規表示式重複呼叫結果相同
            assert.equal(quote(input), expected, input);
        }
    });
}
