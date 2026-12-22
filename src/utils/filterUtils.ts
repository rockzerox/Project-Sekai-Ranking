
import { UNIT_ORDER, UNIT_MASTER, PLAYABLE_CHARACTERS } from '../config/constants';
import type { EventFilterState } from '../components/ui/EventFilterGroup';
import type { EventDetail, EventSummary } from '../types';

/** 一期活動是否符合所有篩選條件（'all' 代表不篩） */
export const matchesEventFilters = (filters: EventFilterState, detail: Partial<EventDetail> | undefined): boolean => {
    const is = (wanted: string, actual: string | undefined) => wanted === 'all' || actual === wanted;
    return is(filters.unit, detail?.unit)
        && is(filters.banner, detail?.banner)
        && is(filters.type, detail?.type)
        && is(filters.storyType, detail?.storyType)
        && is(filters.cardType, detail?.cardType)
        && is(filters.theme, detail?.tag)
        && (filters.fourStar === 'all'
            || (detail?.['4starcard']?.split(',') ?? []).some(card => card.split('-')[0] === filters.fourStar));
};

/** 把活動清單的欄位轉成篩選用的形狀（清單沒有類型、劇情、卡池與主題） */
export const summaryToDetail = (e: EventSummary): Partial<EventDetail> => ({
    unit: e.unit_id?.toString(),
    banner: e.banner?.toString() || e.four_star_cards?.[0]?.toString().split('-')[0],
    '4starcard': e.four_star_cards?.join(','),
});

export const getUnitOptions = (allLabel: string | null = '團體') => {
    const options = UNIT_ORDER.filter(id => id !== "99").map(id => ({ value: id, label: UNIT_MASTER[id].name }));
    return allLabel ? [{ value: 'all', label: allLabel }, ...options] : options;
};

export const getBannerOptions = (allLabel: string | null = 'Banner') => {
    const options = PLAYABLE_CHARACTERS.map(char => ({ 
        value: char.id, 
        label: char.name,
        style: { color: char.color }
    }));
    return allLabel ? [{ value: 'all', label: allLabel }, ...options] : options;
};

export const getFourStarOptions = (allLabel: string | null = '四星') => {
    const options = PLAYABLE_CHARACTERS.map(char => ({ 
        value: char.id, 
        label: char.name,
        style: { color: char.color }
    }));
    return allLabel ? [{ value: 'all', label: allLabel }, ...options] : options;
};

export const getEventTypeOptions = (allLabel: string | null = '活動類型') => {
    const options = [{ value: 'marathon', label: '馬拉松' }, { value: 'cheerful_carnival', label: '歡樂嘉年華' }, { value: 'world_link', label: 'World Link' }];
    return allLabel ? [{ value: 'all', label: allLabel }, ...options] : options;
};

export const getStoryTypeOptions = (allLabel: string | null = '劇情') => {
    const options = [{ value: 'unit_event', label: '箱活' }, { value: 'mixed_event', label: '混活' }, { value: 'world_link', label: 'World Link' }];
    return allLabel ? [{ value: 'all', label: allLabel }, ...options] : options;
};

export const getCardTypeOptions = (allLabel: string | null = '卡池類型') => {
    const options = [{ value: 'permanent', label: '常駐' }, { value: 'limited', label: '限定' }, { value: 'special_limited', label: '特殊限定' }];
    return allLabel ? [{ value: 'all', label: allLabel }, ...options] : options;
};

export const getThemeOptions = (allLabel: string | null = '主題活動') => {
    const options = [
        { value: 'new_year', label: '新年' },
        { value: 'valentine', label: '情人節' },
        { value: 'white_day', label: '白情' },
        { value: 'half_anniversary', label: '半週年' },
        { value: 'bride', label: '婚約' },
        { value: 'anniversary', label: '週年' }
    ];
    return allLabel ? [{ value: 'all', label: allLabel }, ...options] : options;
};
