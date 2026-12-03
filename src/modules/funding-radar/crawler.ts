import { extractHtmlOpportunities, extractRssItems } from "./extractor.ts";
import { fetchOfficialPage, mapBounded } from "./fetcher.ts";
import { extractLinks } from "./html.ts";
import { loadAutomatedSources, markSourceSnapshot, persistOpportunity, recordSourceCheck } from "./database.ts";
import type { CrawlReport, ExtractedOpportunity, FundingSource } from "./types.ts";

function hostBoundary(sources: FundingSource[]) {
  const hosts = new Set<string>();
  for (const source of sources) {
    const host = new URL(source.official_url).hostname.toLowerCase();
    hosts.add(host);
    if (host.startsWith("www.")) hosts.add(host.slice(4)); else hosts.add(`www.${host}`);
  }
  return hosts;
}

async function crawlSource(source: FundingSource, allowedHosts: Set<string>, deadlineAt?: number) {
  const maxPages = Math.max(1, Math.min(source.crawler_config.max_pages ?? 2, 5));
  const patterns = source.crawler_config.follow_patterns ?? ["fund", "grant", "proposal", "apply"];
  const queue = [source.official_url];
  const visited = new Set<string>();
  const opportunities: ExtractedOpportunity[] = [];
  while (queue.length && visited.size < maxPages) {
    if (deadlineAt && Date.now() >= deadlineAt) throw new Error("Execution budget reached.");
    const url = queue.shift()!;
    if (visited.has(url)) continue;
    visited.add(url);
    const page = await fetchOfficialPage(url, allowedHosts, deadlineAt);
    const rss = /xml|rss|atom/.test(page.contentType) || source.crawler_config.adapter === "rss";
    opportunities.push(...(rss ? extractRssItems(source, page.url, page.body) : extractHtmlOpportunities(source, page.url, page.body)));
    if (!rss && visited.size < maxPages) {
      const sourceHost = new URL(source.official_url).hostname;
      const links = extractLinks(page.body, new URL(page.url)).filter((link) => {
        const target = new URL(link);
        return target.hostname === sourceHost && patterns.some((pattern) => target.pathname.toLowerCase().includes(pattern.toLowerCase()));
      });
      for (const link of links) if (!visited.has(link) && !queue.includes(link)) queue.push(link);
    }
  }
  return [...new Map(opportunities.map((item) => [item.unique_identifier, item])).values()];
}

export async function runFundingRadar(options: { persist: boolean; deadlineAt?: number }): Promise<CrawlReport> {
  const sources = await loadAutomatedSources();
  const allowedHosts = hostBoundary(sources);
  const report: CrawlReport = { mode: options.persist ? "persist" : "dry-run", sourcesChecked: 0, sourcesSucceeded: 0, sourcesFailed: 0, sourcesBlocked: 0, budgetExceeded: false, opportunitiesCreated: 0, opportunitiesUpdated: 0, duplicateOpportunitiesSkipped: 0, opportunities: [], failures: [] };
  await mapBounded(sources, 3, async (source) => {
    if (options.deadlineAt && Date.now() >= options.deadlineAt) { report.budgetExceeded = true; return; }
    report.sourcesChecked += 1;
    try {
      const opportunities = await crawlSource(source, allowedHosts, options.deadlineAt);
      report.opportunities.push(...opportunities);
      report.sourcesSucceeded += 1;
      if (options.persist) {
        for (const opportunity of opportunities) {
          const persisted = await persistOpportunity(source.id, opportunity);
          if (persisted.outcome === "created") report.opportunitiesCreated += 1;
          else if (persisted.outcome === "updated") report.opportunitiesUpdated += 1;
          else report.duplicateOpportunitiesSkipped += 1;
        }
        await markSourceSnapshot(source.id, opportunities.map((item) => item.unique_identifier));
        await recordSourceCheck(source.id, "success");
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : "Unknown crawler failure";
      if (/execution budget reached/i.test(reason)) report.budgetExceeded = true;
      const blocked = /robots\.txt disallows|outside the approved|private network/i.test(reason);
      if (blocked) report.sourcesBlocked += 1; else report.sourcesFailed += 1;
      report.failures.push({ source: source.name, reason });
      if (options.persist) await recordSourceCheck(source.id, blocked ? "blocked" : "failed", reason);
    }
  });
  report.opportunities = [...new Map(report.opportunities.map((item) => [item.unique_identifier, item])).values()];
  return report;
}
