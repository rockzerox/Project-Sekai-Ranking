export const HISEKAI_API_BASE = process.env.HISEKAI_API_BASE || 'https://api.hisekai.org/tw';

// 15 位以上的整數（玩家 ID 等）超過 JS 的安全範圍，解析前先加上引號。
// src/utils/bigInt.ts 有前端的同一份，兩者由 tests/unit/bigInt.test.ts 一起檢查
const BIG_INT = /"([^"]+)"\s*:\s*(-?\d{15,})(?=[,}\s])/g;

export const quoteBigInts = (json: string): string => json.replace(BIG_INT, '"$1": "$2"');
