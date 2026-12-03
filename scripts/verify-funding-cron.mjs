import assert from "node:assert/strict";
import { authorizeCronRequest } from "../src/modules/funding-radar/cron-auth.ts";

assert.deepEqual(authorizeCronRequest(null, undefined), { authorized: false, status: 503, code: "cron_not_configured" });
assert.deepEqual(authorizeCronRequest("Bearer wrong", "correct"), { authorized: false, status: 401, code: "unauthorized" });
assert.deepEqual(authorizeCronRequest("Basic correct", "correct"), { authorized: false, status: 401, code: "unauthorized" });
assert.deepEqual(authorizeCronRequest("Bearer correct", "correct"), { authorized: true });
console.log("Funding Radar cron authorization rejection and acceptance checks passed.");
