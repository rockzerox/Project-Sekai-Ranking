export const HISEKAI_API_BASE = 'https://api.hisekai.org/tw';

/** 排程工作的外部相依，由進入點（或測試）提供 */
export interface JobDeps {
  fetch: typeof fetch;
  now: () => Date;
  delay: (ms: number) => Promise<unknown>;
  eventDetails: Record<string, any>;
}
