# 📄 服務層規格說明書 (Services Specification)

**撰寫日期**: 2026-03-16
**版本號**: 2.0.0

本文件說明 **PJSK TW Observatory** 的服務模組與職責。前端只有 `src/services/cardService.ts`；讀寫 Supabase 與上游 API 的模組在 `api/` 與 `scripts/`。

## 1. 架構概述

*   **前端服務層** (`src/services/`)：React 組件使用的卡片資料。
*   **伺服器端模組** (`api/_lib/`)：API 函式與排程共用的查詢、格式轉換與降級邏輯。

## 2. 服務模組詳解

### 2.1. 前端服務層 (`src/services/`)

| 服務名稱 | 檔案路徑 | 職責說明 |
| :--- | :--- | :--- |
| **CardService** | `src/services/cardService.ts` | 處理卡片資料的獲取與轉換，包含卡片屬性、技能與數值解析。 |

### 2.2. 後端服務層 (`api/_lib/`)
各模組的規格書如下：

| 服務模組配置 | 規格書引導 (Specification Docs) | 核心職責概述 |
| :--- | :--- | :--- |
| **RankingsService** | [SERVICE_RANKINGS_SERVICE.md](./SERVICE_RANKINGS_SERVICE.md) | 「大一統 API」的核編層，合併 Top100 與邊界。 |
| **StatsService** | [SERVICE_STATS_SERVICE.md](./SERVICE_STATS_SERVICE.md) | 背景批量聚合演算法、統計與降級聚合防護。 |
| **Events** | [SERVICE_EVENTS_SERVICE.md](./SERVICE_EVENTS_SERVICE.md) | 活動清單端點與排程同步。 |
| **Player Profile** | [SERVICE_DATA_SERVICE.md](./SERVICE_DATA_SERVICE.md) | 玩家個人資料代理。 |
| **Upstream** | [SERVICE_HISEKAI_CLIENT.md](./SERVICE_HISEKAI_CLIENT.md) | 上游網址與大整數保護。 |
| **SupabaseClient** | [SERVICE_SUPABASE_CLIENT.md](./SERVICE_SUPABASE_CLIENT.md) | 高層級寫入 (Service Role) 安全節點。 |

## 3. 視圖鉤子層橋接 (React Hooks Layer)
請注意，前端取得與消化 API Server 資源的最前線統一被封裝在自訂鉤子之中。
由於本專案仰賴即時與巨量呈現，鉤子必須掌握本地快取的重任。
*   👉 **請參閱**: [HOOKS_SPECIFICATION.md](../architecture/HOOKS_SPECIFICATION.md) 了解 `useRankings` 與 `useEventList` 這兩大統馭畫面的狀態引擎其結構與生命週期綁定方式。

## 4. 資料獲取策略 (Data Fetching Strategy)

各端點的主要來源與備援不同（資料庫或 Hi Sekai API），見 [API_ARCHITECTURE.md](../architecture/API_ARCHITECTURE.md)。

## 5. 序列圖範例 (Sequence Diagram)

```mermaid
sequenceDiagram
    participant View as 展示層 (Component)
    participant API as /api
    participant DB as Supabase
    participant Up as Hi Sekai API

    View->>API: GET /api/event/list
    API->>DB: 查詢 events
    alt 有資料
        DB-->>API: events
    else 失敗或空
        API->>Up: GET /event/list
        Up-->>API: 活動清單
    end
    API-->>View: { source, data }
```
