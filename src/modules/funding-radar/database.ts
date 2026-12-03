import { createClient } from "@supabase/supabase-js";
import type { ExtractedOpportunity, FundingSource, PersistenceOutcome } from "./types.ts";

export function crawlerDatabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL and a server-only Supabase secret key are required.");
  if (!url.includes("ohljecebybnsrxneaban.supabase.co")) throw new Error("Crawler persistence is restricted to the ISIMA SBHub Supabase project.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
}

export async function loadAutomatedSources() {
  const db = crawlerDatabase();
  const { data, error } = await db.from("funding_sources").select("id,name,official_url,funding_organization,relevant_units,source_type,monitoring_mode,crawler_config").eq("enabled", true).eq("monitoring_mode", "automated").order("name");
  if (error) throw error;
  return (data ?? []) as FundingSource[];
}

export async function persistOpportunity(sourceId: string, opportunity: ExtractedOpportunity) {
  const db = crawlerDatabase();
  const { data, error } = await db.rpc("ingest_funding_opportunity_server_v2", { source: sourceId, payload: opportunity });
  if (error) throw error;
  return data as { id: string; outcome: PersistenceOutcome };
}

export async function markSourceSnapshot(sourceId: string, identifiers: string[]) {
  const db = crawlerDatabase();
  const { error } = await db.rpc("mark_funding_source_snapshot_server", { source: sourceId, seen_identifiers: identifiers });
  if (error) throw error;
}

export async function beginCrawlRun(trigger: "cron" | "manual", leaseSeconds = 120) {
  const db = crawlerDatabase();
  const { data, error } = await db.rpc("begin_funding_crawl_run_server", { run_trigger: trigger, lease_seconds: leaseSeconds });
  if (error) throw error;
  return data as { acquired: boolean; run_id: string };
}

export async function finishCrawlRun(runId: string, status: "success" | "partial" | "failed", metrics: Record<string, number>, errorDetails?: string) {
  const db = crawlerDatabase();
  const { error } = await db.rpc("finish_funding_crawl_run_server", { run_id: runId, final_status: status, metrics, sanitized_error: errorDetails ?? null });
  if (error) throw error;
}

export async function recordSourceCheck(sourceId: string, status: "success" | "failed" | "blocked", reason?: string) {
  const db = crawlerDatabase();
  const { error } = await db.rpc("record_funding_source_check_server", { source: sourceId, check_status: status, check_error: reason ?? null });
  if (error) throw error;
}
