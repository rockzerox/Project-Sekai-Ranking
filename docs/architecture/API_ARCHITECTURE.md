# API 架構規格書 (API Architecture Specification)

## 1. 功能概述
後端是 `api/` 目錄下的七個 Vercel Serverless Functions。正式環境由 Vercel 執行；本機開發由 `server.ts` 載入同一批 handler 執行，兩邊的 API 邏輯是同一份程式碼。

前端只呼叫同源的 `/api/...`，不含任何 Supabase 用戶端或金鑰。Supabase 只在伺服器端（`api/` 與 `scripts/`）使用。

## 2. 核心架構設計

### 2.1. 目錄
| 路徑 | 內容 |
| :--- | :--- |
| `api/event/`、`api/stats/`、`api/user/` | 七個函式的進入點 |
| `api/_lib/supabase.ts` | Supabase Client（`supabaseAdmin`、`supabase`） |
| `api/_lib/upstream.ts` | 上游 API 網址 `HISEKAI_API_BASE` 與大整數轉字串 `quoteBigInts` |
| `api/_lib/paging.ts` | `readAll`（依序分頁）、`readAllParallel`（平行分頁），每頁 1000 筆 |
| `api/_lib/rankingsService.ts` | 榜單查詢與格式轉換 |
| `api/_lib/statsService.ts` | 玩家活躍統計重算（歸檔腳本使用） |
| `api/_lib/withFallback.ts` | 回應信封與降級流程 |

`_` 開頭的目錄不會成為路由。`api/` 不引入 `src/` 的模組。

### 2.2. 本機轉接層 (`server.ts`)
*   掃描 `api/`（略過 `_` 開頭者）建立路由，靜態路段優先於 `[param]`。
*   讀取 `vercel.json` 的 `rewrites`：直接對應到檔案者優先，否則套用改寫。
*   把路徑參數併入 `req.query` 後呼叫 handler；找不到路由回 404，handler 拋錯回 500。
*   只監聽 `127.0.0.1`，埠號取 `PORT`，預設 3000。
*   `NODE_ENV` 不是 `production` 時掛載 Vite middleware；否則提供 `dist/` 靜態檔並以 `index.html` 兜底。
*   不套用 `vercel.json` 的 `headers`；各 handler 自行設定的回應標頭照常輸出。

## 3. API 端點列表

### 3.1. 七個函式
| 檔案 | 端點 | 主要來源 | 備援 |
| :--- | :--- | :--- | :--- |
| `api/event/list.ts` | `/api/event/list` | Supabase `events` | Hi Sekai `/event/list` |
| `api/event/[id]/rankings.ts` | `/api/event/:id/rankings` | Supabase `event_rankings` | 無 |
| `api/event/live/rankings.ts` | `/api/event/live/rankings` | Hi Sekai 即時榜單 | 僅榜線部分可降級為空陣列 |
| `api/stats/border-stats.ts` | `/api/stats/border-stats` | Supabase `event_border_stats`、`wl_chapter_border_stats` | 由 `event_rankings` 即時聚合 |
| `api/stats/top-players.ts` | `/api/stats/top-players` | Supabase `player_activity_stats`、`players` | 無 |
| `api/user/[id]/profile.ts` | `/api/user/:id/profile` | Hi Sekai `/user/:id/profile` | 無 |
| `api/user/[id]/rankings.ts` | `/api/user/:id/rankings` | Supabase `event_rankings` | 無 |

### 3.2. 改寫路徑 (`vercel.json`)
| 路徑 | 對應 |
| :--- | :--- |
| `/api/event/live/top100` | `/api/event/live/rankings?type=top100` |
| `/api/event/live/border` | `/api/event/live/rankings?type=border` |
| `/api/event/:id/top100` | `/api/event/:id/rankings?type=top100` |
| `/api/event/:id/border` | `/api/event/:id/rankings?type=border` |

### 3.3. 回應格式
`/api/event/list`、`/api/stats/border-stats`、`/api/stats/top-players`、`/api/user/:id/profile`、`/api/user/:id/rankings` 使用 `withFallback` 信封：

```json
{ "source": "supabase | hisekai | stale-cache", "data": {} }
```

全部來源失敗時回 503：`{ "source": "error", "error": "..." }`。

榜單端點（`/api/event/:id/...`、`/api/event/live/...`）直接回傳資料本體，不包信封；失敗回 500 `{ "error": "Failed to fetch rankings" }`。

前端的 `fetchJsonWithBigInt`（`src/hooks/useRankings.ts`）會解開信封，並把大整數 ID 轉為字串。

### 3.4. 各端點內容

**`/api/event/list`**: 名稱非空的活動，依 `id` 由小到大。

**`/api/event/:id/rankings`**（`id` 缺漏回 400）:

| `type` | 名次 | 回傳 |
| :--- | :--- | :--- |
| （省略） | 1–100、200–1000（每 100）、2000–5000（每 1000）、10000–100000（每 10000），含卡片資料 | `{ id, name, aggregate_at, rankings, chapters }` |
| `top100` | 1–100 | `{ id, top_100_player_rankings, userWorldBloomChapterRankings }` |
| `border` | 1、2、3、10、20、30、40、50、100、200、300、400、500、1000、2000、5000、10000、20000、30000、50000 | `{ id, border_player_rankings, userWorldBloomChapterRankingBorders }` |

總榜是 `chapter_char_id = -1` 的列，其餘列依章節角色分組。

**`/api/event/live/rankings`**:
*   省略 `type`: 同時抓上游 top100 與 border 後合併，回傳 `{ id, name, aggregate_at, start_at, closed_at, ranking_announce_at, rankings, borders, chapters, chapterBorders, userWorldBloomChapterRankings, userWorldBloomChapterRankingBorders }`。border 失敗時榜線欄位為空陣列；top100 失敗回 500。
*   `type=top100`: 上游回應原文。
*   `type=border`: 上游回應原文；上游失敗時回空陣列的 JSON。

**`/api/stats/border-stats`**: `{ stats: [{ eventId, top1, top10, top50, top100, borders }], wlStats: [{ eventId, chapterCharId, durationDays, ... }] }`，`borders` 為 200、300、400、500、1000、2000、5000、10000。即時聚合的備援結果沒有 `durationDays`。

**`/api/stats/top-players`**: 參數 `dimension_type`（預設 `all`）與 `dimension_id`（預設 0）。回傳 `{ data: { topFrequent100, topFrequentSpecific }, metadata: { totalTop100, rankCounts } }`，各名單取 15 人，玩家附 `unitCounts`。

**`/api/user/:id/rankings`**: 該玩家在 `event_rankings` 的全部列（`event_id`、`rank`、`score`、`chapter_char_id`）。

**`/api/user/finale/rankings?anchorEvent=180`**: 第 180 期終章（`chapter_char_id = 0`）前百與卡片資料，加上這些玩家在更早期數的前百紀錄，回傳 `{ eventId, finale, history }`。`anchorEvent` 缺漏或不是 180 回 400。終章期數在 `api/user/[id]/rankings.ts` 定義，前端在 `src/config/constants.ts` 另有一份，兩處需一致。

## 4. 快取、逾時與降級

### 4.1. `Cache-Control`
| 端點 | 正常回應 |
| :--- | :--- |
| `/api/event/list` | `public, s-maxage=3600, stale-while-revalidate=600` |
| `/api/event/:id/rankings`（含改寫路徑） | `public, s-maxage=86400, stale-while-revalidate=3600`（在查詢前設定，500 回應也帶此標頭） |
| `/api/event/live/rankings`（含改寫路徑） | `no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0`，另加 `Pragma`、`Expires` |
| `/api/stats/border-stats` | `public, s-maxage=1800, stale-while-revalidate=600`；即時聚合備援為 `s-maxage=300, stale-while-revalidate=60` |
| `/api/stats/top-players` | `public, s-maxage=600, stale-while-revalidate=120` |
| `/api/user/:id/profile` | `s-maxage=300, stale-while-revalidate=60` |
| `/api/user/:id/rankings` | `s-maxage=300, stale-while-revalidate=60` |
| `/api/user/finale/rankings` | `public, s-maxage=86400, stale-while-revalidate=3600` |

`withFallback` 端點在降級時覆寫：過期快取 `public, s-maxage=60`，503 為 `no-store`。

靜態資源 `/assets/*` 由 `vercel.json` 設定 `public, max-age=31536000, immutable`。

### 4.2. 逾時
程式沒有為資料庫查詢或上游請求設定逾時，`vercel.json` 也沒有 `maxDuration`；函式執行時間上限依 Vercel 專案設定。

### 4.3. 降級流程 (`withFallback`)
1.  主要來源（Supabase）。查詢失敗或回傳 `null` 時進下一層；有備援的端點把空陣列也視為無資料。
2.  備援來源（有設定者）。
3.  同一函式實例記憶體中 30 分鐘內的成功結果（`source: "stale-cache"`）。
4.  503。

### 4.4. 前端的回應重複使用 (`src/utils/requestCache.ts`)
`fetchJsonWithBigInt` 對 `/api/event/list` 與 `/api/stats/border-stats` 在 10 分鐘內、`/api/event/live/rankings` 在 30 秒內重複使用回應；重新整理鈕以 `fresh` 略過。

## 5. 環境變數（伺服器端）
| 變數 | 用途 | 未設定時 |
| :--- | :--- | :--- |
| `SUPABASE_URL` | Supabase 專案網址 | 改用 `VITE_SUPABASE_URL` |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase 服務金鑰 | 無替代值 |
| `HISEKAI_API_BASE` | 上游 API 網址（`api/` 使用） | `https://api.hisekai.org/tw` |
| `PORT` | 只有 `server.ts` 使用 | 3000 |

`src/` 不讀任何環境變數。

## 6. World Link 章節資料流

```mermaid
sequenceDiagram
    autonumber
    participant Hisekai as Hi Sekai API
    participant Cron as scripts/cron/syncEvents.ts
    participant Supabase as Supabase (events)
    participant API as /api/event/list
    participant Frontend as ConfigContext

    Cron->>Hisekai: GET /event/list
    Cron->>Supabase: upsert events（章節寫入 extra_data.chapters）
    Frontend->>API: fetchJsonWithBigInt
    API->>Supabase: select events
    Supabase-->>API: events
    API-->>Frontend: { source: "supabase", data: events }
    Note over Frontend: 讀取 event.chapters ?? event.extra_data.chapters<br/>以 getWlRound(start_at) 推導輪次<br/>組成 wlDetails
```

## 7. 背景運算
活動歸檔與玩家統計重算由 GitHub Actions 定時執行，不經過上述端點。見 [SCRIPTS_SPECIFICATION.md](SCRIPTS_SPECIFICATION.md)。
