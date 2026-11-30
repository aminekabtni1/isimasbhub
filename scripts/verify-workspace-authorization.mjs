import assert from "node:assert/strict";

import { canAccessWorkspace } from "../src/lib/auth/workspace-access.ts";

const workspaceTypes = [
  "HR",
  "SECRETARY",
  "TREASURER",
  "EXECUTIVE",
  "ADMIN",
  "FUNDING",
];

const workspaces = ["own-unit", "other-unit"].flatMap((unitId) =>
  workspaceTypes.map((type) => ({ type, unitId })),
);

const expectedAccess = {
  HR: ["own-unit:HR"],
  SECRETARY: ["own-unit:SECRETARY", "own-unit:FUNDING"],
  TREASURER: ["own-unit:TREASURER", "own-unit:FUNDING"],
  EXECUTIVE: [
    "own-unit:HR",
    "own-unit:SECRETARY",
    "own-unit:TREASURER",
    "own-unit:EXECUTIVE",
    "own-unit:FUNDING",
    "other-unit:HR",
    "other-unit:SECRETARY",
    "other-unit:TREASURER",
    "other-unit:EXECUTIVE",
    "other-unit:FUNDING",
  ],
  ADMIN: ["own-unit:ADMIN"],
};

for (const [role, expected] of Object.entries(expectedAccess)) {
  const actual = workspaces
    .filter((workspace) =>
      canAccessWorkspace({ role, unitId: "own-unit" }, workspace),
    )
    .map((workspace) => `${workspace.unitId}:${workspace.type}`);

  assert.deepEqual(actual, expected, `${role} workspace access did not match`);
}

console.log("Workspace authorization verified for HR, Secretary, Treasurer, Executive, and Admin.");
