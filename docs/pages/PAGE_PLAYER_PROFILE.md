# 📄 頁面規格說明書 - 玩家狀態查詢 (Player Profile)

> **Version**: v2.2.0
> **Date**: 2026-08-25

**文件代號**: `PAGE_PLAYER_PROFILE`
**對應視圖**: `src/components/pages/PlayerProfileView.tsx`（網址 `#/playerProfile`）
**主要用途**: 針對單一玩家 ID 進行深度查詢，展示其綜合力組成、歌曲通關進度以及歷史活動的戰績。

---

## 1. 功能概述 (Feature Overview)

本頁面是個人的「履歷表」或「戰績卡」。

### 1.1 核心功能
*   **ID 查詢**: 輸入遊戲 ID，獲取即時的個人檔案。
*   **綜合力分析**: 拆解 Total Power 的來源（卡片基礎、區域道具、角色等級、稱號加成等）。
*   **榮耀里程碑 (Glory Milestone)**: 
    *   **全期數掃描**: 按下掃描鈕後，列出 `/api/user/:id/rankings` 回傳的該玩家排名紀錄（搜尋時已同時預先載入）。
    *   **榜單類型切換 Tab**: 實裝「一般榜」與「WL章節榜」切換按鈕，支援毫秒級快速分類篩選。
    *   **排序與分頁**: 支援依「期數」或「分數」排序掃描結果。
*   **角色等級檢視**: 顯示玩家持有的各角色等級 (Character Rank)。
*   **歌曲進度**: 顯示各難度 (Easy ~ Append) 的 Clear / FC / AP 數量。

---

## 2. 技術實作 (Technical Implementation)

### 2.1 資料來源
*   **個人檔案**: `/api/user/{userId}/profile`（伺服器端向 Hi Sekai API 取得）。
*   **歷史戰績**: `/api/user/{userId}/rankings`（資料庫 `event_rankings`）。搜尋時與個人檔案一起送出；預先載入失敗時，按掃描會重新請求。
*   **過濾與分類**:
    *   **一般榜**: 透過 `chapter_char_id = -1`（或 null）篩選出一般的 Top 100 活動總榜紀錄。
    *   **WL章節榜**: 透過 `chapter_char_id >= 0` 篩選出 World Link 各章節個人角色排名紀錄（**包含特殊終章 `chapter_char_id = 0` 全體**）。
    *   **章節徽章防護**: WL 章節頭像以 `{getAssetUrl(charId, 'character') && <img ...>}` 條件渲染，終章 `0`（全體）無頭像時不產生 404 請求；章節號碼「Ch.N」透過 `chorder.indexOf(charId) + 1` 動態推算。
    *   **狀態**: 使用 `isScanning` 呈現掃描進度。

### 2.2 視覺化呈現
*   **RWD 表格防截斷**: 重新調整榮耀里程碑表格欄位比重，釋放寬度給活動名稱，徹底解決了長活動名稱在行動端/小螢幕上被無情截斷的排版問題。
*   **Clamp Font Size**: 針對玩家名稱過長的情況，使用 CSS `clamp()` 動態縮小字體，確保不跑版。
*   **Grid Layout**: 使用 CSS Grid 排列角色等級與歌曲數據，確保 RWD 適應性。

---

## 3. UI/UX 排版設計 (UI Layout)

### 3.1 頂部搜尋與概況
*   **輸入框**: 支援 Enter 鍵觸發搜尋。
*   **概況卡片 (Profile Card)**:
    *   頂部顯示玩家名稱、ID、Rank。
    *   右側顯示 Total Power (綠色高亮)。
    *   下方顯示 6 個屬性的綜合力拆解 (Power Breakdown)。

### 3.2 左右雙欄佈局
*   **左側 (榮耀里程碑)**:
    *   未掃描時顯示「掃描全期數」按鈕。
    *   掃描後顯示表格：期數、活動 Logo、活動名稱、名次 (前三名高亮)、分數。
    *   表格上方有排序控制鈕。
*   **右側 (詳細數據)**:
    *   **角色等級**: 依團體分組顯示所有角色的圓形頭像與等級。
    *   **歌曲數據**: 顯示各難度的 CLR/FC/AP 統計矩陣。

---

## 4. 模組依賴 (Module Dependencies)

*   `src/components/pages/PlayerProfileView.tsx`
*   `src/components/ui/Card.tsx`
*   `src/components/ui/Button.tsx`
*   `src/hooks/useEventList.ts` (用於取得掃描目標列表)
*   `src/hooks/useRankings.ts` (fetchJsonWithBigInt)
*   `api/user/[id]/profile.ts`、`api/user/[id]/rankings.ts`

## 5. 序列圖 (Sequence Diagram)

```mermaid
sequenceDiagram
    participant User as 使用者
    participant View as PlayerProfileView
    participant API as /api

    User->>View: 輸入玩家 ID 並點擊搜尋
    par
        View->>API: GET /user/{id}/profile
        API-->>View: 回傳綜合力、卡片、歌曲進度
    and
        View->>API: GET /user/{id}/rankings
        API-->>View: 回傳排名紀錄
    end
    View->>User: 渲染玩家概況卡片
    
    User->>View: 點擊「掃描全期數」
    View->>View: 使用預先載入的排名紀錄
    View->>User: 渲染榮耀里程碑 (Glory Milestone) 表格
```

