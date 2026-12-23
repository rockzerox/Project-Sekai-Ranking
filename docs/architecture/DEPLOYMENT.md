# 📦 PJSK TW Observatory 部署說明書 (Deployment Guide)

## 1. 系統組成 (Architecture Overview)

| 部分 | 內容 | 執行位置 |
| :--- | :--- | :--- |
| 前端 | React 18 SPA，Vite 打包為 `dist/`，Tailwind 於建置時產生 CSS | Vercel 靜態檔 |
| API | `api/` 下的 Serverless Functions | Vercel |
| 資料庫 | Supabase (PostgreSQL) | Supabase |
| 上游資料 | Hi Sekai API | 外部服務 |
| 歸檔排程 | `.github/workflows/update-dashboard-data.yml` | GitHub Actions |

API 細節見 [API_ARCHITECTURE.md](API_ARCHITECTURE.md)，排程見 [SCRIPTS_SPECIFICATION.md](SCRIPTS_SPECIFICATION.md)。

## 2. 環境需求 (Prerequisites)

*   **Node.js**: 20.19 以上的 20 系列、22.13 以上的 22 系列，或 24 以上（`package-lock.json` 中相依套件的要求；`package.json` 的 `engines` 寫的是 `>=18`）。歸檔排程使用 Node 24。
*   **Supabase 專案**: 資料表結構見 [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md)。
*   **Microsoft Edge**: 只有跑瀏覽器冒煙測試的機器需要。

## 3. 環境變數 (Environment Variables)

前端不使用任何環境變數，打包結果不含資料庫用戶端。

| 變數名稱 | Vercel 函式 | 本機 `server.ts` | GitHub Actions 排程 | 說明 |
| :--- | :---: | :---: | :---: | :--- |
| `SUPABASE_URL` | 必要 | 必要 | 必要（Secret） | 未設定時改用 `VITE_SUPABASE_URL` |
| `SUPABASE_SERVICE_ROLE_KEY` | 必要 | 必要 | 必要（Secret） | 服務金鑰，只能放在伺服器端 |
| `HISEKAI_API_BASE` | 選用 | 選用 | 不使用 | `api/` 預設 `https://api.hisekai.org/tw`；排程的網址寫在 `scripts/cron/deps.ts` |
| `FORCE_RELOAD` | 不使用 | 不使用 | 由手動觸發的 `force` 帶入 | 見排程文件 |
| `PORT` | 不使用 | 選用 | 不使用 | 預設 3000 |

本機把變數寫在專案根目錄的 `.env`（已列入 `.gitignore`）。`scripts/maintenance/` 的部分腳本另讀 `.env.migration`（見 `scripts/_client.ts`）。

## 4. 指令 (Build & Test)

```bash
npm install            # 安裝依賴
npm run dev            # 本機開發：tsx watch server.ts，http://127.0.0.1:3000
npm run build          # 型別檢查（前端、api、scripts）後執行 vite build，輸出 dist/
npm run typecheck      # 只做型別檢查
npm run lint           # ESLint
npm test               # build 後同時執行單元測試與冒煙測試
npm run test:unit      # tests/unit/
npm run test:smoke     # tests/smoke/（需要 dist/、.env 與 Edge）
```

`npm run preview` 只提供 `dist/` 靜態檔，沒有 API。

## 5. 部署 (Vercel)

*   建置指令 `npm run build`，輸出目錄 `dist`。
*   `api/` 下的檔案部署為 Serverless Functions。
*   `vercel.json` 定義榜單端點的 `rewrites` 與 `/assets/*` 的長效快取標頭。
*   前端路由使用網址 `#` 片段，不需要伺服器端的 SPA 改寫規則。
*   在 Vercel 專案設定第 3 節標示「Vercel 函式」必要的變數。
*   訪客分析使用 `@vercel/analytics`，見 [ANALYTICS.md](ANALYTICS.md)。

## 6. 維護 (Maintenance)

### 6.1 資料庫存取
*   讀寫資料庫的程式（`api/`、`scripts/`）使用服務金鑰。
*   Supabase 上的 RLS 政策設定不在本 repo 中。

### 6.2 排程
*   GitHub 會停用 60 天沒有任何活動的公開 repo 的排程工作流程，需到 Actions 頁面重新啟用。
*   排程失敗時工作流程以非零狀態結束，紀錄在 GitHub Actions。

### 6.3 故障排除 (Troubleshooting)
*   **API 回 503 或 500**: 檢查 `SUPABASE_URL`、`SUPABASE_SERVICE_ROLE_KEY`，以及上游 API 是否可連線；看 Vercel 函式紀錄。
*   **`npm run build` 失敗**: 先看型別檢查指出的是哪一個 tsconfig（前端、`api/`、`scripts/`）。
*   **冒煙測試無法啟動瀏覽器**: 測試以 `msedge` 通道啟動 Playwright，需安裝 Microsoft Edge。
