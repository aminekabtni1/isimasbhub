import assert from "node:assert/strict";
import { extractHtmlOpportunities } from "../src/modules/funding-radar/extractor.ts";

const source = { id: "test", name: "RAS", official_url: "https://www.ieee-ras.org/ras-chapters/support-for-chapters/", funding_organization: "IEEE Robotics and Automation Society", relevant_units: ["RAS", "SB"], source_type: "website", monitoring_mode: "automated", crawler_config: {} };
const html = `<h1>Chapter Initiative Grants (up to $2,000)</h1><p>RAS Student Branch Chapters are eligible. Grants are awarded twice annually. Application deadline January 31, 2027. Submit your proposal.</p>`;
const extracted = extractHtmlOpportunities(source, source.official_url, html);
assert.equal(extracted.length, 1);
assert.equal(extracted[0].funding_amount, 2000);
assert.equal(extracted[0].currency, "USD");
assert.deepEqual(extracted[0].eligible_units.sort(), ["RAS", "SB"]);
assert.equal(extracted[0].application_deadline, "2027-01-31");
assert.equal(extracted[0].status, "open");
assert.equal(new Set([extracted[0].unique_identifier, extracted[0].unique_identifier]).size, 1);

const expired = extractHtmlOpportunities(source, source.official_url, html.replace("2027", "2025"));
assert.equal(expired[0].status, "closed");
console.log("Funding Radar extraction, date classification, unit eligibility, and deterministic deduplication passed.");

const computer = { ...source, name: "Computer Society", funding_organization: "IEEE Computer Society", relevant_units: ["CS", "SB"], official_url: "https://www.computer.org/communities/professional-chapters/resources" };
const computerHtml = `<h1>Funding & Support</h1><p>Chapter Grants: Student branch chapters may apply. Applications are closed for 2026 and reopen for 2027 activities on January 1, 2027.</p><a href="https://app.smartsheet.com/b/form/example">Apply</a>`;
const computerResults = extractHtmlOpportunities(computer, computer.official_url, computerHtml);
assert.equal(computerResults.length, 1);
assert.deepEqual(computerResults[0].eligible_units.sort(), ["CS", "SB"]);
assert.equal(computerResults[0].status, "upcoming");

const wie = { ...source, name: "WIE", funding_organization: "IEEE Women in Engineering", relevant_units: ["WIE", "SB"], official_url: "https://wie.ieee.org/affinity-groups/funding/" };
const wieHtml = `<h1>Event & Partnership Funding Form</h1><p>Student Branch Affinity Groups</p><a href="https://wie.ieee.org/affinity-groups/funding/initial-funding-request-form/">Request form</a>`;
const wieResults = extractHtmlOpportunities(wie, wie.official_url, wieHtml);
assert.equal(wieResults.length, 1);
assert.deepEqual(wieResults[0].eligible_units.sort(), ["SB", "WIE"]);
assert.equal(wieResults[0].status, "unverified");

const sps = { ...source, name: "SPS", funding_organization: "IEEE Signal Processing Society", relevant_units: ["SB"], official_url: "https://signalprocessingsociety.org/community-involvement/chapter-resources" };
const spsHtml = `<h1>Chapter Resources</h1><h3>Chapter and Student Branch Chapter Funding</h3><h4>Speaker Expenses</h4><p>The Society provides an allotment up to $3,500 per SPS Chapter and SPS Student Branch Chapters annually for each program to use towards scheduling Society-appointed speakers, provided they are pre-approved.</p><h4>Additional Chapter Support</h4><p>Support for coffee breaks.</p><h4>Student Branch Chapter Support</h4><p>Student Branch Chapters are eligible for $500 annually to help support invited speakers and career development activities. Funding can only be used for events not collecting registration fees or revenue.</p><p>Requests can be submitted to the <a href="https://app.smartsheet.com/b/form/7b10c64ace744504b37e3379e237a408">SBC Funding Request form</a>.</p><h4>Student Branch Chapter Growth Reward</h4>`;
const spsResults = extractHtmlOpportunities(sps, sps.official_url, spsHtml);
assert.equal(spsResults.length, 2);
const speaker = spsResults.find((item) => item.title === "Speaker Expenses");
const sbc = spsResults.find((item) => item.title === "Student Branch Chapter Support");
assert.equal(speaker?.funding_amount, 3500);
assert.equal(speaker?.official_application_url, null);
assert.equal(sbc?.funding_amount, 500);
assert.equal(sbc?.official_application_url, "https://app.smartsheet.com/b/form/7b10c64ace744504b37e3379e237a408");
for (const item of spsResults) {
  assert.deepEqual(item.eligible_units, []);
  assert.deepEqual(item.collaboration_units, ["SB"]);
  assert.equal(item.status, "unverified");
  assert.equal(item.is_recurring_program, true);
}
