import { notFound } from "next/navigation";

import { WorkspaceShell } from "@/components/workspace/workspace-shell";
import {
  getAccessibleWorkspaces,
  getAuthorizedWorkspace,
  getMandates,
  requireAuthorizedOfficer,
} from "@/lib/auth/authorization";
import {
  getRadarDirectory,
  getRadarOpportunity,
  getRadarOverview,
  type RadarSort,
  type RadarStatusFilter,
  type RadarUnitFilter,
} from "@/modules/funding-radar/executive-data";
import { FundingRadarInterface } from "@/modules/funding-radar/executive-interface";

const unitFilters = new Set<RadarUnitFilter>(["ALL", "SB", "CS", "CIS", "RAS", "WIE", "COLLABORATION"]);
const statusFilters = new Set<RadarStatusFilter>(["current", "open", "upcoming", "closed", "verification", "stale", "archived", "history"]);
const sortOptions = new Set<RadarSort>(["discovered", "deadline", "amount"]);

function valueOf(value: string | string[] | undefined) { return typeof value === "string" ? value : undefined; }

export default async function FundingRadarPage({ params, searchParams }: {
  params: Promise<{ workspaceId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [officer, route, query] = await Promise.all([requireAuthorizedOfficer(), params, searchParams]);
  const workspace = await getAuthorizedWorkspace(route.workspaceId, officer);
  if (!workspace || officer.role !== "EXECUTIVE" || workspace.type !== "EXECUTIVE") notFound();

  const requestedUnit = valueOf(query.unit) as RadarUnitFilter | undefined;
  const requestedStatus = valueOf(query.status) as RadarStatusFilter | undefined;
  const requestedSort = valueOf(query.sort) as RadarSort | undefined;
  const requestedPage = Number.parseInt(valueOf(query.page) ?? "1", 10);
  const filters = {
    query: (valueOf(query.q) ?? "").slice(0, 100),
    unit: requestedUnit && unitFilters.has(requestedUnit) ? requestedUnit : "ALL" as RadarUnitFilter,
    status: requestedStatus && statusFilters.has(requestedStatus) ? requestedStatus : "current" as RadarStatusFilter,
    sort: requestedSort && sortOptions.has(requestedSort) ? requestedSort : "discovered" as RadarSort,
    page: Number.isFinite(requestedPage) && requestedPage > 0 ? requestedPage : 1,
  };
  const opportunityId = valueOf(query.opportunity);
  const [workspaces, mandates, directory, overview, opportunity] = await Promise.all([
    getAccessibleWorkspaces(officer),
    getMandates(),
    getRadarDirectory(filters),
    getRadarOverview(),
    opportunityId ? getRadarOpportunity(opportunityId) : Promise.resolve(null),
  ]);

  return <WorkspaceShell currentWorkspaceId={workspace.id} mandates={mandates} officer={officer} workspaces={workspaces}>
    <FundingRadarInterface workspaceId={workspace.id} directory={directory} opportunity={opportunity} overview={overview} filters={filters} />
  </WorkspaceShell>;
}
