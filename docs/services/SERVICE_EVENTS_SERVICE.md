# 📅 活動清單 (Events)

**文件代號**: `SERVICE_EVENTS_SERVICE`
**檔案路徑**: `api/event/list.ts`、`scripts/cron/syncEvents.ts`
**主要用途**: 提供活動清單，並由排程同步外部名錄與本地屬性到 `events` 表。

---

## 1. 功能概述 (Feature Overview)
讀取走 `/api/event/list`，寫入只發生在歸檔排程。

## 2. 技術實作 (Technical Implementation)
*   **`/api/event/list`**: 讀 `events`（名稱非空，依 `id`）；失敗或空結果改用 Hi Sekai `/event/list`。
*   **`syncEvents`**:
    *   以上游清單為主，名稱與各時間欄位缺漏時保留資料庫現值。
    *   `unit_id`、`banner`、`four_star_cards`、`story_type`、`card_type`、`tag` 由 `src/data/eventDetail.json` 注入，未設定時保留現值。
    *   上游帶非空 `chapters` 時 `event_type` 為 `'world_link'`，章節合併寫入 `extra_data.chapters`。
    *   統計相關屬性有變時呼叫 `markPlayerStatsStale`，見 [SCRIPTS_SPECIFICATION.md](../architecture/SCRIPTS_SPECIFICATION.md)。

## 3. 模組依賴 (Module Dependencies)
*   `api/_lib/supabase.ts`（`event/list`）
*   `api/_lib/statsService.ts`（`syncEvents`）
*   Hi Sekai API `https://api.hisekai.org/tw/event/list`
