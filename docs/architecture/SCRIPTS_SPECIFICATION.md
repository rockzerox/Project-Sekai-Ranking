# 🛠️ 腳本系統與維護規格書 (Scripts Specification)

**文件代號**: `SCRIPTS_SPECIFICATION`
**檔案路徑**: `scripts/`
**主要用途**: 活動歸檔排程與人工維護腳本。

---

## 1. 目錄

### 1.1 `scripts/cron/`（歸檔排程）
| 檔案 | 內容 |
| :--- | :--- |
| `cron-runner.ts` | 進入點：讀環境變數、建立 Supabase Client、呼叫 `runArchiveJob`。匯入即執行 |
| `runJob.ts` | `runArchiveJob`：同步、判斷、歸檔、重算的順序 |
| `syncEvents.ts` | `syncEvents`：把上游活動清單與 `src/data/eventDetail.json` 的屬性寫入 `events` |
| `archiveCheck.ts` | `reasonToWrite`：和資料庫比對，判斷一期是否需要寫入 |
| `ingest.ts` | `fetchEventRows`：抓取並解析一期；`writeEventRows`：寫入一期 |
| `ingestGuards.ts` | `assertIngestSafety`、`assertNoShrink`：寫入前的檢查 |
| `deps.ts` | 上游網址與可替換的外部相依 `JobDeps` |

玩家統計的計算在 `api/_lib/statsService.ts`，見 [SERVICE_STATS_SERVICE.md](../services/SERVICE_STATS_SERVICE.md)。

### 1.2 `scripts/maintenance/`（人工執行，匯入或執行即寫入資料庫）
| 檔案 | 內容 |
| :--- | :--- |
| `backfill-events-chapters.ts` | 把上游的章節資料合併寫入 `events.extra_data.chapters` |
| `backfill-wl-borders.ts` | 回填 World Link 各章節到 `wl_chapter_border_stats` |
| `backfill-rankings.ts` | 回填過往活動榜單（`npm run backfill:rankings`），用 `scripts/_client.ts` |
| `sync-event-meta.ts` | 把 `eventDetail.json` 的全部屬性寫入 `events` |
| `migrate-historic-stats.ts` | 呼叫 `recomputeAllPlayerStats` 重算玩家統計（`npm run compute:stats`） |

---

## 2. 歸檔排程

### 2.1 排程時間
工作流程檔案 `.github/workflows/update-dashboard-data.yml`（名稱 Update Dashboard Data）：

| cron (UTC) | 台灣時間 |
| :--- | :--- |
| `30 20 * * *` | 次日 04:30 |
| `30 13 * * *` | 21:30 |

也可在 GitHub Actions 頁面手動執行（`workflow_dispatch`），勾選 `force` 時帶入 `FORCE_RELOAD=true`。本機執行 `npm run cron:run`（強制重跑為 `npm run cron:run -- --force`，中間的 `--` 不可省略）會直接寫入 `.env` 指向的資料庫。

GitHub 會停用 60 天沒有任何活動的公開 repo 的排程。

### 2.2 流程
1.  **同步活動清單**（`syncEvents`）。若既有活動的 `unit_id`、`banner`、`four_star_cards` 或 `story_type` 有變，先在統計表留下過期記號，再寫入 `events`。
2.  取上游清單中**最近兩期已公佈結算**（`ranking_announce_at` 不晚於現在）的活動。
3.  每期都抓上游，再以 `reasonToWrite` 和資料庫比對，有不同才寫入（`force` 時一律寫入）。
4.  **重算玩家統計**：`force`、本次有歸檔任何一期、活動統計屬性有變，或統計落後（表是空的，或最舊的列早於最新一次歸檔）時執行，否則跳過。

任一步失敗就停止，程序以非零狀態結束。

### 2.3 是否寫入（`reasonToWrite`）
| 狀況 | 動作 |
| :--- | :--- |
| 沒有 `event_border_stats` 列 | 寫入 |
| `computed_at` 不晚於公佈時間（未完成或早於公佈） | 寫入 |
| 名次、玩家、分數，或章節與活動的統計值和上游不同 | 寫入 |
| 全部相同 | 跳過 |

*   上游在公佈後仍會更正名單，所以最近兩期每次都抓來比對。更早的活動不會再更新。
*   不比對卡片、最後遊玩時間與玩家名稱：上游給的是玩家目前的狀態，活動結束後仍會變。該期因其他原因寫入時會一起更新。
*   **縮水保護**（`assertNoShrink`）：已完成歸檔的活動，任一個榜（總榜或章節）的前 100 名少於現有的 90%，或名次線少於現有的 50%，就在寫入前中止整次排程。沒有有效分數的列不計入。確認上游正確時以 `force` 執行。

### 2.4 一期的抓取與寫入順序（`fetchEventRows`、`writeEventRows`）
抓 top100、等 1 秒、抓 border → `assertIngestSafety`（解析出 0 筆，或 World Link 活動章節 0 筆就中止）→ 比對（2.3）→ upsert `players` → 撤銷完成記號（`event_border_stats.computed_at` 設為 1970）→ upsert `event_rankings` → 刪除本次沒寫到的排名 → upsert `wl_chapter_border_stats` 後刪除多餘章節 → 最後 upsert `event_border_stats`（完成記號）。

先寫入再刪除，中途失敗不會留下空的活動。

### 2.5 需要手動強制重跑的情況
*   **用 `sync-event-meta.ts`（或其他方式）直接改了資料庫的活動屬性後**：排程只比較「即將寫入的值」與資料庫現值，兩者相同就不會察覺，統計需要強制重跑（或另以 `npm run compute:stats` 重算）。
*   **縮水保護中止，而且確認上游的新資料正確時**。

強制重跑只重寫最近兩期。上游更正名單不需要手動處理。

---

## 3. 執行規範

*   需要 `SUPABASE_URL`（或 `VITE_SUPABASE_URL`）與 `SUPABASE_SERVICE_ROLE_KEY`。`backfill-rankings.ts` 經 `scripts/_client.ts` 讀 `.env.migration`，並需要 `HISEKAI_API_BASE`。
*   `scripts/cron/cron-runner.ts` 與 `scripts/maintenance/` 的腳本匯入時就會執行，測試與工具不得匯入。
*   型別檢查：`npm run typecheck`（`scripts/tsconfig.json`），不含只存在本機、不進版控的 `scripts/archived/`。
