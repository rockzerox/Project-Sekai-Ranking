import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

interface HeaderRule { source: string; headers: { key: string; value: string }[] }

const config = JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8')) as { headers: HeaderRule[] };

test('只有 /assets/ 下的建置檔快取一年且不可變，index.html 不受影響', () => {
    assert.deepEqual(config.headers, [{
        source: '/assets/(.*)',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
    }]);
});
