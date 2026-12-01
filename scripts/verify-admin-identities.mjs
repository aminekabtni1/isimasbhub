import assert from "node:assert/strict";

import { officerIdentities } from "../src/lib/auth/officer-identities.ts";

const expected = [
  "admin", "sb_executive", "sb_hr",
  "sb_secretary", "cs_secretary", "cis_secretary", "ras_secretary", "wie_secretary",
  "sb_treasurer", "cs_treasurer", "cis_treasurer", "ras_treasurer", "wie_treasurer",
];

assert.deepEqual(Object.keys(officerIdentities).sort(), expected.sort());
for (const [username, identity] of Object.entries(officerIdentities)) {
  assert.equal(identity.email, `${username}@officers.isima-sbhub.internal`);
  assert.ok(["HR","SECRETARY","TREASURER","EXECUTIVE","ADMIN"].includes(identity.role));
  assert.ok(["SB","CS","CIS","RAS","WIE"].includes(identity.unitCode));
  assert.equal(identity.primaryWorkspaceType, identity.role);
}
console.log("All 13 controlled officer identities verified.");
