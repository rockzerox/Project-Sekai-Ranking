# 📄 專案結構規格書 (Project Structure)

**撰寫日期**: 2026-03-22
**版本號**: 3.0.0

本文件詳細說明 **PJSK TW Observatory** 的專案目錄結構，旨在協助開發者與 AI 助手快速定位程式碼、腳本與規劃文件。

## 1. 目錄結構概覽

```text
root/
├── .agent/                 # ❤️ AI 助手協作核心 (Git-ignored)
│   ├── workflows/          # AI 自動化工作流 (.md 指令集)
│   ├── rules.md            # 專案專屬 AI 規範 (如隔離原則)
│   ├── docs_change_log.md  # 文件異動追蹤日誌
│   └── SESSION.md          # 任務進度與當前會話狀態
├── .github/                # GitHub Actions 工作流 (CI/CD)
├── api/                    # 🚀 Vercel Serverless Functions (後端)
│   ├── _lib/               # 後端共享邏輯 (不成為路由)
│   ├── event/              # list、[id]/rankings、live/rankings
│   ├── stats/              # border-stats、top-players
│   └── user/               # [id]/profile、[id]/rankings
├── docs/                   # 📄 技術文件與頁面規格 (Markdown)
│   ├── architecture/       # 架構設計、資料庫與基礎環境設定
│   ├── components/         # 共用原子與自訂組件規格
│   ├── pages/              # 各功能頁面規格 (如 LIVE_EVENT)
│   └── services/           # 後端微服務與 API Logic 規範
├── scripts/                # 🛠️ 自動化與維護腳本
│   ├── cron/               # 歸檔排程 (cron-runner.ts 為進入點)
│   └── maintenance/        # 手動回填與重算
├── src/                    # 💅 前端原始碼 (React + Vite)
│   ├── components/         # React 組件 (charts, icons, layout, pages, shared, ui)
│   ├── config/             # 遊戲常數、介面文字、導覽與 UI 配置
│   ├── contexts/           # ConfigContext
│   ├── data/               # eventDetail.json、song.json、WorldLinkDetail.json
│   ├── hooks/              # 資料、路由與互動鉤子
│   ├── services/           # cardService.ts
│   ├── utils/              # 純函式工具 (路由、時間、排名、快取等)
│   ├── App.tsx             # 根組件與頁面分派
│   ├── index.css           # Tailwind 進入點與淺色主題覆寫
│   └── index.tsx           # 進入點
├── tests/                  # 單元測試與瀏覽器冒煙測試
├── index.html              # HTML 進入點 (含首次繪製前套用主題的腳本)
├── server.ts               # 本機開發用的路由轉接層
├── tailwind.config.js      # Tailwind 設定 (搭配 postcss.config.js)
├── vercel.json             # rewrites 與靜態資源快取標頭
└── vite.config.ts          # Vite 建構配置
```

## 2. 目錄職責與設計模式

*   **`api/_lib/`**: 查詢、格式轉換與降級邏輯；端點檔案處理參數與回應。
*   **`scripts/`**:
    *   `cron`: GitHub Actions 呼叫的歸檔排程。
    *   `maintenance`: 手動執行的回填與重算。
*   **`.agent/`**: 專為 AI 協作設計的緩存區。其中 `rules.md` 是 AI 每一次工作的起點（Wake-up Protocol），`docs_change_log.md` 則確保文件同步的透明度。
*   **`docs/`**: 採用「行動文件」原則。當 API 或 UI 流程變動時，必須優先更新此目錄下的 `.md` 文件。索引見 [../README.md](../README.md)。
