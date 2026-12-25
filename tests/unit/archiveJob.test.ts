import { FakeSupabase } from '../fixtures/fakeSupabase';
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { runArchiveJob } from '../../scripts/cron/runJob';

test.before(() => { mock.method(console, 'log', () => {}); });
test.after(() => { mock.restoreAll(); });

const TABLES = ['event_rankings', 'event_border_stats', 'wl_chapter_border_stats'];
const RANKS = [...Array.from({ length: 100 }, (_, i) => i + 1), 200, 300, 400, 500, 1000, 2000, 5000, 10000];
const ANNOUNCE = '2026-12-19T13:00:00.000Z';

type UpstreamRow = { rank: number; score?: number; userId: string; [key: string]: unknown };

/** 假的上游：兩期活動，11 是兩個章節的 World Link */
function upstream() {
    const world = {
        chapters: [21, 22],
        missing: new Set<string>(), // `${活動}:${章節}:${名次}`
        score: 1,
        fail: '',
        requests: [] as string[],
        profile: 'n', // 玩家名稱、卡片、最後遊玩時間
        end: {} as Record<number, string>, // 活動的結算時間
        chapterEnd: {} as Record<number, string>,
        edit: (rows: UpstreamRow[], _event: number, _chapter: number, _border: boolean): UpstreamRow[] => rows,
    };
    const day = (d: number) => `2026-12-${String(d).padStart(2, '0')}T00:00:00.000Z`;
    const list = () => [10, 11].map(id => ({
        id, name: `活動${id}`, start_at: day(1), aggregate_at: world.end[id] ?? day(8),
        ranking_announce_at: ANNOUNCE,
        ...(id === 11 ? { chapters: world.chapters.map(character => (
            { character, start_at: day(1), aggregate_at: world.chapterEnd[character] ?? day(4) })) } : {}),
    }));
    const rows = (event: number, chapter: number, border: boolean) => world.edit(RANKS
        .filter(rank => (rank > 100) === border && !world.missing.has(`${event}:${chapter}:${rank}`))
        .map(rank => ({
            rank, score: (100000 - rank) * world.score, userId: `u${event}-${chapter}-${rank}`,
            name: world.profile, userCard: { card: world.profile }, last_played_at: world.profile,
        })), event, chapter, border);
    const fetch = async (input: any) => {
        const path = new URL(String(input)).pathname;
        world.requests.push(path);
        if (world.fail && path.endsWith(world.fail)) return new Response('', { status: 500 });
        if (path.endsWith('/event/list')) return Response.json(list());
        const [, id, kind] = path.match(/event\/(\d+)\/(top100|border)$/)!;
        const chapters = Number(id) === 11 ? world.chapters : [];
        return Response.json(kind === 'top100' ? {
            player_top_100_rankings: rows(Number(id), -1, false),
            world_link_top_100_rankings: chapters.map(c => ({ character: c, player_top_100_rankings: rows(Number(id), c, false) })),
        } : {
            player_border_rankings: rows(Number(id), -1, true),
            world_link_border_rankings: chapters.map(c => ({ character: c, player_border_rankings: rows(Number(id), c, true) })),
        });
    };
    return { world, fetch: fetch as typeof globalThis.fetch };
}

function setup() {
    const { world, fetch } = upstream();
    const db = new FakeSupabase();
    const clock = { time: Date.parse('2026-12-20T00:00:00.000Z') };
    const eventDetails: Record<string, any> = { 10: { unit: '1', banner: '2', storyType: 'unit_event', '4starcard': '2,3' } };
    // 每次取時間都前進 1 秒，讓歸檔與重算的時間有先後
    const run = (force = false) => runArchiveJob(db as any, {
        fetch, eventDetails, delay: async () => {}, now: () => new Date(clock.time += 1000),
    }, force);
    const loads = () => world.requests.filter(p => p.endsWith('/top100')).map(p => Number(p.split('/').at(-2)));
    const reset = () => { world.requests.length = 0; db.calls.length = 0; db.failWhen = () => false; };
    return { world, db, clock, eventDetails, run, loads, reset };
}

// 一期活動某張表的內容，不含寫入時間與隨玩家目前狀態變動的欄位
const keys = (db: FakeSupabase, table: string, event: number) => db.tables[table]
    .filter(r => r.event_id === event)
    .map(({ id: _, computed_at: _c, last_played_at: _p, raw_user_card: _u, ...r }) => JSON.stringify(r))
    .sort();
const contents = (db: FakeSupabase) => TABLES.flatMap(t => [10, 11].map(e => keys(db, t, e)));
/** 一期活動三張表的原始列（含寫入時間），用來確認完全沒寫過 */
const stored = (db: FakeSupabase, event: number) =>
    structuredClone(TABLES.map(t => db.tables[t].filter(r => r.event_id === event)));
const storedAll = (db: FakeSupabase) => [structuredClone(db.tables.players), stored(db, 10), stored(db, 11)];
const writtenTables = (db: FakeSupabase) => db.writes().map(c => c.table);
const markValid = (db: FakeSupabase, event: number) =>
    Date.parse(db.tables.event_border_stats.find(r => r.event_id === event)?.computed_at) > Date.parse(ANNOUNCE);
const statsRows = (db: FakeSupabase) => db.tables.player_activity_stats.map(({ last_computed_at: _, ...r }) => JSON.stringify(r)).sort();
const recomputed = (db: FakeSupabase) => db.writes().some(c => c.table === 'player_activity_stats' && c.op === 'upsert');

test('首次歸檔；再跑一次有抓上游，但只寫 events，不重算', async () => {
    const t = setup();
    await t.run();
    assert.deepEqual(t.loads(), [11, 10]);
    assert.equal(keys(t.db, 'event_rankings', 11).length, 3 * RANKS.length);
    assert.equal(keys(t.db, 'wl_chapter_border_stats', 11).length, 2);
    assert.ok(recomputed(t.db));

    t.reset();
    await t.run();
    assert.deepEqual(t.loads(), [11, 10]);
    assert.deepEqual(writtenTables(t.db), ['events']);
});

test('手動強制：相同的資料也重寫兩期並重算', async () => {
    const t = setup();
    await t.run();
    const before = [stored(t.db, 10), stored(t.db, 11)];
    t.reset();
    await t.run(true);
    assert.deepEqual(t.loads(), [11, 10]);
    assert.notDeepEqual(stored(t.db, 10), before[0]);
    assert.notDeepEqual(stored(t.db, 11), before[1]);
    assert.ok(recomputed(t.db));
});

const onTop = (event: number, change: (row: UpstreamRow) => UpstreamRow) =>
    (rows: UpstreamRow[], e: number, chapter: number, border: boolean) =>
        e === event && chapter === -1 && !border ? rows.map(change) : rows;

/** 第 3 名被移出榜單，後面的玩家依序遞補 */
const removeThird = onTop(10, row => row.rank < 3 ? row : {
    ...row, score: 100000 - row.rank - 1, userId: row.rank < 100 ? `u10--1-${row.rank + 1}` : 'u-new',
});

test('上游更正：只更新並重算有變的那一期', async () => {
    const cases: [string, number, (t: ReturnType<typeof setup>) => void][] = [
        ['移除玩家使後面遞補', 10, t => { t.world.edit = removeThird; }],
        ['只改分數（不影響統計欄位的名次）', 10, t => { t.world.edit = onTop(10, r => r.rank === 57 ? { ...r, score: r.score! + 1 } : r); }],
        ['只改玩家', 10, t => { t.world.edit = onTop(10, r => r.rank === 57 ? { ...r, userId: 'u-other' } : r); }],
        ['只改活動天數', 10, t => { t.world.end[10] = '2026-12-09T00:00:00.000Z'; }],
        ['只改章節天數', 11, t => { t.world.chapterEnd[22] = '2026-12-05T00:00:00.000Z'; }],
    ];
    for (const [name, event, correct] of cases) {
        const t = setup();
        await t.run();
        const other = event === 10 ? 11 : 10;
        const before = TABLES.map(table => keys(t.db, table, event));
        const untouched = stored(t.db, other);
        correct(t);
        t.reset();
        await t.run();
        assert.notDeepEqual(TABLES.map(table => keys(t.db, table, event)), before, name);
        assert.deepEqual(stored(t.db, other), untouched, name);
        assert.ok(recomputed(t.db), name);

        const expected = setup();
        correct(expected);
        await expected.run();
        assert.deepEqual(contents(t.db), contents(expected.db), name);
        assert.deepEqual(statsRows(t.db), statsRows(expected.db), name);
    }
});

test('已不在榜上的玩家，統計列會消失', async () => {
    const t = setup();
    await t.run();
    const rowsOf = () => t.db.tables.player_activity_stats.filter(r => r.user_id === 'u10--1-3').length;
    assert.ok(rowsOf() > 0);
    t.world.edit = removeThird;
    await t.run();
    assert.equal(rowsOf(), 0);
});

test('公佈 10 天後的更正也抓得到', async () => {
    const t = setup();
    await t.run();
    t.clock.time = Date.parse(ANNOUNCE) + 10 * 86400_000;
    t.world.edit = removeThird;
    t.reset();
    await t.run();
    assert.ok(!t.db.tables.event_rankings.some(r => r.user_id === 'u10--1-3'));
    assert.ok(recomputed(t.db));
});

test('資料庫不完整會自動修好：缺名次、缺章節、缺章節統計列、缺完成記號、記號為 1970', async () => {
    const drop = (table: string, gone: (row: any) => boolean) => (db: FakeSupabase) => {
        db.tables[table] = db.tables[table].filter(r => !gone(r));
    };
    for (const damage of [
        drop('event_rankings', r => r.event_id === 10 && r.rank === 57),
        drop('event_rankings', r => r.event_id === 10 && r.rank === 10000),
        drop('event_rankings', r => r.event_id === 11 && r.chapter_char_id === 22),
        drop('wl_chapter_border_stats', r => r.event_id === 11 && r.chapter_char_id === 22),
        drop('event_border_stats', r => r.event_id === 10),
        (db: FakeSupabase) => { db.tables.event_border_stats.find(r => r.event_id === 10)!.computed_at = new Date(0).toISOString(); },
    ]) {
        const t = setup();
        await t.run();
        const full = contents(t.db);
        damage(t.db);
        t.reset();
        await t.run();
        assert.deepEqual(contents(t.db), full);
        assert.ok(markValid(t.db, 10) && markValid(t.db, 11));
        assert.ok(recomputed(t.db));
    }
});

test('上游本來就缺名次：第二次執行不寫', async () => {
    const t = setup();
    t.world.missing.add('10:-1:2').add('11:21:10000');
    await t.run();
    t.reset();
    await t.run();
    assert.deepEqual(writtenTables(t.db), ['events']);
});

test('只有卡片、最後遊玩時間或玩家名稱不同：不寫、不重算', async () => {
    const t = setup();
    await t.run();
    t.world.profile = 'changed';
    t.reset();
    await t.run();
    assert.deepEqual(writtenTables(t.db), ['events']);
});

const NUMERIC_COLUMNS = ['event_id', 'chapter_char_id', 'rank', 'score', 'duration_days', 'top1', 'top10', 'top50', 'top100',
    ...[200, 300, 400, 500, 1000, 2000, 5000, 10000].map(rank => `border_${rank}`)];

test('數字以字串回傳但值相同：不寫', async () => {
    const t = setup();
    await t.run();
    t.db.textColumns = new Set(NUMERIC_COLUMNS);
    t.reset();
    await t.run();
    assert.deepEqual(writtenTables(t.db), ['events']);
});

test('19 位數的 user_id 只差最後一位：視為不同', async () => {
    const t = setup();
    const id = '7024056264745294593';
    t.world.edit = onTop(10, r => r.rank === 1 ? { ...r, userId: id } : r);
    await t.run();
    const row = t.db.tables.event_rankings.find(r => r.user_id === id)!;
    row.user_id = '7024056264745294594';
    t.reset();
    await t.run();
    assert.equal(row.user_id, id);
});

test('超過 1000 筆排名會分頁讀完再比對', async () => {
    const t = setup();
    t.world.chapters = Array.from({ length: 10 }, (_, i) => 21 + i);
    await t.run();
    assert.ok(keys(t.db, 'event_rankings', 11).length > 1000);
    t.reset();
    await t.run();
    assert.deepEqual(writtenTables(t.db), ['events']);
});

type Damage = (world: ReturnType<typeof upstream>['world']) => void;
const emptied = (event: number, chapters: number[], border: boolean): Damage => world => {
    world.edit = (rows, e, c, b) => e === event && chapters.includes(c) && b === border ? [] : rows;
};
const noScore = (border: boolean): Damage => world => {
    world.edit = (rows, e, _, b) => e === 10 && b === border ? rows.map(({ score: _s, ...r }) => r as UpstreamRow) : rows;
};
const without = (ranks: number[]): Damage => world => { ranks.forEach(rank => world.missing.add(`10:-1:${rank}`)); };
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

/** 有完成記號的資料遇到這個上游回應：不帶 force 在任何寫入前中止 */
async function refused(damage: Damage, name: string) {
    const t = setup();
    await t.run();
    const before = storedAll(t.db);
    t.world.profile = 'changed';
    damage(t.world);
    t.reset();
    await assert.rejects(t.run(), /\[cron\]/, name);
    assert.deepEqual(storedAll(t.db), before, name);
    assert.deepEqual(writtenTables(t.db), ['events'], name);
    return t;
}

test('縮水保護：清單為空或章節消失時中止，force 可通過', async () => {
    const cases: [string, Damage][] = [
        ['一般活動 border 為空', emptied(10, [-1], true)],
        ['World Link border 為空', emptied(11, [-1, 21, 22], true)],
        ['單一章節 top100 為空', emptied(11, [21], false)],
        ['單一章節 border 為空', emptied(11, [21], true)],
        ['整個章節消失', world => { world.chapters = [21]; }],
    ];
    for (const [name, damage] of cases) {
        const t = await refused(damage, name);
        const before = contents(t.db);
        await t.run(true);
        assert.notDeepEqual(contents(t.db), before, name);
    }
});

test('縮水保護：列都在但沒有分數時中止', async () => {
    await refused(noScore(false), 'top100 沒有 score');
    await refused(noScore(true), 'border 沒有 score');
});

test('縮水保護的門檻：前 100 名 90%、名次線 50%', async () => {
    await refused(without(range(90, 100)), '前 100 名剩 89');
    await refused(without([500, 1000, 2000, 5000, 10000]), '名次線剩 3');
    for (const [name, ranks, left] of [
        ['前 100 名剩 90', range(91, 100), RANKS.length - 10],
        ['名次線剩 4', [1000, 2000, 5000, 10000], RANKS.length - 4],
        ['只少名次 5000', [5000], RANKS.length - 1],
    ] as const) {
        const t = setup();
        await t.run();
        without([...ranks])(t.world);
        t.reset();
        await t.run();
        assert.equal(keys(t.db, 'event_rankings', 10).length, left, name);
        assert.ok(recomputed(t.db), name);
    }
});

test('消失的名次與章節會刪除，大量刪除分批進行', async () => {
    const t = setup();
    await t.run();
    t.world.chapters = [21];
    t.world.missing.add('10:-1:5000');
    for (let rank = 1; rank <= 100; rank++) t.world.missing.add(`11:-1:${rank}`);
    t.world.missing.delete('11:-1:1');
    t.reset();
    await t.run(true);
    assert.equal(keys(t.db, 'event_rankings', 10).length, RANKS.length - 1);
    assert.equal(keys(t.db, 'event_rankings', 11).length, RANKS.length + 9);
    assert.equal(keys(t.db, 'wl_chapter_border_stats', 11).length, 1);
    // 活動 11 有 108 + 99 筆舊列，超過單批上限
    const deletes = t.db.calls.filter(c => c.table === 'event_rankings' && c.op === 'delete');
    assert.equal(deletes.length, 3); // 活動 11 分兩批，活動 10 一批
});

/** 跑一次取得總呼叫次數，再讓每一次呼叫輪流失敗 */
async function eachFailure(prepare: () => Promise<ReturnType<typeof setup>>, force: boolean,
    check: (t: ReturnType<typeof setup>, before: string[][], n: number) => Promise<void>, atEveryCall?: (t: ReturnType<typeof setup>) => void) {
    const probe = await prepare();
    await probe.run(force);
    const total = probe.db.calls.length;
    assert.ok(total > 10);
    for (let n = 0; n < total; n++) {
        const t = await prepare();
        const before = contents(t.db);
        t.db.failWhen = (_, index) => { atEveryCall?.(t); return index === n; };
        await assert.rejects(t.run(force), `第 ${n} 次呼叫`);
        atEveryCall?.(t);
        t.reset();
        await check(t, before, n);
    }
}

test('首次歸檔任一步失敗：下一次排程補齊資料與統計', async () => {
    const good = setup();
    await good.run();
    await eachFailure(async () => setup(), false, async (t, _, n) => {
        await t.run();
        assert.deepEqual(contents(t.db), contents(good.db), `第 ${n} 次呼叫`);
        assert.deepEqual(statsRows(t.db), statsRows(good.db), `第 ${n} 次呼叫`);
    });
});

/** 已歸檔舊資料後上游改變；另備不中斷地更新完成的結果 */
async function overwrite(change: (t: ReturnType<typeof setup>) => void) {
    const prepare = async () => {
        const t = setup();
        await t.run();
        change(t);
        t.reset();
        return t;
    };
    const old = setup();
    await old.run();
    const next = await prepare();
    await next.run(true);
    const floor = contents(old.db).map((rows, i) => Math.min(rows.length, contents(next.db)[i].length));
    const atEveryCall = (t: ReturnType<typeof setup>) => contents(t.db).forEach((rows, i) =>
        assert.ok(rows.length >= floor[i], `資料比舊狀態與新狀態都少 (${i})`));
    const assertNew = (t: ReturnType<typeof setup>, name: string) => {
        assert.deepEqual(contents(t.db), contents(next.db), name);
        assert.deepEqual(statsRows(t.db), statsRows(next.db), name);
    };
    return { prepare, old, next, atEveryCall, assertNew };
}

test('覆寫任一步失敗（變更在保護範圍內）：下一次不帶 force 修成新資料', async () => {
    const o = await overwrite(t => {
        t.world.score = 2;
        t.world.edit = onTop(10, r => r.rank === 57 ? { ...r, userId: 'u-other' } : r);
        t.world.missing.add('10:-1:5000').add('11:-1:300');
    });
    await eachFailure(o.prepare, false, async (t, _, n) => {
        await t.run();
        o.assertNew(t, `第 ${n} 次呼叫`);
    }, o.atEveryCall);
});

test('覆寫任一步失敗（章節消失）：依失敗後的狀態修好、被保護擋下或不再重寫', async () => {
    const o = await overwrite(t => {
        t.world.score = 2;
        t.world.chapters = [21];
    });
    const of11 = (db: FakeSupabase) => TABLES.map(table => keys(db, table, 11));
    const seen = new Set<string>();
    await eachFailure(o.prepare, true, async (t, _, n) => {
        const name = `第 ${n} 次呼叫`;
        const data = JSON.stringify(of11(t.db));
        if (!markValid(t.db, 11)) {
            seen.add('記號已撤銷');
            await t.run();
        } else if (data === JSON.stringify(of11(o.old.db))) {
            seen.add('記號有效、舊資料');
            const before = stored(t.db, 11);
            await assert.rejects(t.run(), /\[cron\]/, name);
            assert.deepEqual(stored(t.db, 11), before, name);
            await t.run(true);
        } else {
            seen.add('記號有效、新資料');
            assert.equal(data, JSON.stringify(of11(o.next.db)), name);
            const before = stored(t.db, 11);
            await t.run();
            assert.deepEqual(stored(t.db, 11), before, name);
        }
        o.assertNew(t, name);
    }, o.atEveryCall);
    assert.equal(seen.size, 3);
});

test('上游抓取失敗不寫任何活動資料', async () => {
    for (const fail of ['/event/11/top100', '/event/11/border']) {
        const t = setup();
        await t.run();
        const before = contents(t.db);
        t.world.fail = fail;
        t.reset();
        await assert.rejects(t.run(true));
        assert.deepEqual(contents(t.db), before);
        assert.deepEqual(t.db.writes().map(c => c.table), ['events']);
    }
});

test('保護條件：解析出 0 筆或章節全失時在寫入前中止', async () => {
    for (const damage of [
        (t: ReturnType<typeof setup>) => RANKS.forEach(r => [-1, 21, 22].forEach(c => t.world.missing.add(`11:${c}:${r}`))),
        (t: ReturnType<typeof setup>) => { t.world.chapters = []; },
    ]) {
        const t = setup();
        await t.run();
        const before = contents(t.db);
        damage(t);
        // 章節清單仍宣告兩章，但排名裡沒有章節資料
        if (t.world.chapters.length === 0) t.world.chapters = [99];
        RANKS.forEach(r => t.world.missing.add(`11:99:${r}`));
        t.reset();
        await assert.rejects(t.run(true), /\[cron\]/);
        assert.deepEqual(contents(t.db), before);
        assert.deepEqual(t.db.writes().map(c => c.table), ['events']);
    }
});

test('例外一：歸檔成功但重算失敗，下次不重寫仍補算', async () => {
    const t = setup();
    t.db.failWhen = call => call.table === 'player_activity_stats' && call.op === 'upsert';
    await assert.rejects(t.run());
    t.reset();
    await t.run();
    assert.ok(!writtenTables(t.db).includes('event_rankings'));
    assert.ok(recomputed(t.db));
    assert.ok(t.db.tables.player_activity_stats.length > 0);
});

test('例外二：統計相關屬性變更要重算，重算失敗下次仍補算', async () => {
    for (const [field, value] of [['unit', '2'], ['banner', '7'], ['4starcard', '9'], ['storyType', 'mixed_event']]) {
        const t = setup();
        await t.run();
        const before = statsRows(t.db);
        t.eventDetails[10][field] = value;
        t.db.failWhen = call => call.table === 'player_activity_stats' && call.op === 'upsert';
        t.db.calls.length = 0;
        await assert.rejects(t.run(), field);
        t.reset();
        await t.run();
        assert.ok(!writtenTables(t.db).includes('event_rankings'), field);
        assert.ok(recomputed(t.db), field);
        assert.notDeepEqual(statsRows(t.db), before, field);
        t.reset();
        await t.run();
        assert.ok(!recomputed(t.db), field);
    }
});

test('與統計無關的屬性變更不重算', async () => {
    const t = setup();
    await t.run();
    t.eventDetails[10].tag = 'x';
    t.reset();
    await t.run();
    assert.ok(!recomputed(t.db));
});

