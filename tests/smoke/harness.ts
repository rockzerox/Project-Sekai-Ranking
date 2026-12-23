// 冒煙測試共用工具：啟動伺服器、開 Edge、攔截請求，並「以寬度 W、假資料狀態 S 開啟頁面 X」。
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import net from 'node:net';
import { gzipSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser, type Page, type Route } from 'playwright-core';
import { UI_TEXT } from '../../src/config/uiText';
import { liveResponses, profileResponse, type LiveState } from '../fixtures/live';

export const WIDTHS = { desktop: 1280, mobile: 375 } as const;
export type Width = keyof typeof WIDTHS;

/** 'home'、'pastDetail'、導覽列上的頁面名稱，或 '#/…' 網址（不在導覽列的頁面） */
export type PageName = string;
export const LIVE_PAGE: PageName = UI_TEXT.sidebar.items.live;
export const PAST_PAGE: PageName = UI_TEXT.sidebar.items.past;

export interface Problem {
    check: 'content' | 'pageerror' | 'api' | 'database' | 'styles' | 'overflow' | 'fontsize' | 'a11y' | 'navigation' | 'bundle';
    reason: string;
}

export interface OpenedPage {
    page: Page;
    /** 操作頁面後，再等一次載入完成 */
    settle: () => Promise<void>;
    /** 目前累積到的問題（含版面與內容檢查） */
    check: () => Promise<Problem[]>;
    /** 開啟以來瀏覽器向本站要過的 JS，以及各自 gzip 後的大小 */
    scripts: () => Promise<{ path: string; gzip: number }[]>;
    close: () => Promise<void>;
}

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TINY_GIF = Buffer.from('R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==', 'base64');
const SETTLE_TIMEOUT = 20_000;
const QUIET_MS = 600;
const MIN_TEXT = 40;

// ─── Server ──────────────────────────────────────────────────────────────────

const freePort = () => new Promise<number>((resolve, reject) => {
    const probe = net.createServer();
    probe.on('error', reject);
    probe.listen(0, '127.0.0.1', () => {
        const { port } = probe.address() as net.AddressInfo;
        probe.close(() => resolve(port));
    });
});

// 只結束自己啟動的行程樹
function killTree(child: ChildProcess) {
    if (child.exitCode !== null || child.pid === undefined) return;
    if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F']);
    else child.kill('SIGKILL');
}

async function startServer() {
    const port = await freePort();
    const child = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], {
        cwd: ROOT,
        env: {
            ...process.env,
            NODE_ENV: 'production',
            PORT: String(port),
            // 伺服器端一律連不到上游（dotenv 不覆蓋既有的環境變數）
            HISEKAI_API_BASE: 'http://127.0.0.1:9',
        },
        stdio: ['ignore', 'pipe', 'pipe'],
    });
    const stop = () => killTree(child);
    process.once('exit', stop);
    for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => process.exit(1));

    let log = '';
    await new Promise<void>((resolve, reject) => {
        const fail = (why: string) => { stop(); reject(new Error(`伺服器啟動失敗（${why}）\n${log}`)); };
        const timer = setTimeout(() => fail('逾時'), 30_000);
        const onData = (data: Buffer) => {
            log = (log + data).slice(-4000);
            if (log.includes('Server running on')) { clearTimeout(timer); resolve(); }
        };
        child.stdout!.on('data', onData);
        child.stderr!.on('data', onData);
        child.once('exit', code => { clearTimeout(timer); fail(`exit ${code}`); });
    });

    return { baseURL: `http://127.0.0.1:${port}`, stop };
}

// ─── 請求攔截 ────────────────────────────────────────────────────────────────

type Cached = { status: number; headers: Record<string, string>; body: Buffer };

// 每個網址整輪只實際請求一次；由 Node 端抓取，不受單一分頁關閉影響
function createCache() {
    const cache = new Map<string, Promise<Cached>>();
    return async (route: Route) => {
        const request = route.request();
        const headers = await request.allHeaders();
        for (const key of Object.keys(headers)) {
            if (key.startsWith(':') || ['host', 'connection', 'accept-encoding'].includes(key)) delete headers[key];
        }
        const key = `${request.url()} ${headers.range ?? ''}`;
        let response = cache.get(key);
        if (!response) {
            response = fetch(request.url(), { headers, signal: AbortSignal.timeout(30_000) }).then(async res => {
                const out = Object.fromEntries(res.headers);
                delete out['content-encoding'];
                delete out['content-length'];
                delete out['transfer-encoding'];
                return { status: res.status, headers: out, body: Buffer.from(await res.arrayBuffer()) };
            });
            cache.set(key, response);
        }
        try {
            await route.fulfill(await response);
        } catch {
            await route.abort().catch(() => {}); // 抓取失敗會以 requestfailed 呈現
        }
    };
}

const json = (route: Route, body: unknown) =>
    route.fulfill({ status: 200, contentType: 'application/json; charset=utf-8', body: JSON.stringify(body) });

// ─── Harness ─────────────────────────────────────────────────────────────────

export async function startHarness() {
    const server = await startServer();
    let browser: Browser;
    try {
        browser = await chromium.launch({ channel: 'msedge', headless: true });
    } catch (error) {
        server.stop();
        throw error;
    }
    const cached = createCache();

    async function newPage(width: Width, state: LiveState) {
        const mobile = width === 'mobile';
        const context = await browser.newContext({
            viewport: { width: WIDTHS[width], height: mobile ? 812 : 800 },
            isMobile: mobile,
            hasTouch: mobile,
        });
        const live = liveResponses(state);

        // 後註冊的規則優先
        await context.route('**/*', route => {
            const request = route.request();
            if (request.resourceType() === 'image') {
                return new URL(request.url()).protocol === 'data:'
                    ? route.continue()
                    : route.fulfill({ status: 200, contentType: 'image/gif', body: TINY_GIF });
            }
            if (request.url().startsWith(server.baseURL)) return route.continue();
            if (new URL(request.url()).hostname.endsWith('hisekai.org')) return route.abort();
            return request.method() === 'GET' ? cached(route) : route.abort();
        });
        await context.route('**/api/**', route =>
            route.request().url().startsWith(server.baseURL) ? cached(route) : route.fallback());
        await context.route('**/api/event/live/**', route => {
            const url = new URL(route.request().url());
            const type = url.searchParams.get('type') ?? url.pathname.split('/').pop();
            return json(route, live[type as keyof typeof live] ?? live.rankings);
        });
        await context.route('**/api/user/*/profile', route =>
            json(route, profileResponse(new URL(route.request().url()).pathname.split('/')[3])));
        // 本機沒有 Vercel Analytics，請求會落到 index.html 而丟出語法錯誤
        await context.route('**/_vercel/insights/**', route =>
            route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));

        const page = await context.newPage();
        page.setDefaultTimeout(SETTLE_TIMEOUT);

        const problems: Problem[] = [];
        const pending = new Set<unknown>();
        const scripts: Promise<{ path: string; gzip: number }>[] = [];
        const isApi = (url: string) => new URL(url).pathname.startsWith('/api/');
        page.on('pageerror', error => problems.push({ check: 'pageerror', reason: error.message.slice(0, 300) }));
        page.on('request', request => {
            pending.add(request);
            // 資料庫只能經由 /api 存取
            const host = new URL(request.url()).hostname;
            if (host.endsWith('.supabase.co')) problems.push({ check: 'database', reason: `瀏覽器直接請求 ${host}` });
            // 樣式由建置產生，不得在瀏覽器端編譯
            if (host === 'cdn.tailwindcss.com') problems.push({ check: 'styles', reason: `瀏覽器請求 ${host}` });
        });
        page.on('requestfinished', request => pending.delete(request));
        page.on('requestfailed', request => {
            pending.delete(request);
            const why = request.failure()?.errorText ?? '';
            // ERR_ABORTED 是頁面自己取消的請求
            if (isApi(request.url()) && !why.includes('ERR_ABORTED')) {
                problems.push({ check: 'api', reason: `${new URL(request.url()).pathname} ${why}` });
            }
        });
        page.on('response', response => {
            const { origin, pathname } = new URL(response.url());
            // /_vercel/ 是本機的空白替身，不是打包結果
            if (response.request().resourceType() === 'script' && origin === server.baseURL && !pathname.startsWith('/_vercel/')) {
                scripts.push(response.body().then(body => ({ path: pathname, gzip: gzipSync(body).length })));
            }
            if (isApi(response.url()) && response.status() >= 400) {
                problems.push({ check: 'api', reason: `${new URL(response.url()).pathname} → HTTP ${response.status()}` });
            }
        });

        /** 等到沒有進行中的請求、沒有轉圈，且 main 內容不再變化 */
        async function settle() {
            const deadline = Date.now() + SETTLE_TIMEOUT;
            let previous = '';
            let quietSince = Date.now();
            while (Date.now() < deadline) {
                const current = await page.evaluate(() => {
                    const main = document.querySelector('main');
                    if (!main || main.querySelector('.animate-spin')) return '';
                    // 去掉數字，避免倒數計時讓內容永遠在變
                    return `${main.querySelectorAll('*').length}:${main.innerText.replace(/\d/g, '')}`;
                });
                if (!current || current !== previous || pending.size > 0) quietSince = Date.now();
                else if (Date.now() - quietSince >= QUIET_MS) return;
                previous = current;
                await page.waitForTimeout(100);
            }
            problems.push({ check: 'content', reason: `${SETTLE_TIMEOUT / 1000} 秒內沒有載入完成（仍在轉圈、請求未結束或內容持續變動）` });
        }

        async function check(): Promise<Problem[]> {
            const found = [...problems];
            const info = await page.evaluate(() => ({
                text: document.querySelector('main')?.innerText.trim() ?? '',
                alert: document.querySelector<HTMLElement>('main [role="alert"]')?.innerText,
                scrollWidth: Math.max(document.documentElement.scrollWidth, window.innerWidth),
                // 建置出的樣式表有載入且有內容
                hasStylesheet: Array.from(document.styleSheets)
                    .some(sheet => new URL(sheet.href ?? location.href).pathname.endsWith('.css') && sheet.cssRules.length > 0),
            }));
            if (!info.hasStylesheet) found.push({ check: 'styles', reason: '沒有載入 CSS 檔' });
            if (info.text.includes(UI_TEXT.pageError.title)) {
                found.push({ check: 'content', reason: `顯示錯誤邊界：${info.text.replace(/\s+/g, ' ').slice(0, 200)}` });
            } else if (info.alert) {
                found.push({ check: 'content', reason: `顯示錯誤訊息：${info.alert.replace(/\s+/g, ' ')}` });
            } else if (info.text.length < MIN_TEXT) {
                found.push({ check: 'content', reason: `main 幾乎沒有內容（${info.text.length} 字）` });
            }
            if (mobile && info.scrollWidth > WIDTHS.mobile + 1) {
                found.push({ check: 'overflow', reason: `頁面水平溢出（寬 ${info.scrollWidth}px）` });
            }
            // 看得到的控制項要有名稱，圖片要有 alt（裝飾用的給空字串）
            const unnamed = await page.evaluate(() => {
                const controls = document.querySelectorAll<HTMLElement>('button, a[href], input:not([type="hidden"]), select, textarea, [role="button"], [tabindex="0"]');
                const found = Array.from(controls)
                    .filter(el => el.checkVisibility({ visibilityProperty: true }))
                    .filter(el => {
                        const labels = [...((el as HTMLInputElement).labels ?? [])].map(l => l.textContent);
                        const text = el.matches('input, select, textarea') ? [] : [el.textContent, ...[...el.querySelectorAll('img')].map(i => i.alt)];
                        return ![el.getAttribute('aria-label'), el.getAttribute('aria-labelledby'), el.title, ...labels, ...text].some(t => t?.trim());
                    })
                    .map(el => `${el.tagName.toLowerCase()}.${el.className.toString().slice(0, 40)}`);
                const noAlt = Array.from(document.querySelectorAll('img:not([alt])')).map(el => `img ${el.getAttribute('src')?.slice(-30)}`);
                return [...found, ...noAlt];
            });
            if (unnamed.length) found.push({ check: 'a11y', reason: `${unnamed.length} 個沒有名稱的控制項或沒有 alt 的圖片：${unnamed.slice(0, 3).join('、')}` });
            if (mobile) {
                // 手機上 iOS 點入 16px 以下的欄位會自動放大頁面
                const small = await page.evaluate(() => Array.from(document.querySelectorAll('input, select, textarea'))
                    .filter(el => el.checkVisibility() && parseFloat(getComputedStyle(el).fontSize) < 16)
                    .map(el => `${el.tagName.toLowerCase()} ${getComputedStyle(el).fontSize}`));
                if (small.length) found.push({ check: 'fontsize', reason: `表單欄位小於 16px：${small.slice(0, 3).join('、')}` });
                // 圖表 SVG 軸標籤與貼紙牆圖樣除外
                const tiny = await page.evaluate(() => {
                    const found: string[] = [];
                    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
                    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
                        const el = node.parentElement;
                        const text = node.textContent?.trim();
                        if (!text || !el || el.closest('script, style, option, svg, [data-sticker-wall]')) continue;
                        if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
                        const size = parseFloat(getComputedStyle(el).fontSize);
                        if (size < 11) found.push(`「${text.slice(0, 12)}」${size}px`);
                    }
                    return found;
                });
                if (tiny.length) found.push({ check: 'fontsize', reason: `${tiny.length} 處文字小於 11px：${tiny.slice(0, 3).join('、')}` });
            }
            return found;
        }

        return { page, settle, check, problems, scripts: () => Promise.all(scripts), close: () => context.close() };
    }

    // ── 導覽 ────────────────────────────────────────────────────────────────
    const sidebarButtons = (page: Page) => page.locator('aside nav button[title]');
    const tabs = (page: Page) => page.locator('nav.md\\:hidden > button');
    const subItems = (page: Page) => page.locator('div.fixed.bottom-16 button');

    /** 由 DOM 找出導覽列上的所有頁面（不含 home），並回傳點擊方式 */
    async function navEntries(page: Page, width: Width) {
        const found: { name: PageName; go: (p: Page) => Promise<void> }[] = [];
        if (width === 'desktop') {
            await sidebarButtons(page).first().waitFor();
            for (const name of await sidebarButtons(page).evaluateAll(els => els.map(e => e.getAttribute('title')!))) {
                found.push({ name, go: p => p.locator(`aside nav button[title="${name}"]`).click() });
            }
            return found;
        }
        await tabs(page).first().waitFor();
        const count = await tabs(page).count();
        for (let i = 0; i < count; i++) {
            const tab = tabs(page).nth(i);
            await tab.click();
            const names = (await subItems(page).allInnerTexts()).map(t => t.trim());
            if (names.length === 0) {
                // 單一項目的分類：點分頁即前往
                found.push({ name: (await tab.getAttribute('aria-label'))!, go: p => tabs(p).nth(i).click() });
                continue;
            }
            names.forEach((name, k) => found.push({
                name,
                go: async p => { await tabs(p).nth(i).click(); await subItems(p).nth(k).click(); },
            }));
            await tab.click({ force: true }); // 收合子選單
        }
        return found;
    }

    /** 在已開啟的分頁上用導覽列前往指定頁面，並等它載入完成 */
    async function goTo(opened: OpenedPage, width: Width, name: PageName) {
        const entry = (await navEntries(opened.page, width)).find(e => e.name === name);
        if (!entry) throw new Error(`導覽列上找不到「${name}」`);
        await entry.go(opened.page);
        await opened.settle();
    }

    async function listPages(width: Width): Promise<PageName[]> {
        const opened = await newPage(width, 'normal');
        try {
            await opened.page.goto(server.baseURL);
            await opened.settle();
            return (await navEntries(opened.page, width)).map(e => e.name);
        } finally {
            await opened.close();
        }
    }

    /** 以指定寬度與假資料狀態開啟頁面，並等它載入完成。用完要呼叫 close() */
    async function open(name: PageName, width: Width, state: LiveState = 'normal'): Promise<OpenedPage> {
        const opened = await newPage(width, state);
        const { page, settle, problems } = opened;
        try {
            await page.goto(name.startsWith('#') ? `${server.baseURL}/${name}` : server.baseURL);
            await settle();
            if (name !== 'home' && !name.startsWith('#')) {
                const target = name === 'pastDetail' ? PAST_PAGE : name;
                await goTo(opened, width, target);
            }
            if (name === 'pastDetail') {
                await page.locator('main div.grid > button:not([disabled])').first().click();
                await page.getByRole('button', { name: /返回列表/ }).waitFor();
                await settle();
            }
        } catch (error) {
            problems.push({ check: 'navigation', reason: (error as Error).message.split('\n')[0] });
        }
        return opened;
    }

    return {
        baseURL: server.baseURL,
        listPages,
        open,
        goTo,
        async close() {
            await browser.close().catch(() => {});
            server.stop();
        },
    };
}
