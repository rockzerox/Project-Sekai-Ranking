# 🔌 上游 API 存取 (Upstream)

**文件代號**: `SERVICE_HISEKAI_CLIENT`
**檔案路徑**: `api/_lib/upstream.ts`
**主要用途**: 上游網址與大整數保護。

---

## 1. 功能概述 (Feature Overview)
`api/` 的程式以原生 `fetch` 呼叫上游，本模組提供共用的網址與字串處理。沒有封裝的 HTTP 客戶端，也沒有回應大小上限或請求逾時設定。

## 2. 技術實作 (Technical Implementation)
*   **`HISEKAI_API_BASE`**: 環境變數 `HISEKAI_API_BASE`，預設 `https://api.hisekai.org/tw`。排程另在 `scripts/cron/deps.ts` 定義固定網址。
*   **`quoteBigInts`**: 在 `JSON.parse` 前把 15 位數以上的整數加上引號，避免精度遺失。前端的同名函式在 `src/utils/bigInt.ts`。

## 3. 模組依賴 (Module Dependencies)
*   無外部依賴。
