# 📄 頁面規格說明書 - 活動榜線排名 (Rank Analysis)

**文件代號**: `PAGE_RANK_ANALYSIS`
**對應視圖**: `src/components/pages/RankAnalysisView.tsx`（網址 `#/analysis`）
**主要用途**: 依關鍵名次（Top 1、Top 10、Top 100、自選榜線）列出歷代活動的分數排行。

---

## 1. 功能概述 (Feature Overview)

### 1.1 核心功能
*   **四個排行表（768px 以上）**: `Top 1`、`Top 10`、`Top 100`，以及可用下拉選單切換名次的第四張表。第四張表可選 T200、T300、T400、T500、T1000、T2000、T5000、T10000，預設 T1000。
*   **單一排行表（未滿 768px）**: 只有一張表，下拉選單可選上述全部 11 個名次，預設 Top 100。
*   **總分 / 日均切換**: 日均分 = `Math.ceil(score / Math.max(0.1, duration))`。四張並列時第四張表的標題只顯示名次，數值同樣依目前模式計算。
*   **活動篩選**: `EventFilterGroup`（`multi` 模式），以 `matchesEventFilters` 比對 `eventDetail.json` 的活動屬性。
*   **World Link 不列入**: 歷代資料與現時活動皆排除 World Link 活動。

### 1.2 列表規則
*   歷代活動中分數大於 0 者依目前模式由高到低排序，同分時期數較大者在前，取前 15 名。
*   現時榜單回傳的活動在未到 `aggregate_at` 時置於每張表最上方，不佔 15 名額度，也需符合篩選條件。
*   該列標示 `NOW` 與「剩 X 天」。過了 `aggregate_at` 之後，該活動與歷代活動一起排序，進入前 15 名時佔一個名額，否則不列出。

---

## 2. 技術實作 (Technical Implementation)

### 2.1 資料取得
進入頁面後依序呼叫（皆使用 `fetchJsonWithBigInt`）：

| 請求 | 用途 |
| :--- | :--- |
| `/api/event/list` | 活動名稱、開始與結算時間（10 分鐘內重複使用回應） |
| `/api/event/live/rankings` | 現時活動的前百與榜線（30 秒內重複使用回應）；失敗只記警告，不影響歷代資料 |
| `/api/stats/border-stats` | 歷代活動的 `stats`（10 分鐘內重複使用回應） |

*   歷代活動一次取得，沒有分批請求。
*   載入中顯示「正在載入歷史數據...」。
*   `/api/event/list` 或 `/api/stats/border-stats` 失敗時顯示 `ErrorMessage`，可重試。
*   現時活動的天數：進行中以「開始至現在」計算，結算後以「開始至 `aggregate_at`」計算。

### 2.2 序列圖

```mermaid
sequenceDiagram
    participant View as RankAnalysisView
    participant API as /api
    View->>API: GET /event/list
    API-->>View: 活動清單
    View->>API: GET /event/live/rankings
    API-->>View: 現時活動榜單
    View->>API: GET /stats/border-stats
    API-->>View: stats（歷代榜線）
    View->>View: 排除 World Link、套用篩選與日均換算、排序
```

---

## 3. UI/UX 排版設計 (UI Layout)

### 3.1 控制區
*   左側為標題與說明，右側為 `EventFilterGroup` 與 `SegmentedSwitch`（總分 / 日均）。

### 3.2 儀表板網格
*   未滿 768px 只顯示單一排行表，標題為「總分排行」或「日均排行」，名次選單在標題旁；`md`（768px）以上 2 欄、`2xl` 以上 4 欄。
*   每張表為 `DashboardTable`：標題列帶主題色與 `CrownIcon`（Top 1 黃、Top 10 紫、Top 100 青、榜線藍綠）。
*   欄位為「#」、「活動 (Event)」、「分數 (Score)」。前三名以金、銀、銅色標示。
*   活動欄顯示名稱（過長截短）、第 N 期、天數與年份。

---

## 4. 模組依賴 (Module Dependencies)

*   `src/components/pages/RankAnalysisView.tsx`
*   `src/components/ui/DashboardTable.tsx`
*   `src/components/ui/EventFilterGroup.tsx`
*   `src/components/ui/Select.tsx`
*   `src/components/ui/SegmentedSwitch.tsx`
*   `src/components/ui/ErrorMessage.tsx`
*   `src/hooks/useRankings.ts` (`fetchJsonWithBigInt`)
*   `src/hooks/useMobile.ts`（單欄判斷，傳入 `768`）
*   `src/utils/rankMetric.ts`（名次選項與取值）
*   `src/contexts/ConfigContext.tsx`
*   `src/utils/timeUtils.ts` (`calculatePreciseDuration`)
*   `src/utils/filterUtils.ts` (`matchesEventFilters`)
