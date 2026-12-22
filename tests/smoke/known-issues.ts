// 目前就存在、尚未修好的問題。符合的失敗不會讓測試失敗；
// 修好之後測試會提示，請把該筆刪掉。
import type { PageName, Problem, Width } from './harness';

export interface KnownIssue {
    page: PageName;
    width: Width;
    check: Problem['check'];
    note: string;
}

export const KNOWN_ISSUES: KnownIssue[] = [];
