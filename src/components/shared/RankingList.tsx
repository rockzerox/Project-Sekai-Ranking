
import React from 'react';
import { RankEntry, SortOption, CardsMap } from '../../types';
import RankingItem from '../../components/shared/RankingItem';

export interface RankingListProps {
  rankings: RankEntry[];
  sortOption: SortOption;
  hideStats?: boolean;
  aggregateAt?: string;
  eventDuration?: number;
  cardsMap?: CardsMap;
  isLiveEvent?: boolean;
  scoreTime?: number;
  dataTime?: number;
}

const RankingList: React.FC<RankingListProps> = ({ rankings, sortOption, hideStats = false, aggregateAt, eventDuration, cardsMap, isLiveEvent, scoreTime, dataTime }) => {
  if (rankings.length === 0) {
    return (
      <div className="text-center py-20">
        <p className="text-slate-400 text-lg">No results found.</p>
        <p className="text-slate-500">Try a different search term.</p>
      </div>
    );
  }

  // key 跟著玩家走，展開中的列在重新整理或換排序後仍是同一人。
  // 現時榜單沒有 userId，用名片上的玩家 ID；缺值或重複時才併用名次（只當 key，不顯示也不寫進 DOM）
  const usedKeys = new Set<string>();

  return (
    <div className="space-y-3">
      {rankings.map((entry, index) => {
        const playerId = entry.user.id || entry.last_player_info?.profile?.id;
        let uniqueKey = playerId ? `player-${playerId}` : `rank-${entry.rank}-${index}`;
        if (usedKeys.has(uniqueKey)) uniqueKey = `${uniqueKey}-${index}`;
        usedKeys.add(uniqueKey);

        return (
            <RankingItem 
                key={uniqueKey} 
                entry={entry} 
                sortOption={sortOption} 
                hideStats={hideStats}
                aggregateAt={aggregateAt}
                eventDuration={eventDuration}
                cardsMap={cardsMap}
                isLiveEvent={isLiveEvent}
                scoreTime={scoreTime}
                dataTime={dataTime}
            />
        );
      })}
    </div>
  );
};

export default RankingList;
