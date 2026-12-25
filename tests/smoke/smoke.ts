// 瀏覽器冒煙測試。需要先建置（dist/）與 .env。
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { UI_TEXT } from '../../src/config/uiText';
import { LIVE_PAGE, startHarness, WIDTHS, type OpenedPage, type PageName, type Problem, type Width } from './harness';
import { KNOWN_ISSUES } from './known-issues';
import { PLAYER_PREFIX, type LiveState } from '../fixtures/live';

// 尚未開放：導覽列不得出現，維護畫面改由網址檢查
const HIDDEN_PAGES = ['unitAnalysis', 'characterAnalysis', 'playerStructure'] as const;

// 手機現時頁首次渲染的節點數上限（只先列 20 名、詳細統計展開才渲染）
const MAX_PHONE_LIVE_NODES = 2500;

const CONCURRENCY = 4; // 每個寬度同時開的頁數
const MIN_PAGES = 10; // 導覽列的頁面數下限，防止找不到頁面卻通過

// 即時榜頁在各狀態下一定要出現的文字
const LIVE_STATES: Record<LiveState, string> = {
    normal: PLAYER_PREFIX,
    worldLink: 'Ch.1',
    aggregating: '結算中',
};

// 榜線排名頁只在一般活動進行時有 NOW 列
const RANK_PAGE: PageName = UI_TEXT.sidebar.items.analysis;
const WL_PAGE: PageName = UI_TEXT.sidebar.items.worldLink;

// 打包結果不得含資料庫用戶端或其網址
const DATABASE_CLIENT = /supabase\.(co|in)\b|supabase-js|GoTrueClient|PostgrestClient|RealtimeClient/i;
const DIST = fileURLToPath(new URL('../../dist', import.meta.url));

const filesWithDatabaseClient = () => readdirSync(DIST, { recursive: true, encoding: 'utf8' })
    .filter(file => /\.(js|html)$/.test(file) && DATABASE_CLIENT.test(readFileSync(path.join(DIST, file), 'utf8')));

// 同一工作階段重複使用回應：活動清單與榜線統計各一次；現時榜單 30 秒內一次，重新整理鈕另送
const SHARED_URLS = ['/api/event/list', '/api/stats/border-stats', '/api/event/live/rankings'];

async function checkSharedRequests(harness: Awaited<ReturnType<typeof startHarness>>): Promise<string[]> {
    const failures: string[] = [];
    const opened = await harness.open('home', 'mobile');
    try {
        const sent: string[] = [];
        opened.page.on('request', request => sent.push(new URL(request.url()).pathname));
        const counts = () => SHARED_URLS.map(url => sent.filter(path => path === url).length).join('/');
        const expect = (step: string, wanted: string) => {
            if (counts() !== wanted) failures.push(`[requests] ${step}：清單/榜線/現時 應為 ${wanted}，實際 ${counts()}`);
        };

        await opened.page.reload();
        await opened.settle();
        expect('手機首頁', '1/1/1');

        await harness.goTo(opened, 'mobile', LIVE_PAGE);
        expect('手機首頁 → 現時活動', '1/1/1');

        await opened.page.getByRole('button', { name: UI_TEXT.liveRefresh.button }).first().click();
        await opened.settle();
        expect('按重新整理', '1/1/2');
    } catch (error) {
        failures.push(`[requests] ${(error as Error).message.split('\n')[0]}`);
    } finally {
        await opened.close();
    }
    return failures;
}

// 網址就是目前頁面：直接開啟、重新整理、上一頁、無效網址
async function checkRouting(harness: Awaited<ReturnType<typeof startHarness>>): Promise<string[]> {
    const failures: string[] = [];
    const opened = await harness.open('pastDetail', 'desktop');
    const { page, settle } = opened;
    const back = page.getByRole('button', { name: /返回列表/ });
    try {
        const detail = new URL(page.url()).hash;
        const expect = async (step: string, hash: string, inDetail: boolean) => {
            await settle();
            const actual = new URL(page.url()).hash;
            if (actual !== hash || (await back.count() > 0) !== inDetail) {
                failures.push(`[routing] ${step}：網址應為「${hash}」${inDetail ? '（詳情）' : ''}，實際「${actual}」`);
            }
        };
        if (!/^#\/past\/\d+$/.test(detail)) failures.push(`[routing] 詳情網址為「${detail}」`);
        await page.reload();
        await expect('重新整理', detail, true);
        await page.goBack();
        await expect('上一頁', '#/past', false);
        await page.goForward();
        await expect('下一頁', detail, true);
        await page.goto(`${harness.baseURL}/#/comparison`);
        await expect('以網址開啟', '#/comparison', false);
        await page.goto(`${harness.baseURL}/#/past/999999`);
        await expect('不存在的期數', '', false);
    } catch (error) {
        failures.push(`[routing] ${(error as Error).message.split('\n')[0]}`);
    } finally {
        await opened.close();
    }
    return failures;
}

// 篩選視窗：焦點移入，Esc 關閉並回到開啟它的按鈕
async function checkFilterDialog(harness: Awaited<ReturnType<typeof startHarness>>): Promise<string[]> {
    const failures: string[] = [];
    const opened = await harness.open(UI_TEXT.sidebar.items.past, 'desktop');
    try {
        const { page } = opened;
        const opener = page.getByRole('button', { name: UI_TEXT.common.filter.button }).first();
        const dialog = page.getByRole('dialog');
        await opener.press('Enter');
        const inside = await dialog.evaluate(el => el.contains(document.activeElement));
        await page.keyboard.press('Escape');
        if (!inside) failures.push('[dialog] 開啟後焦點沒有移入篩選視窗');
        if (await dialog.count()) failures.push('[dialog] Esc 沒有關閉篩選視窗');
        if (!await opener.evaluate(el => el === document.activeElement)) failures.push('[dialog] 關閉後焦點沒有回到按鈕');
    } catch (error) {
        failures.push(`[dialog] ${(error as Error).message.split('\n')[0]}`);
    } finally {
        await opened.close();
    }
    return failures;
}

// 首次開首頁要求的 JS（gzip）上限，且兩種首頁不互相下載
const HOME_BUDGET: Record<Width, { bytes: number; forbidden: RegExp }> = {
    mobile: { bytes: 130_000, forbidden: /\/HomeView-/ },
    desktop: { bytes: 175_000, forbidden: /\/MobileHomeView-/ },
};

async function checkHomeBudget(opened: OpenedPage, width: Width): Promise<Problem[]> {
    const scripts = await opened.scripts();
    const total = scripts.reduce((sum, s) => sum + s.gzip, 0);
    const { bytes, forbidden } = HOME_BUDGET[width];
    console.log(`首頁 JS（${width}）：${scripts.length} 個檔，gzip ${(total / 1000).toFixed(1)} KB`);
    const problems: Problem[] = [];
    if (!scripts.length || total > bytes) problems.push({ check: 'bundle', reason: `gzip ${total} bytes，上限 ${bytes}` });
    for (const s of scripts) {
        if (forbidden.test(s.path)) problems.push({ check: 'bundle', reason: `不該下載 ${s.path}` });
    }
    return problems;
}

interface Job { name: PageName; state: LiveState; expect?: string; reject?: string }

async function main() {
    const started = Date.now();
    const harness = await startHarness();
    const failures: string[] = filesWithDatabaseClient().map(file => `[bundle] ${file}: 打包結果含資料庫用戶端`);
    const known = new Set<string>();
    const seen = new Set<string>();
    let total = 0;

    const report = (width: Width, job: Job, problem: Problem) => {
        const issue = KNOWN_ISSUES.find(k => k.page === job.name && k.width === width && k.check === problem.check);
        const state = job.state === 'normal' ? '' : ` (${job.state})`;
        const line = `[${width} ${WIDTHS[width]}] ${job.name}${state} - ${problem.check}: ${problem.reason}`;
        if (issue) known.add(`${line}（${issue.note}）`);
        else failures.push(line);
    };

    async function run(width: Width, job: Job) {
        total++;
        try {
            const opened = await harness.open(job.name, width, job.state);
            try {
                const problems = await opened.check();
                if (job.expect && !(await opened.page.locator('main').innerText()).includes(job.expect)) {
                    problems.push({ check: 'content', reason: `畫面上沒有「${job.expect}」` });
                }
                if (job.reject && (await opened.page.locator('main').innerText()).includes(job.reject)) {
                    problems.push({ check: 'content', reason: `畫面上不該有「${job.reject}」` });
                }
                // World Link 章節頁籤只能有一組
                if (job.name === LIVE_PAGE && job.state === 'worldLink') {
                    const sets = await opened.page.locator('main button', { hasText: /^總榜/ }).count();
                    if (sets !== 1) problems.push({ check: 'content', reason: `章節頁籤應有 1 組，實際 ${sets} 組` });
                }
                // 排行表：桌面四張並列，手機一張、可選全部名次、預設 Top 100
                if (job.name === RANK_PAGE || job.name === WL_PAGE) {
                    const main = opened.page.locator('main');
                    if (job.name === WL_PAGE) await main.getByRole('button', { name: '排行榜' }).click();
                    const tables = await main.locator('table').count();
                    if (tables !== (width === 'mobile' ? 1 : 4)) problems.push({ check: 'content', reason: `排行表 ${tables} 張` });
                    if (width === 'mobile') {
                        const select = main.getByLabel('排名指標');
                        const lastScore = () => main.locator('tbody tr').last().locator('td').last().innerText();
                        const initial = [await select.inputValue(), await select.locator('option').count(), await lastScore()];
                        await select.selectOption('top1');
                        if (initial[0] !== 'top100' || initial[1] !== 11 || initial[2] === await lastScore()) {
                            problems.push({ check: 'content', reason: `單一排行表的名次選單不正確：${initial.join('、')}` });
                        }
                    }
                }
                if (job.name === LIVE_PAGE && width === 'mobile') {
                    const nodes = await opened.page.locator('*').count();
                    if (nodes > MAX_PHONE_LIVE_NODES) problems.push({ check: 'content', reason: `DOM 節點 ${nodes}，上限 ${MAX_PHONE_LIVE_NODES}` });
                }
                // 觸控點一下圖表要出現提示框
                if (job.name === LIVE_PAGE && job.state === 'normal' && width === 'mobile') {
                    await opened.page.locator('main [role=group][aria-label*="左右鍵"]').first().tap();
                    const tips = await opened.page.getByRole('tooltip').count();
                    if (tips !== 1) problems.push({ check: 'content', reason: `點圖表後應有 1 個提示框，實際 ${tips} 個` });
                }
                if (job.name === 'home') problems.push(...await checkHomeBudget(opened, width));
                for (const problem of problems) report(width, job, problem);
                for (const problem of problems) seen.add(`${job.name}|${width}|${problem.check}`);
            } finally {
                await opened.close();
            }
        } catch (error) {
            report(width, job, { check: 'navigation', reason: (error as Error).message.split('\n')[0] });
        }
    }

    try {
        await Promise.all((Object.keys(WIDTHS) as Width[]).map(async width => {
            const pages = await harness.listPages(width);
            if (pages.length < MIN_PAGES) {
                failures.push(`[${width}] navigation: 導覽列只找到 ${pages.length} 頁（至少要 ${MIN_PAGES}）`);
            }
            for (const view of HIDDEN_PAGES) {
                const label = UI_TEXT.sidebar.items[view];
                if (pages.includes(label)) failures.push(`[${width}] navigation: 導覽列不該有「${label}」`);
            }
            if (!pages.includes(LIVE_PAGE)) failures.push(`[${width}] navigation: 導覽列找不到「${LIVE_PAGE}」`);

            const jobs: Job[] = [
                { name: 'home', state: 'normal' },
                ...pages.filter(name => name !== LIVE_PAGE).map(name => ({ name, state: 'normal' as const, expect: name === RANK_PAGE ? 'NOW' : undefined })),
                { name: RANK_PAGE, state: 'worldLink', reject: 'NOW' },
                ...Object.entries(LIVE_STATES).map(([state, expect]) => ({ name: LIVE_PAGE, state: state as LiveState, expect })),
                { name: 'pastDetail', state: 'normal' },
                { name: `#/${HIDDEN_PAGES[0]}`, state: 'normal', expect: UI_TEXT.maintenance.title },
            ];
            const queue = [...jobs];
            await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
                for (let job = queue.shift(); job; job = queue.shift()) await run(width, job);
            }));
        }));
        failures.push(...(await Promise.all([checkSharedRequests(harness), checkRouting(harness), checkFilterDialog(harness)])).flat());
    } finally {
        await harness.close();
    }

    for (const line of known) console.log(`KNOWN ${line}`);
    for (const k of KNOWN_ISSUES) {
        if (!seen.has(`${k.page}|${k.width}|${k.check}`)) {
            console.log(`FIXED? 已知問題沒有再出現，請從 known-issues.ts 刪除：[${k.width}] ${k.page} - ${k.check}`);
        }
    }
    for (const line of failures) console.error(`FAIL ${line}`);
    console.log(`smoke: ${total} 次頁面檢查，${failures.length} 個失敗，${((Date.now() - started) / 1000).toFixed(1)} 秒`);
    process.exitCode = failures.length ? 1 : 0;
}

main().catch(error => {
    console.error(error);
    process.exit(1);
});
