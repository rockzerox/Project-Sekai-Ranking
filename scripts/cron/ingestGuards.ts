/**
 * scripts/cron/ingestGuards.ts
 * 
 * 排程資料寫入斷路器 (Circuit Breakers)
 * 提供純函式檢查，防止排程在解析失敗時破壞性清空或寫入錯誤資料。
 */

// 榜上各段新資料至少要有現有列數的比例
const SEGMENTS = [
  { name: '前 100 名', includes: (rank: number) => rank <= 100, minRatio: 0.9 },
  { name: '名次線', includes: (rank: number) => rank > 100, minRatio: 0.5 },
];

const hasScore = ({ score }: any) =>
  (typeof score === 'number' || (typeof score === 'string' && score.trim() !== '')) && Number.isFinite(Number(score));

export function assertIngestSafety(allRankings: any[], ev: any, eventId: number): void {
  const wlRows = allRankings.filter(r => r.chapter_char_id !== -1);
  const isWlEvent = Array.isArray(ev?.chapters) && ev.chapters.length > 0;
  if (allRankings.length === 0) {
    throw new Error(`[cron] 活動 ${eventId} 解析出 0 筆排名，中止以避免清空既有資料`);
  }
  if (isWlEvent && wlRows.length === 0) {
    throw new Error(`[cron] WL 活動 ${eventId} 總榜 ${allRankings.length} 筆但章節 0 筆，疑似章節解析失效，中止以避免刪除既有章節資料`);
  }
}

/** 現有的每一個榜分兩段比較列數，任一段縮水過多就拋出。新資料只計分數是有效數字的列 */
export function assertNoShrink(current: any[], desired: any[], eventId: number): void {
  const valid = desired.filter(hasScore);
  for (const chapter of new Set(current.map(r => Number(r.chapter_char_id)))) {
    for (const { name, includes, minRatio } of SEGMENTS) {
      const count = (rows: any[]) => rows.filter(r => Number(r.chapter_char_id) === chapter && includes(Number(r.rank))).length;
      const before = count(current);
      const after = count(valid);
      if (after < before * minRatio) {
        throw new Error(`[cron] 活動 ${eventId} 榜 ${chapter} 的${name}由 ${before} 筆減為 ${after} 筆，中止以避免刪除既有資料（確認無誤可用 --force）`);
      }
    }
  }
}
