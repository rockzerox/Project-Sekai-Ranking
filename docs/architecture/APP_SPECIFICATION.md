# 📄 根組件規格說明書 - 全域應用程式 (App Root)

**撰寫日期**: 2026-04-05
**版本號**: 1.0.3

**文件代號**: `APP_SPECIFICATION`
**檔案路徑**: `src/App.tsx`
**主要用途**: 作為應用程式的根組件 (Root Component)，負責全域狀態管理、 View 路由切換、響應式環境偵測以及整體佈局 (Layout) 整合。

---

## 1. 核心職責 (Core Responsibilities)

`App.tsx` 扮演整個前端應用的調度中心，核心職責包含：

### 1.1 視圖導航與路由 (View Routing)
*   **路由來源**: 目前頁面只以網址 `#` 片段為準（`useRoute`、`src/utils/route.ts`）：首頁無片段、`#/<頁面>`、`#/past/<期數>`、`#/comparison/<期數>/<期數>`。認不得的片段回到首頁。
*   **路由分發**: `viewContent()` 依 `route.view` 渲染對應組件到 `<main>`。
*   **期數檢查**: 活動清單到手後以 `canShowRoute` 檢查網址中的期數，不能顯示時導回首頁。

### 1.2 響應式環境偵測 (RWD Environment)
*   `isMobile`（臨界值 768px）決定手機首頁改渲染 `MobileHomeView`。`Sidebar`、`MobileHeader`、`MobileTabBar` 都會掛載，以 CSS 依寬度顯示。

### 1.3 資料與載入
*   **活動清單**: 每次換頁以 `/api/event/list` 取得（10 分鐘內沿用回應），傳給歷代活動詳情與歌曲頁。
*   **頁面按需下載**: 各頁以 `lazyPage` 載入，載入中顯示 `PageLoading`；下載失敗的頁面在下次進入時重試。
*   **錯誤畫面**: `ErrorBoundary` 以進入頁面的序號為 `key`，換頁即重置。

---

## 2. 技術實作 (Technical Implementation)

### 2.1 全域 Layout 結構
```tsx
<div className="flex bg-slate-50 dark:bg-slate-950 min-h-screen ...">
    {/* 導覽層 - 桌面版 */}
    <Sidebar ... />

    <div className="flex-1 w-full flex flex-col">
        {/* 導覽層 - 手機版 */}
        <MobileHeader ... />

        {/* 內容層 */}
        <main className="p-4 md:p-6 w-full custom-scrollbar pb-24 md:pb-6">
            <ErrorBoundary key={pageKey} retryKey={navClicks}>
                <Suspense fallback={<PageLoading />}>
                    {currentView === 'home' && isMobile ? (
                        <MobileHomeView />
                    ) : (
                        viewContent()
                    )}
                </Suspense>
            </ErrorBoundary>
        </main>
    </div>

    {/* 導覽層 - 手機版底部 */}
    <MobileTabBar ... />
    <ScrollToTop />
</div>
```

### 2.2 狀態定義 (State Management)
*   **`route`**: 由網址推導；所選活動 (`selectedEvent`) 由 `route.eventId` 推導。
*   **`isMobile`**: 是否小於 768px。
*   **`theme`**: 深淺色，寫入 `localStorage` 的 `theme`，預設深色；`index.html` 在首次繪製前先套用。淺色的顏色覆寫在 `src/index.css`。

---

## 3. 模組依賴 (Module Dependencies)

*   `src/components/layout/Sidebar.tsx` (Desktop Navigation)
*   `src/components/layout/MobileHeader.tsx` (Mobile Brand Bar)
*   `src/components/layout/MobileTabBar.tsx` (Mobile Navigation Bar)
*   `src/components/layout/ScrollToTop.tsx`
*   `src/components/pages/MobileHomeView.tsx` (Mobile Home Content)
*   `src/contexts/ConfigContext.tsx` (`ConfigProvider`)
*   `src/hooks/useRoute.ts`、`src/utils/route.ts`、`src/utils/lazyPage.ts`、`src/utils/theme.ts`
