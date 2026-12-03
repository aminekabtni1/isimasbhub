import { runFundingRadar } from "../src/modules/funding-radar/index.ts";
import { executeFundingRadarMonitoring } from "../src/modules/funding-radar/monitor.ts";

const persist = process.argv.includes("--persist");
const dryRun = process.argv.includes("--dry-run");
if (persist === dryRun) {
  console.error("Choose exactly one mode: --dry-run or --persist.");
  process.exitCode = 2;
} else {
  const execution = persist ? await executeFundingRadarMonitoring("manual") : null;
  const report = execution?.accepted ? execution.report : persist ? null : await runFundingRadar({ persist: false });
  const perUnit = report ? Object.fromEntries(["SB", "CS", "CIS", "RAS", "WIE"].map((unit) => [unit, report.opportunities.filter((opportunity) => opportunity.eligible_units.includes(unit)).length])) : {};
  console.log(JSON.stringify(execution ? { ...execution, report: undefined, opportunitiesPerUnit: perUnit } : { ...report, opportunitiesPerUnit: perUnit }, null, 2));
  if (!report || report.sourcesSucceeded === 0) process.exitCode = 1;
}
