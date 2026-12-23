# 🧩 組件規格說明書 - World Link 標籤列 (World Link Tabs)

> **Version**: v1.1.0
> **Date**: 2026-08-25

**文件代號**: `COMPONENT_WORLD_LINK_TABS`
**對應視圖**: `src/components/shared/WorldLinkTabs.tsx`
**主要用途**: 專為 World Link (WL) 類型活動設計的共用章節切換器組件，支援動態計時、狀態改變感知（未開始/準備中/進行中）與響應式佈局。

---

## 1. 功能概述 (Feature Overview)

本組件是 World Link 活動不可或缺的導航核心，它解析活動詳細設定與時間軸，為使用者提供直觀地切換「總榜」與「角色個人章節」排名的介面。組件已被廣泛運用於「現時活動 (Live Event)」、「歷史活動 (Past Events)」與「手機版首頁 (Mobile Home)」。

### 1.1 核心功能
*   **動態狀態按鈕 (Dynamic State Buttons)**: 
    *   **活動中/已結束**: 按鈕可用，顯示對應角色的代表色（當選中時滿版填充，未選中時為框線）。
    *   **未開始 (Not Started)**: 按鈕以 `aria-disabled` 停用（深色主題灰階半透明，淺色主題虛線框），點按、聚焦或懸停時以 `Tip` 顯示開播時間。
    *   **準備中 (Warming)**: 排名數據結算前過渡期，停用方式同上，提示「資料尚未就緒，請稍後」。
*   **響應式設計 (Responsive Design)**:
    *   **桌機版**: 顯示角色頭像 (Avatar) 與角色名稱。
    *   **手機版 (小螢幕)**: 一般角色自動隱藏文字（利用 `hidden sm:inline`），僅保留角色頭像；特殊終章（`charId === "0"` 全體）因無頭像，文字標籤維持恆顯示，避免產生空白膠囊。
*   **特殊終章支援 (`charId === "0"`)**:
    *   代表色為 `#33CCBB`（Sekai Teal），`getAssetUrl` 回傳 `undefined` 自動隱藏 `<img>` 標籤，不產生 404 請求。
*   **橫向滾動 (Horizontal Scroll)**: 外層容器帶有 `overflow-x-auto no-scrollbar`，確保在章節過多時也不會影響版面結構。

---

## 2. 介面定義 (Props Interface)

```typescript
export interface WorldLinkChapterTab {
    charId: string;           // 角色 ID ("1" ~ "26", 或特殊終章 "0")
    status?: WlChapterStatus; // optional: 未傳入代表自由切換 (例如過去活動)
    startAt?: string;         // optional: 未開始時的倒數計時提示用
    chapterOrder?: number;    // 官方章節順序
}

interface WorldLinkTabsProps {
    chapters: WorldLinkChapterTab[];   // 章節陣列，順序決定按鈕順序
    activeChapter: string;             // 當前選中的章節 (包含 'all')
    onChapterChange: (charId: string) => void; // 切換回呼事件
}
```

---

## 3. 模組依賴 (Module Dependencies)

*   **內部工具**: `../../utils/timeUtils.ts` (WlChapterStatus 定義)
*   **常數設定**: `../../config/constants.ts` (取得 `CHARACTERS` 以獲取角色顏色與名稱)
*   **提示**: `../ui/Tip.tsx`
*   **樣式與資源**: `getAssetUrl` 取得頭像圖片 `Chibi/{charId}.png`。

---

## 4. 引用位置 (Usage Locations)

此組件目前主要供以下視圖引用：
1.  **`LiveEventView.tsx`**: 呈現即時活動排名。各章節狀態隨目前時間推移自動解除鎖定。
2.  **`MobileHomeView.tsx`**: 呈現在手機版首頁，讓資訊密度極高的情況下依舊能快速切換關注角色即時分數。
3.  **`PastEventDetailView.tsx`**: 在回顧歷史 WL 活動時提供，無狀態限制（所有按鈕均可自由切換）。
