# 📊 玩家個人資料代理 (Player Profile Proxy)

**文件代號**: `SERVICE_DATA_SERVICE`
**檔案路徑**: `api/user/[id]/profile.ts`
**主要用途**: 由伺服器端向 Hi Sekai API 取得玩家個人資料，再回傳給前端。

---

## 1. 功能概述 (Feature Overview)
瀏覽器只呼叫同源的 `/api/user/:id/profile`，不直接連上游。歌曲資料由前端打包的 `src/data/song.json` 提供，沒有歌曲 API。

## 2. 技術實作 (Technical Implementation)
*   以 `withFallback` 執行：沒有資料庫來源，直接使用上游 `/user/{id}/profile`。
*   上游回應先用 `quoteBigInts` 把大整數轉成字串再 `JSON.parse`。
*   回應為 `{ source, data }` 信封，`Cache-Control: s-maxage=300, stale-while-revalidate=60`。

## 3. 模組依賴 (Module Dependencies)
*   `api/_lib/withFallback.ts`
*   `api/_lib/upstream.ts`
