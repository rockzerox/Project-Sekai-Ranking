import { FakeSupabase } from '../fixtures/fakeSupabase';
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { runArchiveJob } from '../../scripts/cron/runJob';

test.before(() => { mock.method(console, 'log', () => {}); });
test.after(() => { mock.restoreAll(); });

const RANKS = [...Array.from({ length: 100 }, (_, i) => i + 1), 200, 300, 400, 500, 1000, 2000, 5000, 10000];
const ANNOUNCE = '2026-12-19T13:00:00.000Z';

/** 假的上游：兩期活動，11 是兩個章節的 World Link */
function upstream() {
    const world = {
        chapters: [21, 22],
        missing: new Set<string>(), // `${活動}:${章節}:${名次}`
        score: 1,
        fail: '',
        requests: [] as string[],
    };
    const list = () => [10, 11].map(id => ({
        id, name: `活動${id}`, start_at: '2026-12-01T00:00:00.000Z', aggregate_at: '2026-12-08T00:00:00.000Z',
        ranking_announce_at: ANNOUNCE,
        ...(id === 11 ? { chapters: world.chapters.map(character => ({ character })) } : {}),
    }));
    const rows = (event: number, chapter: number, border: boolean) => RANKS
        .filter(rank => (rank > 100) === border && !world.missing.has(`${event}:${chapter}:${rank}`))
        .map(rank => ({ rank, score: (100000 - rank) * world.score, userId: `u${event}-${chapter}-${rank}`, name: 'n' }));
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

const keys = (db: FakeSupabase, table: string, event: number) => db.tables[table]
    .filter(r => r.event_id === event)
    .map(r => `${r.chapter_char_id ?? ''}:${r.rank ?? ''}:${r.score ?? r.top1}`)
    .sort();
const TABLES = ['event_rankings', 'event_border_stats', 'wl_chapter_border_stats'];
const contents = (db: FakeSupabase) => TABLES.flatMap(t => [10, 11].map(e => keys(db, t, e)));
const statsRows = (db: FakeSupabase) => db.tables.player_activity_stats.map(({ last_computed_at: _, ...r }) => JSON.stringify(r)).sort();
const recomputed = (db: FakeSupabase) => db.writes().some(c => c.table === 'player_activity_stats' && c.op === 'upsert');

test('首次歸檔；之後資料完整就跳過歸檔與重算', async () => {
    const t = setup();
    await t.run();
    assert.deepEqual(t.loads(), [11, 10]);
    assert.equal(keys(t.db, 'event_rankings', 11).length, 3 * RANKS.length);
    assert.equal(keys(t.db, 'wl_chapter_border_stats', 11).length, 2);
    assert.ok(recomputed(t.db));

    t.reset();
    await t.run();
    assert.deepEqual(t.loads(), []);
    assert.deepEqual(t.db.writes().map(c => c.table), ['events']);
});

test('手動強制：完整的資料也重灌並重算', async () => {
    const t = setup();
    await t.run();
    t.reset();
    await t.run(true);
    assert.deepEqual(t.loads(), [11, 10]);
    assert.ok(recomputed(t.db));
});

test('資料不完整會修補：缺名次、缺章節、沒有完成記號', async () => {
    for (const damage of [
        (db: FakeSupabase) => { db.tables.event_rankings = db.tables.event_rankings.filter(r => !(r.event_id === 10 && r.rank === 57)); },
        (db: FakeSupabase) => { db.tables.event_rankings = db.tables.event_rankings.filter(r => !(r.event_id === 10 && r.rank === 10000)); },
        (db: FakeSupabase) => { db.tables.event_rankings = db.tables.event_rankings.filter(r => !(r.event_id === 11 && r.chapter_char_id === 22)); },
        (db: FakeSupabase) => { db.tables.event_border_stats = db.tables.event_border_stats.filter(r => r.event_id !== 10); },
    ]) {
        const t = setup();
        await t.run();
        const full = contents(t.db);
        damage(t.db);
        t.reset();
        await t.run();
        assert.equal(t.loads().length, 1);
        assert.deepEqual(contents(t.db), full);
        assert.ok(recomputed(t.db));
    }
});

test('上游本來就缺名次：公佈 3 天內重試，之後歸檔過一次就停止', async () => {
    const t = setup();
    t.world.missing.add('10:-1:2').add('11:21:10000');
    await t.run();
    t.reset();
    await t.run();
    assert.deepEqual(t.loads(), [11, 10]);

    t.clock.time = Date.parse(ANNOUNCE) + 4 * 86400_000;
    t.reset();
    await t.run();
    assert.deepEqual(t.loads(), [11, 10]); // 超過期限後最後再抓一次
    t.reset();
    await t.run();
    assert.deepEqual(t.loads(), []);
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

test('覆寫既有資料任一步失敗：任何時刻都不比舊狀態與新狀態少，下一次修好', async () => {
    const change = (t: ReturnType<typeof setup>) => {
        t.world.score = 2;
        t.world.chapters = [21];
        t.world.missing.add('10:-1:5000').add('11:-1:300');
    };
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

    await eachFailure(prepare, true, async (t, _, n) => {
        await t.run();
        // 撤銷記號前就失敗的期別仍是完整的舊資料；其餘應修成新資料
        const now = contents(t.db);
        const isOld = contents(old.db), isNew = contents(next.db);
        now.forEach((rows, i) => assert.ok(
            JSON.stringify(rows) === JSON.stringify(isNew[i]) || JSON.stringify(rows) === JSON.stringify(isOld[i]),
            `第 ${n} 次呼叫後殘留混合資料 (${i})`));
    }, atEveryCall);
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

test('例外一：歸檔成功但重算失敗，下次不重灌仍補算', async () => {
    const t = setup();
    t.db.failWhen = call => call.table === 'player_activity_stats' && call.op === 'upsert';
    await assert.rejects(t.run());
    t.reset();
    await t.run();
    assert.deepEqual(t.loads(), []);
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
        assert.deepEqual(t.loads(), [], field);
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

