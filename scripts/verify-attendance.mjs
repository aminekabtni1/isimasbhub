import assert from "node:assert/strict";

import QRCode from "qrcode";

import {
  matchAttendanceIdentity,
  normalizePersonName,
  similarity,
} from "../src/modules/hr/similarity.ts";
import { createAttendanceFingerprint } from "../src/modules/hr/attendance-rate-limit.ts";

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
  token: "a".repeat(64),
  ieeeId: "00123456",
  secret: "verification-only-secret",
});
const fingerprintB = createAttendanceFingerprint({
  token: "a".repeat(64),
  ieeeId: "00999999",
  secret: "verification-only-secret",
});
const fingerprintARepeat = createAttendanceFingerprint({
  token: "a".repeat(64),
  ieeeId: "00123456",
  secret: "verification-only-secret",
});
assert.notEqual(fingerprintA, fingerprintB);
assert.equal(fingerprintA, fingerprintARepeat);

console.log(
  "Attendance similarity decisions, static QR generation, and per-attendee rate-limit fingerprints passed.",
);
