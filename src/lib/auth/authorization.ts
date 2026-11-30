import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";

import {
  getOfficerIdentity,
  type OfficerRole,
  type OfficerUsername,
  type WorkspaceType,
} from "@/lib/auth/officer-identities";
import { canAccessWorkspace } from "@/lib/auth/workspace-access";
import { createClient } from "@/lib/supabase/server";

export type AuthorizedOfficer = {
  id: string;
  isActive: true;
  label: string;
  primaryWorkspaceType: OfficerRole;
  role: OfficerRole;
  unitCode: "SB" | "CS" | "CIS" | "RAS" | "WIE";
  unitId: string;
  username: OfficerUsername;
};

export type AuthorizedWorkspace = {
  id: string;
  name: string;
  type: WorkspaceType;
  unitId: string;
};

export type MandateSummary = {
  endDate: string | null;
  id: string;
  name: string;
  startDate: string | null;
  status: "active" | "archived";
};

async function loadAuthorizedOfficer(): Promise<AuthorizedOfficer | null> {
  const supabase = await createClient();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  const user = userData.user;

  if (userError || !user) {
    return null;
  }

  const { data: account, error: accountError } = await supabase
    .from("officer_accounts")
    .select("id, username, role, unit_id, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (accountError || !account || !account.is_active) {
    return null;
  }

  const mappedIdentity = getOfficerIdentity(account.username);

  if (
    !mappedIdentity ||
    mappedIdentity.email !== user.email ||
    mappedIdentity.role !== account.role
  ) {
    return null;
  }

  const { data: unit, error: unitError } = await supabase
    .from("organizational_units")
    .select("code")
    .eq("id", account.unit_id)
    .maybeSingle();

  if (unitError || !unit || unit.code !== mappedIdentity.unitCode) {
    return null;
  }

  return {
    id: account.id,
    isActive: true,
    label: mappedIdentity.label,
    primaryWorkspaceType: mappedIdentity.primaryWorkspaceType,
    role: mappedIdentity.role,
    unitCode: mappedIdentity.unitCode,
    unitId: account.unit_id,
    username: mappedIdentity.username,
  };
}

export const getAuthorizedOfficer = cache(loadAuthorizedOfficer);

export async function requireAuthorizedOfficer() {
  const officer = await getAuthorizedOfficer();

  if (!officer) {
    redirect("/login?error=unauthorized");
  }

  return officer;
}

export async function getPrimaryWorkspace(officer: AuthorizedOfficer) {
  const supabase = await createClient();
  const { data: workspace, error } = await supabase
    .from("workspaces")
    .select("id, name, type, unit_id")
    .eq("unit_id", officer.unitId)
    .eq("type", officer.primaryWorkspaceType)
    .maybeSingle();

  if (error || !workspace) {
    return null;
  }

  return {
    id: workspace.id,
    name: workspace.name,
    type: workspace.type as WorkspaceType,
    unitId: workspace.unit_id,
  } satisfies AuthorizedWorkspace;
}

export async function getAccessibleWorkspaces(officer: AuthorizedOfficer) {
  const supabase = await createClient();
  const { data: workspaces, error } = await supabase
    .from("workspaces")
    .select("id, name, type, unit_id")
    .order("name");

  if (error || !workspaces) {
    return [];
  }

  return workspaces
    .map(
      (workspace) =>
        ({
          id: workspace.id,
          name: workspace.name,
          type: workspace.type as WorkspaceType,
          unitId: workspace.unit_id,
        }) satisfies AuthorizedWorkspace,
    )
    .filter((workspace) => canAccessWorkspace(officer, workspace));
}

export async function getMandates(): Promise<MandateSummary[]> {
  const supabase = await createClient();
  const { data: mandates, error } = await supabase
    .from("mandates")
    .select("id, name, start_date, end_date, status")
    .order("created_at", { ascending: false });

  if (error || !mandates) {
    return [];
  }

  return mandates.map((mandate) => ({
    endDate: mandate.end_date,
    id: mandate.id,
    name: mandate.name,
    startDate: mandate.start_date,
    status: mandate.status as MandateSummary["status"],
  }));
}

export async function getAuthorizedWorkspace(
  workspaceId: string,
  officer: AuthorizedOfficer,
) {
  const supabase = await createClient();
  const { data: workspace, error } = await supabase
    .from("workspaces")
    .select("id, name, type, unit_id")
    .eq("id", workspaceId)
    .maybeSingle();

  if (error || !workspace) {
    return null;
  }

  const authorizedWorkspace = {
    id: workspace.id,
    name: workspace.name,
    type: workspace.type as WorkspaceType,
    unitId: workspace.unit_id,
  } satisfies AuthorizedWorkspace;

  return canAccessWorkspace(officer, authorizedWorkspace)
    ? authorizedWorkspace
    : null;
}
