import { assertSafeOfficialUrl } from "./security.ts";
import { robotsAllows } from "./robots.ts";

const MAX_BYTES = 1_500_000;
const RETRIES = 2;

export interface FetchedPage { url: string; contentType: string; body: string }

async function delay(ms: number) { await new Promise((resolve) => setTimeout(resolve, ms)); }

export async function fetchOfficialPage(input: string, allowedHosts: Set<string>, deadlineAt?: number): Promise<FetchedPage> {
  let current = await assertSafeOfficialUrl(input, allowedHosts);
  for (let redirects = 0; redirects <= 3; redirects += 1) {
    for (let attempt = 0; attempt <= RETRIES; attempt += 1) {
      const remaining = deadlineAt ? deadlineAt - Date.now() : 12_000;
      if (remaining <= 0) throw new Error("Execution budget reached.");
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), Math.min(12_000, remaining));
      try {
        if (!(await robotsAllows(current, allowedHosts, controller.signal))) throw new Error(`robots.txt disallows ${current.pathname}`);
        const response = await fetch(current, {
          signal: controller.signal, redirect: "manual",
          headers: { accept: "text/html,application/rss+xml,application/atom+xml,application/xml;q=0.9", "user-agent": "ISIMA-SBHub-FundingRadar/1.0 (+https://isimasbhub.vercel.app)" },
        });
        if (response.status >= 300 && response.status < 400) {
          const location = response.headers.get("location");
          if (!location) throw new Error(`Redirect ${response.status} had no location.`);
          current = await assertSafeOfficialUrl(new URL(location, current).href, allowedHosts);
          break;
        }
        if ((response.status === 429 || response.status >= 500) && attempt < RETRIES) { await delay(350 * 2 ** attempt); continue; }
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
        if (!/(html|xml|rss|atom)/.test(contentType)) throw new Error(`Unsupported content type: ${contentType || "unknown"}`);
        const length = Number(response.headers.get("content-length") ?? 0);
        if (length > MAX_BYTES) throw new Error("Response exceeds the crawler size limit.");
        const body = (await response.text()).slice(0, MAX_BYTES + 1);
        if (body.length > MAX_BYTES) throw new Error("Response exceeds the crawler size limit.");
        return { url: current.href, contentType, body };
      } catch (error) {
        if (deadlineAt && Date.now() >= deadlineAt) throw new Error("Execution budget reached.");
        throw error;
      } finally { clearTimeout(timeout); }
    }
  }
  throw new Error("Too many redirects.");
}

export async function mapBounded<T, R>(items: T[], concurrency: number, task: (item: T) => Promise<R>) {
  const results = new Array<R>(items.length);
  let cursor = 0;
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) { const index = cursor++; results[index] = await task(items[index]); }
  }));
  return results;
}
