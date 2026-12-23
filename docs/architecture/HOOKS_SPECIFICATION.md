# 🪝 前端資料鉤子規格書 (Hooks Specification)

> **Document Name**: HOOKS_SPECIFICATION.md
> **Version**: v1.2.0
> **Date**: 2026-09-08

**文件代號**: `HOOKS_SPECIFICATION`
**檔案路徑**: `src/hooks/`
**主要用途**: 規範前端的資料鉤子、路由鉤子與互動鉤子。

---

## 1. 功能概述 (Feature Overview)
`useRankings` 與 `useEventList` 負責榜單與活動清單的資料獲取、載入狀態與錯誤訊息；回應的重複使用由 `src/utils/requestCache.ts` 控制。部分頁面直接呼叫 `fetchJsonWithBigInt`。

## 2. 技術實作 (Technical Implementation)

### 2.1 大一統榜單鉤子 (`useRankings.ts`)
*   **用途**: 管理現時/歷史活動的排行榜、特定邊線、以及面板的時程同步。
*   **狀態流轉**:
    *   `lastUpdated`: 取得目前資料的那次**請求送出時間**；沿用快取回應時不往後移。`requestedAt` 為同一時間的毫秒值。
    *   `liveEventTiming`: 擷取自 API 的 `closed_at` 與 `aggregate_at`，作為防護空窗期計時器被 Unmount 的生命週期依賴。
    *   `worldLinkChapterTimings`: 章節時間戳對照表（以 charId 為 key），包含各章節之 `startAt`、`aggregateAt`、`closedAt` 與 `chapterOrder`。
    *   `transformRankingsData`: 隔離於 Hooks 外部的純函數，阻斷重新指派屬性時引發的 HMR 無限重啟鏈。
*   **WL 章節雙路徑解析與防禦契約 (Chapter Dual-Path Parsing Contract)**:
    *   **時間戳獨立解耦**：只要即時 API 回傳 `chapters` 陣列，即獨立抽離解析 `setWorldLinkChapterTimings`，不受排行數據有無之影響，確保章節標籤、倒數計時與未開賽反灰防呆永遠正常。
    *   **破除空陣列死鎖閘道**：章節排名解析透過 `hasValidRankings = data.chapters.some(ch => ch.rankings?.length > 0)` 進行安全閘道判定。僅在確認新格式真有排名數據時走新格式解析；若新格式無排名（如 API 剛開賽或結構異常），則順暢放行至舊格式 Fallback (`userWorldBloomChapterRankings`)，徹底防止空陣列攔截導致的畫面死鎖。
*   **介面定義 (重點擷取)**:
```typescript
interface UseRankingsReturn {
    rankings: RankEntry[];           // 當前活動總榜清單 (已排序)
    worldLinkChapters: Record<string, RankEntry[]>; // 特化章節清單 (以 charId 為 key)
    worldLinkChapterTimings: Record<string, { startAt: string; aggregateAt: string; closedAt: string; chapterOrder?: number }>; // 章節時程
    liveEventTiming: { startAt: string, aggregateAt: string, rankingAnnounceAt: string } | null;
    lastUpdated: Date | null;
    requestedAt: number | null;
    fetchRankings: (eventId: number | 'live', options?: { background?: boolean; fresh?: boolean }) => Promise<boolean>;
}
```

### 2.2 活動清單鉤子 (`useEventList.ts`)
*   **用途**: 使用它的頁面掛載時，取得活動清單 (EventSummary)；10 分鐘內沿用回應。
*   **邏輯**: 使用 `fetchJsonWithBigInt` 防止大數流失，依 ID 降冪排序；回傳 `{ events, isLoading, error }`。

`fetchRankings` 的 `background` 保留現有畫面、失敗時回傳 `false`；`fresh` 略過重複使用的回應。只有最後一次請求的結果會寫入狀態。

### 2.3 現時榜單 (`useLiveRankings.ts`)
`LiveEventView` 與 `MobileHomeView` 使用。掛載時抓一次，提供手動 `refresh`；不輪詢。目前時間在下一個時間點或最多每 2 分鐘更新，分頁回到前景時立即對時；`aggregateAt`、`rankingAnnounceAt`（含各章節）倒數歸零時各重抓一次。`isCalculating` 表示介於兩者之間。

### 2.4 排行檢視狀態 (`useRankingView.ts`)
`LiveEventView` 與 `PastEventDetailView` 使用：排序、分頁（每頁 20）與精彩片段（`rank >= 100`）、手機的 20 名／最多 100 名展開、排行榜與圖表的收合、統計卡資料。

### 2.5 其他鉤子
| 鉤子 | 用途 |
| :--- | :--- |
| `useRoute` | 目前頁面以網址 `#` 片段為準，提供 `navigate`、`openEvent`、`closeEvent`、`redirect`、`annotate` |
| `useLatestRequest` | 判斷回應是否仍屬於最新一次請求 |
| `useChartTouch` | 圖表的觸控與鍵盤操作 |
| `useMobile` | 視窗寬度斷點（預設 640px） |

## 3. 模組依賴 (Module Dependencies)
*   **`useRankings` 引用**: `useLiveRankings`、`PastEventDetailView`
*   **`useEventList` 引用**: 見各頁面規格
*   **依賴工具**: `fetchJsonWithBigInt` / `fetchJsonWithMeta`（`useRankings.ts`）以 `src/utils/bigInt.ts` 把超長 ID 轉字串，並解開 `{ source, data }` 信封。
