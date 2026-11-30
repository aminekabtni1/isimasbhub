export const officerRoles = [
  "HR",
  "SECRETARY",
  "TREASURER",
  "EXECUTIVE",
  "ADMIN",
] as const;

export type OfficerRole = (typeof officerRoles)[number];
export type WorkspaceType = OfficerRole | "FUNDING";

type OfficerIdentity = {
  email: string;
  label: string;
  role: OfficerRole;
  unitCode: "SB" | "CS" | "CIS" | "RAS" | "WIE";
  primaryWorkspaceType: OfficerRole;
};

const internalEmailDomain = "officers.isima-sbhub.internal";

function identity(
  username: string,
  label: string,
  role: OfficerRole,
  unitCode: OfficerIdentity["unitCode"],
): OfficerIdentity {
  return {
    email: `${username}@${internalEmailDomain}`,
    label,
    role,
    unitCode,
    primaryWorkspaceType: role,
  };
}

export const officerIdentities = {
  admin: identity("admin", "Web Manager", "ADMIN", "SB"),
  sb_executive: identity(
    "sb_executive",
    "Chair and Vice Chair",
    "EXECUTIVE",
    "SB",
  ),
  sb_hr: identity("sb_hr", "SB Human Resources", "HR", "SB"),
  sb_secretary: identity("sb_secretary", "SB Secretary", "SECRETARY", "SB"),
  cs_secretary: identity("cs_secretary", "CS Secretary", "SECRETARY", "CS"),
  cis_secretary: identity(
    "cis_secretary",
    "CIS Secretary",
    "SECRETARY",
    "CIS",
  ),
  ras_secretary: identity(
    "ras_secretary",
    "RAS Secretary",
    "SECRETARY",
    "RAS",
  ),
  wie_secretary: identity(
    "wie_secretary",
    "WIE Secretary",
    "SECRETARY",
    "WIE",
  ),
  sb_treasurer: identity("sb_treasurer", "SB Treasurer", "TREASURER", "SB"),
  cs_treasurer: identity("cs_treasurer", "CS Treasurer", "TREASURER", "CS"),
  cis_treasurer: identity(
    "cis_treasurer",
    "CIS Treasurer",
    "TREASURER",
    "CIS",
  ),
  ras_treasurer: identity(
    "ras_treasurer",
    "RAS Treasurer",
    "TREASURER",
    "RAS",
  ),
  wie_treasurer: identity(
    "wie_treasurer",
    "WIE Treasurer",
    "TREASURER",
    "WIE",
  ),
} as const satisfies Record<string, OfficerIdentity>;

export type OfficerUsername = keyof typeof officerIdentities;

export function normalizeOfficerUsername(value: string) {
  return value.trim().toLowerCase();
}

export function getOfficerIdentity(value: string) {
  const username = normalizeOfficerUsername(value);

  if (username in officerIdentities) {
    return {
      username: username as OfficerUsername,
      ...officerIdentities[username as OfficerUsername],
    };
  }

  return null;
}
