import assert from "node:assert/strict";

import QRCode from "qrcode";

import {
  matchAttendanceIdentity,
  normalizePersonName,
  similarity,
} from "../src/modules/hr/similarity.ts";
import { createAttendanceFingerprint } from "../src/modules/hr/attendance-rate-limit.ts";
import { parseAttendanceCsv, serializeAttendanceCsv, parseConfigurableAttendanceCsv, serializeConfigurableAttendanceCsv } from "../src/modules/hr/csv.ts";
import { validateCustomResponses } from "../src/modules/hr/attendance-custom-fields.ts";

const members = [
  {
    createdAt: "2026-01-01T00:00:00Z",
    fullName: "Amina El Mansouri",
    ieeeId: "00123456",
    id: "11111111-1111-4111-8111-111111111111",
    updatedAt: "2026-01-01T00:00:00Z",
  },
];

assert.equal(normalizePersonName("  Amína   EL-Mansouri "), "amina el mansouri");
assert.equal(similarity("amina", "amina"), 1);

const exact = matchAttendanceIdentity(
  { fullName: "Amina El Mansouri", ieeeId: "00123456" },
  members,
);
assert.equal(exact.status, "auto_confirmed");

const similarId = matchAttendanceIdentity(
  { fullName: "Amina El Mansouri", ieeeId: "00123457" },
  members,
);
assert.equal(similarId.status, "pending");

const conflicting = matchAttendanceIdentity(
  { fullName: "Different Person", ieeeId: "00123456" },
  members,
);
assert.equal(conflicting.status, "pending");

const unknown = matchAttendanceIdentity(
  { fullName: "Unknown Visitor", ieeeId: "99999999" },
  members,
);
assert.equal(unknown.status, "unmatched");

const svg = await QRCode.toString(
  "https://example.test/attendance/0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
  { type: "svg" },
);
assert.match(svg, /<svg/);
assert.match(svg, /<path/);

const fingerprintA = createAttendanceFingerprint({
  fullName: "Amina El Mansouri",
  token: "a".repeat(64),
  ieeeId: "00123456",
  secret: "verification-only-secret",
});
const fingerprintB = createAttendanceFingerprint({
  fullName: "Another Guest",
  token: "a".repeat(64),
  ieeeId: "00999999",
  secret: "verification-only-secret",
});
const fingerprintARepeat = createAttendanceFingerprint({
  fullName: "Amina El Mansouri",
  token: "a".repeat(64),
  ieeeId: "00123456",
  secret: "verification-only-secret",
});
assert.notEqual(fingerprintA, fingerprintB);
assert.equal(fingerprintA, fingerprintARepeat);
const guestA = createAttendanceFingerprint({
  fullName: "Campus Guest A", ieeeId: "", token: "a".repeat(64), secret: "verification-only-secret",
});
const guestB = createAttendanceFingerprint({
  fullName: "Campus Guest B", ieeeId: "", token: "a".repeat(64), secret: "verification-only-secret",
});
assert.notEqual(guestA, guestB);
const guestCsv = parseAttendanceCsv("full_name,ieee_id\nCampus Guest,\n,000123\n,");
assert.equal(guestCsv.records.length, 2);
assert.equal(guestCsv.issues.length, 0);
assert.match(serializeAttendanceCsv([{ fullName: "Campus Guest", ieeeId: null }]), /"Campus Guest",""/);
const customFields = [{ id: "22222222-2222-4222-8222-222222222222", label: "Track", type: "dropdown", required: true, options: ["Technical", "Leadership"], position: 0 }];
const customCsv = parseConfigurableAttendanceCsv("full_name,ieee_id,Track\nCampus Guest,,Technical", customFields);
assert.equal(customCsv.records.length, 1);
assert.equal(validateCustomResponses(customFields, customCsv.records[0].customResponses).error, undefined);
assert.match(serializeConfigurableAttendanceCsv([{ fullName: "Campus Guest", ieeeId: null, responses: [{ fieldId: customFields[0].id, value: "Technical" }] }], customFields), /Track/);
assert.match(validateCustomResponses(customFields, []).error, /required/);

console.log(
  "Attendance similarity decisions, static QR generation, and per-attendee rate-limit fingerprints passed.",
);
