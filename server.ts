import "dotenv/config";
import express from "express";
import { createServer as createViteServer } from "vite";
import fs from "fs";
import path from "path";
import { pathToFileURL } from "url";
import { parse as parseQuery } from "querystring";
import type { VercelRequest, VercelResponse } from "@vercel/node";

// 本機開發用的路由轉接層：API 邏輯一律在 api/，這裡只模擬 Vercel 的路由行為

type Handler = (req: VercelRequest, res: VercelResponse) => unknown;
type Params = Record<string, string>;

// 將 /api/event/:id/rankings 這類樣式轉成比對函式
function compile(pattern: string) {
  const source = pattern
    .split("/")
    .map(seg => seg.startsWith(":")
      ? `(?<${seg.slice(1)}>[^/]+)`
      : seg.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("/");
  const regex = new RegExp(`^${source}/?$`);
  return (pathname: string): Params | null => {
    const match = regex.exec(pathname);
    if (!match) return null;
    return Object.fromEntries(
      Object.entries(match.groups ?? {}).map(([key, value]) => [key, decodeURIComponent(value)])
    );
  };
}

// 掃描 api/（略過 _ 開頭者），靜態路段優先於 [param]
async function loadRoutes() {
  const apiDir = path.join(process.cwd(), "api");
  const files = fs.readdirSync(apiDir, { recursive: true, encoding: "utf8" })
    .map(file => file.split(path.sep))
    .filter(segs => !segs.some(s => s.startsWith("_")))
    .filter(segs => /(?<!\.d)\.ts$/.test(segs[segs.length - 1]));

  // 排序鍵：靜態路段記 0、動態路段記 1
  const rank = (segs: string[]) => segs.map(s => (s.startsWith("[") ? "1" : "0")).join("");
  files.sort((a, b) => rank(a).localeCompare(rank(b)));

  return Promise.all(files.map(async segs => {
    const route = ["/api", ...segs]
      .join("/")
      .replace(/\.ts$/, "")
      .replace(/\/index$/, "")
      .replace(/\[(\w+)\]/g, ":$1");
    // 動態載入：確保 dotenv 先於 api 模組建立 Supabase client
    const mod = await import(pathToFileURL(path.join(apiDir, ...segs)).href);
    // tsx 以 CJS 載入時，default export 會多包一層
    const handler: Handler = mod.default?.default ?? mod.default;
    return { match: compile(route), handler };
  }));
}

function loadRewrites() {
  const config = JSON.parse(fs.readFileSync(path.join(process.cwd(), "vercel.json"), "utf8"));
  const rewrites: { source: string; destination: string }[] = config.rewrites ?? [];
  return rewrites.map(({ source, destination }) => ({ match: compile(source), destination }));
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  const routes = await loadRoutes();
  const rewrites = loadRewrites();

  const findRoute = (pathname: string) => {
    for (const { match, handler } of routes) {
      const params = match(pathname);
      if (params) return { handler, params };
    }
    return null;
  };

  // 有對應檔案者直接執行，否則套用 vercel.json 的 rewrites
  const resolve = (pathname: string) => {
    const direct = findRoute(pathname);
    if (direct) return { ...direct, query: {} };

    for (const { match, destination } of rewrites) {
      const params = match(pathname);
      if (!params) continue;
      const [target, search = ""] = destination
        .replace(/:(\w+)/g, (raw, key) => (key in params ? encodeURIComponent(params[key]) : raw))
        .split("?");
      const route = findRoute(target);
      return route && { ...route, query: parseQuery(search) };
    }
    return null;
  };

  app.use("/api", async (req, res) => {
    try {
      const found = resolve(req.baseUrl + req.path);
      if (!found) return void res.status(404).json({ error: "Not found" });

      // Express 5 的 req.query 是 getter，需重新定義才能併入路徑參數
      Object.defineProperty(req, "query", {
        value: { ...req.query, ...found.query, ...found.params },
        enumerable: true,
        configurable: true,
      });
      await found.handler(req as unknown as VercelRequest, res as unknown as VercelResponse);
    } catch (error) {
      console.error(`[Server] ${req.originalUrl} 執行失敗:`, error);
      if (res.headersSent) res.end();
      else res.status(500).json({ error: "Internal server error" });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.use((req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "127.0.0.1", () => {
    console.log(`Server running on http://127.0.0.1:${PORT}`);
  });
}

startServer();
