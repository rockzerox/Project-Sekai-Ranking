import { FakeSupabase, type Row } from '../fixtures/fakeSupabase';
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { arePlayerStatsStale, markPlayerStatsStale, recomputeAllPlayerStats } from '../../api/_lib/statsService';

test.before(() => { mock.method(console, 'log', () => {}); });
test.after(() => { mock.restoreAll(); });

const NOW = new Date('2026-12-20T00:00:00.000Z');
const OLD = '2026-12-01T00:00:00.000Z';
const run = (db: FakeSupabase) => recomputeAllPlayerStats(db as any, () => NOW);

const events: Row[] = [
    { id: 1, unit_id: 1, story_type: 'unit_event', banner: '2', four_star_cards: ['2', '24-1', '4'] },
    { id: 2, unit_id: null, story_type: null, banner: '-', four_star_cards: null },
    { id: 3, unit_id: 99, story_type: 'world_link', banner: '14-2', four_star_cards: ['14', '-'] },
    { id: 4, unit_id: 2, story_type: 'mixed_event', banner: null, four_star_cards: [] },
];
// 每期總榜 100 人（另含 200 名與章節榜，都不該計入）；400 個不同玩家讓寫入超過一批
const rankings: Row[] = events.flatMap(e => [
    ...Array.from({ length: 100 }, (_, i) => ({ event_id: e.id, chapter_char_id: -1, rank: i + 1, user_id: `u${(e.id * 100 + i) % 400}` })),
    { event_id: e.id, chapter_char_id: -1, rank: 200, user_id: 'border-only' },
    { event_id: e.id, chapter_char_id: 5, rank: 1, user_id: 'chapter-only' },
]);
const stale = { user_id: 'ghost', dimension_type: 'all', dimension_id: 0, top100_count: 9, specific_rank_counts: {}, last_computed_at: OLD };
const outdated = { user_id: 'u100', dimension_type: 'all', dimension_id: 0, top100_count: 50, specific_rank_counts: {}, last_computed_at: OLD };
const seed = () => new FakeSupabase({
    events, event_rankings: rankings, player_activity_stats: [stale, outdated],
    event_border_stats: [{ event_id: 4, computed_at: '2026-12-10T00:00:00.000Z' }],
});

/** 改寫前的計算方式（照抄），作為對照 */
function reference(): Row[] {
    const STORY: Record<string, number> = { unit_event: 1, mixed_event: 2, world_link: 3 };
    const card = (s: string | null) => {
        if (!s || s === '-') return null;
        const n = parseInt(s.split('-')[0], 10);
        return isNaN(n) ? null : n;
    };
    const out = new Map<string, Row>();
    const add = (user_id: string, dimension_type: string, dimension_id: number, rank: number) => {
        const key = `${user_id}|${dimension_type}|${dimension_id}`;
        const row = out.get(key) ?? { user_id, dimension_type, dimension_id, top100_count: 0, specific_rank_counts: {} };
        row.top100_count += 1;
        row.specific_rank_counts[rank] = (row.specific_rank_counts[rank] || 0) + 1;
        out.set(key, row);
    };
    for (const ev of events) {
        for (const { user_id: uid, rank } of rankings.filter(r => r.event_id === ev.id && r.chapter_char_id === -1 && r.rank <= 100)) {
            add(uid, 'all', 0, rank);
            if (ev.unit_id !== null && ev.unit_id !== undefined) add(uid, 'unit_id', ev.unit_id, rank);
            add(uid, 'story_type', ev.story_type ? STORY[ev.story_type] || 99 : 99, rank);
            const banner = card(ev.banner);
            if (banner !== null) add(uid, 'banner', banner, rank);
            if (Array.isArray(ev.four_star_cards)) {
                for (const c of ev.four_star_cards) {
                    const id = card(c);
                    if (id !== null) add(uid, 'four_star_cards', id, rank);
                }
            }
        }
    }
    return [...out.values()];
}

const sorted = (rows: Row[]) => rows
    .map(({ last_computed_at: _, ...r }) => r)
    .sort((a, b) => `${a.user_id}|${a.dimension_type}|${a.dimension_id}`.localeCompare(`${b.user_id}|${b.dimension_type}|${b.dimension_id}`));

test('結果與改寫前相同，過期列消失，時間一致', async () => {
    const db = seed();
    await run(db);
    const rows = db.tables.player_activity_stats;
    assert.ok(rows.length > 1000);
    assert.deepEqual(sorted(rows), sorted(reference()));
    assert.deepEqual([...new Set(rows.map(r => r.last_computed_at))], [NOW.toISOString()]);
    assert.equal(await arePlayerStatsStale(db as any), false);
});

test('任何一步失敗都拋出且不刪除任何列，下一次重算修好', async () => {
    const probe = seed();
    await run(probe);
    assert.equal(probe.calls.at(-1)!.op, 'delete');
    for (let n = 0; n < probe.calls.length; n++) {
        const db = seed();
        db.failWhen = (_, index) => index === n;
        await assert.rejects(run(db), `第 ${n} 次呼叫`);
        const keys = db.tables.player_activity_stats.map(r => r.user_id);
        assert.ok(keys.includes('ghost'), `第 ${n} 次呼叫失敗後舊列不見了`);
        assert.equal(await arePlayerStatsStale(db as any), true, `第 ${n} 次呼叫失敗後應仍判定為落後`);
        db.failWhen = () => false;
        await run(db);
        assert.deepEqual(sorted(db.tables.player_activity_stats), sorted(reference()));
    }
});

test('過期記號只有完整重算成功才消除', async () => {
    const db = seed();
    await run(db);
    await markPlayerStatsStale(db as any);
    assert.equal(await arePlayerStatsStale(db as any), true);
    let upserts = 0;
    db.failWhen = call => call.op === 'upsert' && ++upserts === 2;
    await assert.rejects(run(db));
    assert.equal(await arePlayerStatsStale(db as any), true);
    db.failWhen = () => false;
    await run(db);
    assert.equal(await arePlayerStatsStale(db as any), false);
});

test('空的或小得不合理的結果：拋出且不寫不刪', async () => {
    const many = Array.from({ length: 5000 }, (_, i) => ({ ...stale, user_id: `old${i}` }));
    for (const db of [
        new FakeSupabase({ event_rankings: rankings, player_activity_stats: [stale] }),
        new FakeSupabase({ events, player_activity_stats: [stale] }),
        new FakeSupabase({ events, event_rankings: rankings, player_activity_stats: many }),
    ]) {
        await assert.rejects(run(db));
        assert.equal(db.writes().length, 0);
    }
});

test('超過一頁的活動清單與排名都讀完', async () => {
    const lots = Array.from({ length: 1001 }, (_, i) => ({ id: i + 1, unit_id: 1, story_type: null, banner: null, four_star_cards: null }));
    const db = new FakeSupabase({ events: lots, event_rankings: lots.map(e => ({ event_id: e.id, chapter_char_id: -1, rank: 1, user_id: 'u' })) });
    await run(db);
    assert.equal(db.tables.player_activity_stats.find(r => r.dimension_type === 'all')!.top100_count, 1001);
});
