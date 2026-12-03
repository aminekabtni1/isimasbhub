import "server-only";

import { cache } from "react";

import { createClient } from "@/lib/supabase/server";

import type { FundingUnit, SourceEvidence } from "./types";

export const RADAR_PAGE_SIZE = 12;

export type RadarUnitFilter = FundingUnit | "ALL" | "COLLABORATION";
export type RadarStatusFilter =
  | "current"
  | "open"
  | "upcoming"
  | "closed"
  | "verification"
  | "stale"
  | "archived"
  | "history";
export type RadarSort = "discovered" | "deadline" | "amount";

export interface RadarOpportunity {
  id: string;
  title: string;
  description: string;
  funding_organization: string;
  eligible_units: FundingUnit[];
  collaboration_units: FundingUnit[];
  funding_amount: number | null;
  currency: string | null;
  application_opens_on: string | null;
  application_deadline: string | null;
  eligibility_requirements: string | null;
  official_announcement_url: string;
  official_application_url: string | null;
  discovered_at: string;
  last_verified_at: string;
  status: string;
  is_recurring_program: boolean;
  cycle_identifier: string | null;
  raw_metadata: Record<string, unknown>;
  source_evidence: SourceEvidence[];
  stale_since: string | null;
  requires_manual_verification: boolean;
}

export interface RadarSource {
  id: string;
  name: string;
  official_url: string;
  funding_organization: string;
  relevant_units: FundingUnit[];
  source_type: string;
  enabled: boolean;
  monitoring_mode: "automated" | "manual";
  last_successful_check: string | null;
  last_check_status: string;
}

export interface RadarRun {
  completed_at: string;
  sources_checked: number;
  sources_succeeded: number;
  sources_failed: number;
}

const opportunityColumns = [
  "id",
  "title",
  "description",
  "funding_organization",
  "eligible_units",
  "collaboration_units",
  "funding_amount",
  "currency",
  "application_opens_on",
  "application_deadline",
  "eligibility_requirements",
  "official_announcement_url",
  "official_application_url",
  "discovered_at",
  "last_verified_at",
  "status",
  "is_recurring_program",
  "cycle_identifier",
  "raw_metadata",
  "source_evidence",
  "stale_since",
  "requires_manual_verification",
].join(",");

function safeSearch(value: string) {
  return value.replace(/[,%().]/g, " ").replace(/\s+/g, " ").trim().slice(0, 100);
}

export async function getRadarDirectory(input: {
  query: string;
  unit: RadarUnitFilter;
  status: RadarStatusFilter;
  sort: RadarSort;
  page: number;
}) {
  const supabase = await createClient();
  let request = supabase.from("funding_opportunities").select(opportunityColumns, { count: "exact" });
  if (input.status === "archived") request = request.eq("status", "archived");
  else if (input.status === "verification") {
    request = request.eq("requires_manual_verification", true).neq("status", "archived");
  } else if (input.status === "stale") {
    request = request.not("stale_since", "is", null).neq("status", "archived");
  } else if (input.status === "current") request = request.neq("status", "archived");
  else if (input.status !== "history") request = request.eq("status", input.status);

  const search = safeSearch(input.query);
  if (search) {
    request = request.or(
      `title.ilike.%${search}%,funding_organization.ilike.%${search}%`,
    );
  }
  if (input.unit === "COLLABORATION") {
    request = request.not("collaboration_units", "eq", "{}");
  } else if (input.unit !== "ALL") {
    request = request.contains("eligible_units", [input.unit]);
  }

  const order =
    input.sort === "deadline"
      ? { column: "application_deadline", ascending: true }
      : input.sort === "amount"
        ? { column: "funding_amount", ascending: false }
        : { column: "discovered_at", ascending: false };
  const from = (input.page - 1) * RADAR_PAGE_SIZE;
  const { data, count, error } = await request
    .order(order.column, { ascending: order.ascending, nullsFirst: false })
    .order("discovered_at", { ascending: false })
    .range(from, from + RADAR_PAGE_SIZE - 1);

  if (error) throw new Error(`Could not load funding opportunities: ${error.message}`);
  return { rows: (data ?? []) as unknown as RadarOpportunity[], total: count ?? 0 };
}

export const getRadarOpportunity = cache(async (id: string) => {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("funding_opportunities")
    .select(opportunityColumns)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Could not load the funding opportunity: ${error.message}`);
  return data as unknown as RadarOpportunity | null;
});

async function countOpportunities(
  status?: "open" | "upcoming",
  requiresVerification?: boolean,
) {
  const supabase = await createClient();
  let request = supabase
    .from("funding_opportunities")
    .select("id", { count: "exact", head: true })
    .neq("status", "archived");
  if (status) request = request.eq("status", status);
  if (requiresVerification) request = request.eq("requires_manual_verification", true);
  const { count, error } = await request;
  if (error) throw new Error(`Could not load Funding Radar totals: ${error.message}`);
  return count ?? 0;
}

export async function getRadarOverview() {
  const supabase = await createClient();
  const [open, upcoming, verification, runResult, sourcesResult] = await Promise.all([
    countOpportunities("open"),
    countOpportunities("upcoming"),
    countOpportunities(undefined, true),
    supabase
      .from("funding_crawl_runs")
      .select("completed_at,sources_checked,sources_succeeded,sources_failed")
      .in("status", ["success", "partial"])
      .order("completed_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("funding_sources")
      .select("id,name,official_url,funding_organization,relevant_units,source_type,enabled,monitoring_mode,last_successful_check,last_check_status")
      .order("funding_organization")
      .order("name"),
  ]);

  if (runResult.error) throw new Error(`Could not load crawler history: ${runResult.error.message}`);
  if (sourcesResult.error) throw new Error(`Could not load funding sources: ${sourcesResult.error.message}`);
  const sources = (sourcesResult.data ?? []) as unknown as RadarSource[];
  return {
    open,
    upcoming,
    verification,
    lastRun: runResult.data as RadarRun | null,
    sources,
    automaticSources: sources.filter((source) => source.enabled && source.monitoring_mode === "automated").length,
    manualSources: sources.filter((source) => source.monitoring_mode === "manual").length,
  };
}
