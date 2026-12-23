# 📈 數據分析微服務 (Stats Service)

**文件代號**: `SERVICE_STATS_SERVICE`
**檔案路徑**: `api/_lib/statsService.ts`
**主要用途**: 重算玩家活躍統計表 `player_activity_stats`，供活躍玩家分析頁查詢。

---

## 1. 功能概述 (Feature Overview)

本模組沒有副作用，資料庫用戶端由呼叫端傳入。呼叫者是歸檔排程（`scripts/cron/runJob.ts`）與 `scripts/maintenance/migrate-historic-stats.ts`。API 端點不呼叫它。

匯出：`recomputeAllPlayerStats`、`markPlayerStatsStale`、`arePlayerStatsStale`、`PlayerActivityStats`。

---

## 2. 技術實作 (Technical Implementation)

### 2.1 `recomputeAllPlayerStats(client, clock)`

1.  分頁讀取全部 `events` 的 `id, unit_id, story_type, banner, four_star_cards`。
2.  逐期分頁讀取總榜（`chapter_char_id = -1`）第 1–100 名。
3.  累計五個維度的次數與各名次次數：
    -   `all`（維度 ID 0）：所有進入前百的紀錄。
    -   `unit_id`：`unit_id` 有值的活動。
    -   `story_type`：`unit_event`=1、`mixed_event`=2、`world_link`=3、其他=99。
    -   `banner`：Banner 欄位的角色 ID。
    -   `four_star_cards`：每張四星卡的角色 ID。
4.  結果為 0 筆，或少於現有筆數的 50%（`MIN_RESULT_RATIO`），或沒有任何活動時，中止且不寫不刪。
5.  每批 1000 筆 upsert（衝突鍵 `user_id, dimension_type, dimension_id`），全部使用同一個 `last_computed_at`。現有最舊的列放在最後一批。
6.  全部寫入成功後，刪除 `last_computed_at` 早於本次的列。

過程中任何一步失敗就拋出錯誤，不清空資料表。

> [!IMPORTANT]
> 沒有 `unit_id` 的活動只略過 `unit_id` 維度，`all`、`story_type`、`banner`、`four_star_cards` 照常計入，因此 `all` 不一定等於各 `unit_id` 的加總。

### 2.2 過期記號
*   `markPlayerStatsStale`：把最舊一列的 `last_computed_at` 設為 1970 年。活動統計屬性有變時由 `syncEvents` 呼叫。
*   `arePlayerStatsStale`：表是空的，或最舊的列早於 `event_border_stats` 最新的 `computed_at`。

重算的觸發條件見 [SCRIPTS_SPECIFICATION.md](../architecture/SCRIPTS_SPECIFICATION.md)。

---

## 3. 模組依賴 (Module Dependencies)

*   `api/_lib/paging.ts`（`readAll`）
*   `@supabase/supabase-js`（僅型別）
