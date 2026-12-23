import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// 這些檔案一匯入就會對正式資料庫執行寫入，任何測試都不得匯入
const ENTRY = /(cron-runner|scripts\/maintenance\/|\/maintenance\/|scripts\/_client)/;
const SPECIFIER = /(?:\bfrom\s+|\bimport\s*\(\s*|\brequire\s*\(\s*|^\s*import\s+)['"`]([^'"`]+)['"`]/gm;

test('tests/ 沒有匯入 scripts/ 的進入點', () => {
    const root = join(__dirname, '..');
    const files = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter(f => /\.[cm]?[jt]sx?$/.test(f));
    assert.ok(files.length > 10);
    const bad = files.flatMap(file => [...readFileSync(join(root, file), 'utf8').matchAll(SPECIFIER)]
        .filter(m => ENTRY.test(m[1].replace(/\\/g, '/')))
        .map(m => `${file}: ${m[1]}`));
    assert.deepEqual(bad, []);
});
