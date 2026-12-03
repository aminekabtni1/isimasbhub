import assert from "node:assert/strict";
import { runFundingRadar } from "../src/modules/funding-radar/crawler.ts";

const report = await runFundingRadar({ persist: false, deadlineAt: Date.now() - 1 });
assert.equal(report.budgetExceeded, true);
assert.equal(report.sourcesChecked, 0);
assert.equal(report.sourcesSucceeded, 0);
console.log("Funding Radar execution budget stops new source work before network crawling.");
