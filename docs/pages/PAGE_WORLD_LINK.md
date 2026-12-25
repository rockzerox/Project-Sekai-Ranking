# 📄 頁面規格說明書 - World Link 分析 (World Link Chapter Analysis)

> **Version**: v2.1.1
> **Date**: 2026-10-26

**文件代號**: `PAGE_WORLD_LINK`
**對應視圖**: `src/components/pages/WorldLinkView.tsx`（網址 `#/worldLink`）
**主要用途**: 專為「World Link」這一特殊活動類型設計的綜合分析看板，解決傳統榜單無法直觀比較各章節（角色）熱度的問題。

---

## 1. 功能概述 (Feature Overview)

World Link 活動將一次活動拆分為多個章節 (Chapters)，每個章節對應不同角色且天數可能不同。本頁面（頁面大標題為「World Link 綜合分析 (World Link Chapter Analysis)」，對應 `uiText.worldLink.title`）旨在標準化這些數據以進行公平比較。

### 1.1 核心功能
*   **輪次切換**: 支援切換「第一輪 (Round 1)」、「第二輪 (Round 2)」等 World Link 活動群組（由 `getWlRound` 基於台服 3 週年起算動態推導，免手動設定）。
*   **日均分校正 (Daily Average Correction)**:
    *   由於 WL 各章節持續天數可能不同（例如第 140 期每章為 2 天，第 163 期為 3 天），系統以同一期相鄰章節 `start_at` 的平均間隔（四捨五入為整數天，最少 1 天）計算該期的 `chDavg`，日均分以此天數換算。只有一個章節時，改用該章 `start_at` 到 `aggregate_at` 的天數。
    *   提供「總分 (Total)」與「日均 (Daily)」兩種視角。
*   **角色隔離與全體模型**:
    *   特殊終章（`character: 0`，全體）不屬於個別角色熱度比較，在 `WorldLinkView` 的角色綜合排行中予以**安全過濾**，確保 26 位個別角色數據精確對齊。
*   **雙模式圖表**:
    *   **同名次比分數**（程式值 `activity`，預設）: 選定一個名次，以橫向長條圖比較各角色在該名次的分數。可選 Top 1、Top 10、Top 100、T200、T300、T400、T500、T1000、T2000、T5000、T10000。
    *   **同分數比名次**（程式值 `global`）: 所有角色與名次共用同一個分數尺度，長條為基準名次（T100 或 T500）的分數，更後面的名次以圖示標在各自的分數位置，可看出同一個分數在不同角色大約落在哪個名次。
*   **排行榜 (Table Mode)**: 768px 以上同時展示 Top 1、Top 10、Top 100 及自選榜線（預設 T1000）四張表；未滿 768px 只顯示一張表，下拉選單可選全部 11 個名次，預設 Top 100。

### 1.2 互動機制
*   **基準切換**: 「同分數比名次」可切換「T100 起」或「T500 起」，決定長條代表的名次與標示的名次。
*   **名次圖示**: 不同名次使用不同形狀，圖例列在圖表右上方；滑鼠懸停可查看該名次的完整分數。
*   **視圖切換**: 可在「圖表分析 (Chart)」與「排行榜 (Table)」之間快速切換。
*   **手機版優化**: 在手機版（<640px）上，圖表中的角色名稱預設隱藏，以最大化長條圖顯示空間，懸停時會顯示角色名稱。
*   **手機端 Compact Mode**: 手機版自動啟用緊湊模式（由 `useMobile` 偵測），Bar 高度縮減為 `h-5`（20px）、頭像縮為 `w-5 h-5`、行間距收緊為 `gap-1`，使單一視窗可顯示約 20~22 條角色。

---

## 2. 技術實作 (Technical Implementation)

### 2.1 資料結構與獲取
位於 `src/components/pages/WorldLinkView.tsx`。

*   **動態 Context 依賴**: 高度依賴 `ConfigContext` 中的 `wlDetails` 與 `getWlIdsByRound`（由 `/api/event/list` 動態解析與 `getWlRound` 推導，`WorldLinkDetail.json` 已淘汰）。
*   **資料獲取**: 透過 `/api/stats/border-stats` 一次性獲取 `wlStats`，並依據選定的 Round 過濾目標活動。
*   **聚合邏輯 (Aggregation)**:
    1.  根據選定的 Round 取得所有相關 Event IDs。
    2.  遍歷 `wlStats`，透過 `ConfigContext` 動態取得章節角色 ID、該期每章天數 (`chDavg`) 與章節順序 (`chapterOrder`)。
    3.  過濾排除 `charId === '0'`（全體）。
    4.  將數據展平為 `AggregatedCharStat` 陣列，包含角色名稱、顏色、所屬期數、各名次分數、持續時間與章節順序。
*   **載入狀態**: 介面顯示「正在同步跨期數據...」；預設輪次為有統計資料的最新一輪。

### 2.2 圖表渲染邏輯
兩種圖表的共同規則：
*   每列由左至右為角色名稱（手機隱藏）、長條、角色頭像、分數。分數固定在最右側的等寬欄位並靠右對齊。
*   分數以萬為單位顯示一位小數（如 `16222.9萬`），低於 500 分顯示原數字。
*   「日均」為分數除以章節天數後無條件進位。

*   **HorizontalBarChart（同名次比分數）**: 依選定名次的分數由高到低排序，長條長度以最高分為 100%。
*   **GlobalScoreChart（同分數比名次）**:
    *   **尺度**: 依基準名次的分數排序；長條與圖示的位置皆為 `分數 / (最高基準分數 × 1.05)`。
    *   **刻度與格線**: 圖表上下兩端都有分數刻度，並以格線相連。間距取最接近「最高基準分數 ÷ 4」的整齊數（1、1.5、2、2.5、3、4、5、6、8、10 乘以 10 的次方），從 0 標到不超過最高基準分數為止，約分四段，隨輪次、基準與分數模式自動調整。格線在長條、頭像與名次圖示的後面。
    *   **標示的名次**: 「T100 起」為 T200、T300、T400、T500、T1000；「T500 起」為 T1000、T2000、T5000、T10000。沒有分數的名次不標示。
    *   **名次形狀 (`RankShape`)**:

| 名次 | 形狀 |
| --- | --- |
| T200 | 圓形 |
| T300 | 正方形 |
| T400 | 正三角形 |
| T500 | 菱形 |
| T1000 | 星形 |
| T2000 | 六邊形 |
| T5000 | 倒三角形 |
| T10000 | X 形 |

---

## 3. UI/UX 排版設計 (UI Layout)

### 3.1 控制儀表板 (Control Dashboard)
*   **左側 (Data Settings)**:
    *   **輪次選擇**: 下拉選單 (Round 1/2/3)。
    *   **分數模式**: 總分 / 日均 (Pills 切換)。
*   **右側 (View Mode)**:
    *   圖表分析 / 排行榜 (Toggle Buttons)。

### 3.2 圖表區 (Chart View)
*   **子控制列**:
    *   切換「同名次比分數」與「同分數比名次」。
    *   「同名次比分數」：以下拉選單選擇名次 (Top 1 ~ T10000)。
    *   「同分數比名次」：選擇「T100 起」或「T500 起」。
*   **視覺呈現**:
    *   使用角色代表色作為長條圖顏色（半透明）。
    *   長條末端為角色頭像，分數在最右側對齊。

### 3.3 列表區 (Table View)
*   `md`（768px）以上 2 欄、`xl` 以上 4 欄，分別顯示 Top 1、Top 10、Top 100、自選榜線。
*   未滿 768px 為單一表格，標題為「總分排行」或「日均排行」，名次選單在標題旁。
*   **Row 樣式**:
    *   前三名的名次以黃色標示。
    *   顯示角色名稱、Event ID 與 Chapter Order (Ch.X)。
    *   分數靠右對齊，支援千分位顯示。

---

## 4. 模組依賴 (Module Dependencies)

*   `src/components/pages/WorldLinkView.tsx`
*   `src/utils/wlRounds.ts`
*   `src/utils/rankMetric.ts`（名次選項與取值）
*   `src/contexts/ConfigContext.tsx` (提供 WL 詳細設定)
*   `src/components/ui/DashboardTable.tsx`
*   `src/components/ui/Select.tsx`
*   `src/hooks/useMobile.ts` (手機端斷點偵測)
*   `src/config/uiText.ts`

## 5. 序列圖 (Sequence Diagram)

```mermaid
sequenceDiagram
    participant User as 使用者
    participant View as WorldLinkView
    participant Config as ConfigContext (chDavg)
    participant API as /api

    User->>View: 選擇 WL 輪次 (如 Round 1)
    View->>Config: 取得該輪次所有 Event IDs
    View->>API: GET /stats/border-stats (進入頁面時一次)
    API-->>View: wlStats
    View->>View: 根據角色 ID 萃取子榜單 (Chapter Extraction)
    View->>View: 套用 chDavg 進行日均分校正
    View->>View: 依圖表模式排序並計算長條、圖示與刻度位置
View->>User: 渲染圖表或排行榜
```

## 6. 變更日誌 (Change Log)

*   **v2.1.1 (2026-10-26)**: 頁面大標題的英文由 Aggregated Analysis 改為 World Link Chapter Analysis。
*   **v2.1.0 (2026-08-25)**: WL API Chapters 重構完成：淘汰靜態 `WorldLinkDetail.json`，改由原生動態 chapters 與週年推導演算法 `getWlRound` 驅動；增加特殊終章 `character: 0`（全體）過濾保護。
*   **v2.0.1 (2026-04-05)**: 新增手機端 Compact Mode（`useMobile` 控制），修正手機視窗圖表密度過低問題。`HorizontalBarChart` 與 `GlobalScoreChart` 均已支援 `isMobile` prop 自動切換縮圖尺寸。
*   **v2.0.0 (2026-03-16)**: 初版規格建立，雙模式圖表（Activity / Global）、輪次切換、日均分校正
