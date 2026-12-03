import { beginCrawlRun, finishCrawlRun } from "./database.ts";
import { runFundingRadar } from "./crawler.ts";

const EXECUTION_BUDGET_MS = 45_000;

function sanitizeError(value: unknown) {
  const message = value instanceof Error ? value.message : String(value);
  return message.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/(bearer|secret|service[_-]?role)[^\s,;]*/gi, "$1=[redacted]").slice(0, 2000);
}

export async function executeFundingRadarMonitoring(trigger: "cron" | "manual" = "cron") {
  const claim = await beginCrawlRun(trigger, 120);
  if (!claim.acquired) return { accepted: false as const, reason: "already_running" as const, runId: claim.run_id };
  const started = Date.now();
  try {
    const report = await runFundingRadar({ persist: true, deadlineAt: started + EXECUTION_BUDGET_MS });
    const partial = report.budgetExceeded || report.sourcesFailed > 0 || report.sourcesBlocked > 0;
    const status = report.sourcesSucceeded === 0 && partial ? "failed" : partial ? "partial" : "success";
    const errors = report.failures.map((failure) => `${failure.source}: ${failure.reason}`).join(" | ");
    await finishCrawlRun(claim.run_id, status, {
      sources_checked: report.sourcesChecked,
      sources_succeeded: report.sourcesSucceeded,
      sources_failed: report.sourcesFailed + report.sourcesBlocked,
      opportunities_discovered: report.opportunities.length,
      opportunities_created: report.opportunitiesCreated,
      opportunities_updated: report.opportunitiesUpdated,
      duplicate_opportunities_skipped: report.duplicateOpportunitiesSkipped,
    }, errors ? sanitizeError(errors) : undefined);
    return { accepted: true as const, runId: claim.run_id, status, durationMs: Date.now() - started, report };
  } catch (error) {
    await finishCrawlRun(claim.run_id, "failed", {
      sources_checked: 0, sources_succeeded: 0, sources_failed: 0,
      opportunities_discovered: 0, opportunities_created: 0,
      opportunities_updated: 0, duplicate_opportunities_skipped: 0,
    }, sanitizeError(error));
    throw error;
  }
}
