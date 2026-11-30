import assert from "node:assert/strict";

import { parseMemberCsv, serializeMemberCsv } from "../src/modules/hr/csv.ts";

const parsed = parseMemberCsv(
  'full_name,ieee_id\r\n"Example, Member",001234\r\nSecond Member,000007\r\nSecond Member,000007\r\n,42',
);

assert.equal(parsed.records.length, 2);
assert.equal(parsed.records[0].fullName, "Example, Member");
assert.equal(parsed.records[0].ieeeId, "001234");
assert.equal(parsed.records[1].ieeeId, "000007");
assert.ok(parsed.issues.some((issue) => issue.message.includes("duplicated in this file")));
assert.ok(parsed.issues.some((issue) => issue.message.includes("Full name")));

const invalidHeader = parseMemberCsv("name,id\nMember,001");
assert.equal(invalidHeader.records.length, 0);
assert.ok(invalidHeader.issues.some((issue) => issue.message.toLowerCase().includes("header")));

const exported = serializeMemberCsv([
  { fullName: "Example, Member", ieeeId: "001234" },
]);
const roundTrip = parseMemberCsv(exported);
assert.deepEqual(roundTrip.records.map(({ fullName, ieeeId }) => ({ fullName, ieeeId })), [
  { fullName: "Example, Member", ieeeId: "001234" },
]);

console.log("Member CSV parsing, validation, duplicate detection, and text ID preservation passed.");
