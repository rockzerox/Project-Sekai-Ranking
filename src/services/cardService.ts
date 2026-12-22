import { useState, useEffect } from 'react';
import { CardsMap } from '../types';

const CARDS_JSON_URL = 'https://raw.githubusercontent.com/rockzerox/Storage/refs/heads/main/Project-Sekai-Ranking/cards.json';

// Simple in-memory cache
let cardsCache: CardsMap | null = null;
let fetchPromise: Promise<CardsMap> | null = null;

export const fetchCardData = async (): Promise<CardsMap> => {
  if (cardsCache) return cardsCache;
  if (fetchPromise) return fetchPromise;

  // 失敗時 reject 且不快取，下次呼叫會重新嘗試
  fetchPromise = fetch(CARDS_JSON_URL)
    .then(res => {
      if (!res.ok) throw new Error(`Failed to fetch cards data: HTTP ${res.status}`);
      return res.json();
    })
    .then(data => {
      if (!data || typeof data !== 'object' || Object.keys(data).length === 0) {
        throw new Error('Cards data is empty');
      }
      cardsCache = data;
      fetchPromise = null;
      return data;
    })
    .catch(err => {
      console.error('Error fetching cards data:', err);
      fetchPromise = null;
      throw err;
    });

  return fetchPromise;
};

export const getCharacterIdByCardId = (cards: CardsMap, cardId: number): number | null => {
  const card = cards[cardId.toString()];
  return card ? card.characterId : null;
};

// 載入失敗時 cards 維持 null、hasError 為 true；卡片只是附加資訊的頁面可忽略 hasError
export const useCardData = () => {
  const [cards, setCards] = useState<CardsMap | null>(cardsCache);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    fetchCardData().then(setCards, () => setHasError(true));
  }, []);

  return { cards, isLoading: !cards && !hasError, hasError };
};
