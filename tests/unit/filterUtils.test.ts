import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchesEventFilters, summaryToDetail } from '../../src/utils/filterUtils';
import type { EventFilterState } from '../../src/components/ui/EventFilterGroup';
import type { EventDetail, EventSummary } from '../../src/types';

const NONE: EventFilterState = {
    unit: 'all', banner: 'all', type: 'all', storyType: 'all', cardType: 'all', fourStar: 'all', theme: 'all'
};
const DETAIL: EventDetail = {
    unit: '1', type: 'marathon', banner: '2', storyType: 'unit_event', cardType: 'limited',
    '4starcard': '2,24-1,4', tag: 'new_year'
};
const match = (filters: Partial<EventFilterState>, detail: Partial<EventDetail> | undefined = DETAIL) =>
    matchesEventFilters({ ...NONE, ...filters }, detail);

// 每種條件：符合的值、不符合的值
const KINDS: [keyof EventFilterState, string, string][] = [
    ['unit', '1', '2'],
    ['banner', '2', '3'],
    ['type', 'marathon', 'world_link'],
    ['storyType', 'unit_event', 'mixed_event'],
    ['cardType', 'limited', 'permanent'],
    ['theme', 'new_year', 'bride'],
    ['fourStar', '24', '1'],
];

test('沒有條件時全部符合，包含沒有資料的活動', () => {
    assert.equal(match({}), true);
    assert.equal(matchesEventFilters(NONE, undefined), true);
});

test('各種條件單獨使用', () => {
    for (const [key, hit, miss] of KINDS) {
        assert.equal(match({ [key]: hit }), true, key);
        assert.equal(match({ [key]: miss }), false, key);
        assert.equal(matchesEventFilters({ ...NONE, [key]: hit }, undefined), false, key);
    }
});

test('組合條件要全部符合', () => {
    const all = Object.fromEntries(KINDS.map(([key, hit]) => [key, hit]));
    assert.equal(match(all), true);
    for (const [key, , miss] of KINDS) assert.equal(match({ ...all, [key]: miss }), false, key);
    for (const [a, hitA] of KINDS) {
        for (const [b, hitB, missB] of KINDS) {
            if (a === b) continue;
            assert.equal(match({ [a]: hitA, [b]: hitB }), true, `${a}+${b}`);
            assert.equal(match({ [a]: hitA, [b]: missB }), false, `${a}+${b}`);
        }
    }
});

test('四星比對角色編號整段，含帶後綴的卡', () => {
    for (const id of ['2', '24', '4']) assert.equal(match({ fourStar: id }), true, id);
    for (const id of ['1', '22']) assert.equal(match({ fourStar: id }), false, id);
    assert.equal(match({ fourStar: '2' }, { ...DETAIL, '4starcard': undefined }), false);
    assert.equal(match({ fourStar: '2' }, { ...DETAIL, '4starcard': '24-1' }), false);
});

test('活動清單欄位：團體、Banner（缺值時取第一張四星）與四星', () => {
    const event = { unit_id: 3, banner: null, four_star_cards: ['10-1', 9] } as unknown as EventSummary;
    const detail = summaryToDetail(event);
    for (const filters of [{ unit: '3' }, { banner: '10' }, { fourStar: '9' }, { fourStar: '10' }]) {
        assert.equal(match(filters, detail), true, JSON.stringify(filters));
    }
    assert.equal(match({ banner: '9' }, detail), false);
    assert.equal(match({ banner: '5' }, summaryToDetail({ ...event, banner: 5 })), true);
});
