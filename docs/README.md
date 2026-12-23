# 📚 文件索引

專案說明見 [README.md](../README.md)。

## 架構

*   [ANALYTICS.md](architecture/ANALYTICS.md)：Vercel Analytics 訪客分析
*   [API_ARCHITECTURE.md](architecture/API_ARCHITECTURE.md)：API 函式、路徑、快取與環境變數
*   [APP_SPECIFICATION.md](architecture/APP_SPECIFICATION.md)：根組件、路由與全域狀態
*   [DATABASE_SCHEMA.md](architecture/DATABASE_SCHEMA.md)：資料表與欄位
*   [DEPLOYMENT.md](architecture/DEPLOYMENT.md)：部署、環境需求與指令
*   [HOOKS_SPECIFICATION.md](architecture/HOOKS_SPECIFICATION.md)：前端資料鉤子
*   [PROJECT_STRUCTURE.md](architecture/PROJECT_STRUCTURE.md)：目錄結構
*   [SCRIPTS_SPECIFICATION.md](architecture/SCRIPTS_SPECIFICATION.md)：歸檔排程與維護腳本

## 頁面

*   [PAGE_HOME.md](pages/PAGE_HOME.md)：首頁
*   [PAGE_MOBILE_HOME.md](pages/PAGE_MOBILE_HOME.md)：手機版 UI 與首頁
*   [PAGE_LIVE_EVENT.md](pages/PAGE_LIVE_EVENT.md)：現時活動
*   [PAGE_PAST_EVENTS.md](pages/PAGE_PAST_EVENTS.md)：歷代活動
*   [PAGE_EVENT_DISTRIBUTION.md](pages/PAGE_EVENT_DISTRIBUTION.md)：活動分布概況
*   [PAGE_EVENT_COMPARISON.md](pages/PAGE_EVENT_COMPARISON.md)：活動比較分析
*   [PAGE_RANK_ANALYSIS.md](pages/PAGE_RANK_ANALYSIS.md)：活動榜線排名
*   [PAGE_RANK_TREND.md](pages/PAGE_RANK_TREND.md)：活動榜線趨勢
*   [PAGE_WORLD_LINK.md](pages/PAGE_WORLD_LINK.md)：World Link 分析
*   [PAGE_FINALE_STATISTICS.md](pages/PAGE_FINALE_STATISTICS.md)：終章統計
*   [PAGE_PLAYER_ANALYSIS.md](pages/PAGE_PLAYER_ANALYSIS.md)：活躍玩家分析
*   [PAGE_PLAYER_PROFILE.md](pages/PAGE_PLAYER_PROFILE.md)：玩家狀態查詢
*   [PAGE_RESOURCE_ESTIMATOR.md](pages/PAGE_RESOURCE_ESTIMATOR.md)：預估資源計算機
*   [PAGE_MYSEKAI_MINING.md](pages/PAGE_MYSEKAI_MINING.md)：MySekai 採集計算機
*   [PAGE_EVENT_SONGS.md](pages/PAGE_EVENT_SONGS.md)：活動曲目及 MV
*   [PAGE_UNIT_ANALYSIS.md](pages/PAGE_UNIT_ANALYSIS.md)：團推分析（目前停用）
*   [PAGE_CHARACTER_ANALYSIS.md](pages/PAGE_CHARACTER_ANALYSIS.md)：推角分析（目前停用）
*   [PAGE_PLAYER_STRUCTURE.md](pages/PAGE_PLAYER_STRUCTURE.md)：玩家排名結構（目前停用）

## 組件

*   [COMPONENT_SIDEBAR.md](components/COMPONENT_SIDEBAR.md)：側邊導航欄
*   [COMPONENT_SEKAI_HOME_VIEW.md](components/COMPONENT_SEKAI_HOME_VIEW.md)：世界選單互動首頁
*   [COMPONENT_EVENT_HEADER_COUNTDOWN.md](components/COMPONENT_EVENT_HEADER_COUNTDOWN.md)：活動標頭倒數
*   [COMPONENT_EVENT_FILTER_GROUP.md](components/COMPONENT_EVENT_FILTER_GROUP.md)：活動篩選器群組
*   [COMPONENT_RANKING_ITEM.md](components/COMPONENT_RANKING_ITEM.md)：榜單列
*   [COMPONENT_WORLD_LINK_TABS.md](components/COMPONENT_WORLD_LINK_TABS.md)：World Link 章節標籤列
*   [COMPONENT_LEADER_STICKER_PANEL.md](components/COMPONENT_LEADER_STICKER_PANEL.md)：隊長應援貼紙牆
*   [COMPONENT_PORTAL_TOOLTIP.md](components/COMPONENT_PORTAL_TOOLTIP.md)：PortalTooltip 浮動提示

## 服務

*   [SERVICES_SPECIFICATION.md](services/SERVICES_SPECIFICATION.md)：服務層總覽
*   [SERVICE_HISEKAI_CLIENT.md](services/SERVICE_HISEKAI_CLIENT.md)：上游 API 存取
*   [SERVICE_SUPABASE_CLIENT.md](services/SERVICE_SUPABASE_CLIENT.md)：後端資料庫客戶端
*   [SERVICE_EVENTS_SERVICE.md](services/SERVICE_EVENTS_SERVICE.md)：活動清單
*   [SERVICE_RANKINGS_SERVICE.md](services/SERVICE_RANKINGS_SERVICE.md)：榜單
*   [SERVICE_STATS_SERVICE.md](services/SERVICE_STATS_SERVICE.md)：統計與重算
*   [SERVICE_DATA_SERVICE.md](services/SERVICE_DATA_SERVICE.md)：玩家個人資料代理

## 歸檔排程

排程檔：`.github/workflows/update-dashboard-data.yml`（Update Dashboard Data）。

| UTC | 台灣時間 |
| --- | --- |
| 20:30 | 次日 04:30 |
| 13:30 | 21:30 |

手動執行：在 GitHub Actions 頁面以 `workflow_dispatch` 觸發。勾選 `force` 會強制重灌最近兩期活動並重算玩家統計。流程與略過規則見 [SCRIPTS_SPECIFICATION.md](architecture/SCRIPTS_SPECIFICATION.md)。

## 資料涵蓋範圍

查詢日期：2026-12-23。期數以活動編號表示，沒有第 186 期。

### 總覽

*   `events` 資料表有 201 筆（第 1 至 202 期）。
*   已公布結果的活動有 187 期（第 1 至 189 期，不含第 166、186 期），全部都有榜單資料。
*   未公布的 14 期：第 166 期（測試資料）與第 190 至 202 期。
*   總榜 Top 100：187 期各有完整 100 名。

### 總榜榜線（Top 100 以外）

| 名次 | 有資料的期數 | 期數範圍 |
| --- | --- | --- |
| 200、300、400、500、1000、2000、3000、4000、5000、10000、20000、40000 | 187 | 第 1 至 189 期（全部） |
| 1500、2500 | 80 | 第 108 至 189 期 |
| 30000、50000 | 179 | 第 1 至 180 期 |
| 60000 | 8 | 第 181 至 189 期 |
| 80000 | 66 | 第 108 至 165 期、第 181 至 189 期 |
| 100000 | 129 | 第 1 至 107 期、第 167 至 189 期 |
| 150000 | 54 | 第 108 至 165 期（不含第 131、159、160、164 期） |
| 200000 | 32 | 第 54、63 至 68、72、78、81 至 88、90、91、93、95 至 106 期 |
| 300000 | 1 | 第 103 期 |

範圍內不含不存在或未公布的第 166、186 期。總榜沒有 7000 名的資料。

### World Link

`events` 資料表中的 World Link 活動共 14 期。有資料的 13 期：

| 期數 | 每期章節數 |
| --- | --- |
| 112、118、124、130、137 | 4 |
| 140 | 6 |
| 163、167、170、171、176 | 4 |
| 179 | 6 |
| 180（終章） | 1 |

第 202 期（5 章）尚未公布。

*   章節 Top 100：共 53 組，各有完整 100 名。
*   章節榜線：第 112 至 179 期的 52 個章節有 200、300、400、500、1000、2000、3000、4000、5000、7000、10000、20000 名。第 180 期沒有章節榜線。
