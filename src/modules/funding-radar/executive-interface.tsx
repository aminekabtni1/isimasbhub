import { ArrowLeft, ArrowUpRight, ChevronLeft, ChevronRight, Search } from "lucide-react";
import Link from "next/link";

import { DataTable, Table, TableCell, TableHead } from "@/components/ui/data-table";
import { GlassCard } from "@/components/ui/glass-card";
import { cn } from "@/lib/utils";

import {
  RADAR_PAGE_SIZE,
  type RadarOpportunity,
  type RadarSort,
  type RadarSource,
  type RadarStatusFilter,
  type RadarUnitFilter,
} from "./executive-data";

const units: Array<{ value: RadarUnitFilter; label: string }> = [
  { value: "ALL", label: "All" },
  { value: "SB", label: "SB" },
  { value: "CS", label: "CS" },
  { value: "CIS", label: "CIS" },
  { value: "RAS", label: "RAS" },
  { value: "WIE", label: "WIE" },
  { value: "COLLABORATION", label: "Potential collaborations" },
];

function dateLabel(value: string | null, withTime = false) {
  if (!value) return "Not published";
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    ...(withTime ? { timeStyle: "short" } : {}),
    timeZone: "Europe/Paris",
  }).format(new Date(value));
}

function amountLabel(amount: number | null, currency: string | null) {
  if (amount === null || !currency) return "Not published";
  return new Intl.NumberFormat("en", { style: "currency", currency, maximumFractionDigits: 2 }).format(amount);
}

function statusOf(item: RadarOpportunity) {
  if (item.stale_since) return { label: "Stale", className: "text-zinc-300 border-white/15 bg-white/[0.06]" };
  if (item.requires_manual_verification || (item.is_recurring_program && item.status === "unverified")) {
    return { label: "Requires verification", className: "text-zinc-300 border-white/10 bg-white/[0.04]" };
  }
  if (item.status === "open") return { label: "Open", className: "text-white border-white/20 bg-white/[0.09]" };
  if (item.status === "upcoming") return { label: "Upcoming", className: "text-zinc-200 border-white/15 bg-white/[0.06]" };
  if (item.status === "closed" || item.status === "archived") return { label: "Closed", className: "text-zinc-500 border-white/[0.07] bg-black/10" };
  return { label: "Requires verification", className: "text-zinc-300 border-white/10 bg-white/[0.04]" };
}

function StatusPill({ item }: { item: RadarOpportunity }) {
  const status = statusOf(item);
  return <span className={cn("inline-flex rounded-full border px-2 py-1 text-[11px] font-medium", status.className)}>{status.label}</span>;
}

function queryString(base: Record<string, string>, updates: Record<string, string | number | undefined>) {
  const params = new URLSearchParams(base);
  Object.entries(updates).forEach(([key, value]) => {
    if (value === undefined || value === "") params.delete(key);
    else params.set(key, String(value));
  });
  return params.toString();
}

function ExternalLink({ href, children }: { href: string; children: React.ReactNode }) {
  return <a className="inline-flex items-center gap-1 text-sm font-medium text-zinc-200 underline decoration-white/20 underline-offset-4 hover:decoration-white/60" href={href} target="_blank" rel="noreferrer noopener">{children}<ArrowUpRight className="size-3.5" aria-hidden="true" /></a>;
}

export function FundingRadarInterface({
  workspaceId,
  directory,
  opportunity,
  overview,
  filters,
}: {
  workspaceId: string;
  directory: { rows: RadarOpportunity[]; total: number };
  opportunity: RadarOpportunity | null;
  overview: {
    open: number;
    upcoming: number;
    verification: number;
    lastRun: { completed_at: string; sources_checked: number; sources_succeeded: number; sources_failed: number } | null;
    sources: RadarSource[];
    automaticSources: number;
    manualSources: number;
  };
  filters: { query: string; unit: RadarUnitFilter; status: RadarStatusFilter; sort: RadarSort; page: number };
}) {
  const root = `/workspace/${workspaceId}/funding-radar`;
  const base = {
    ...(filters.query ? { q: filters.query } : {}),
    ...(filters.unit !== "ALL" ? { unit: filters.unit } : {}),
    ...(filters.status !== "current" ? { status: filters.status } : {}),
    ...(filters.sort !== "discovered" ? { sort: filters.sort } : {}),
  };
  const pages = Math.max(1, Math.ceil(directory.total / RADAR_PAGE_SIZE));

  return <div className="mx-auto max-w-[90rem] px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
    <div className="flex items-center justify-between gap-4">
      <div><h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">Funding Radar</h1></div>
      <Link href={`/workspace/${workspaceId}`} className="inline-flex items-center gap-1.5 text-sm text-zinc-500 transition hover:text-zinc-200"><ArrowLeft className="size-4" />Executive</Link>
    </div>

    <section className="mt-5 grid grid-cols-2 gap-2 lg:grid-cols-4">
      {[
        ["Open", overview.open],
        ["Upcoming", overview.upcoming],
        ["Verification", overview.verification],
        ["Last successful run", overview.lastRun ? dateLabel(overview.lastRun.completed_at, true) : "Not available"],
      ].map(([label, value]) => <div key={label} className="rounded-xl border border-white/[0.08] bg-white/[0.025] px-4 py-3"><p className="text-xs text-zinc-500">{label}</p><p className="mt-1 text-base font-medium text-zinc-100">{value}</p></div>)}
    </section>

    <nav aria-label="Opportunity unit filters" className="mt-5 flex flex-wrap gap-1.5">
      {units.map((unit) => <Link key={unit.value} href={`${root}?${queryString(base, { unit: unit.value === "ALL" ? undefined : unit.value, page: undefined, opportunity: undefined })}`} className={cn("rounded-lg border px-3 py-2 text-sm transition", filters.unit === unit.value ? "border-white/15 bg-white/[0.08] text-white" : "border-white/[0.06] text-zinc-500 hover:border-white/10 hover:text-zinc-200")}>{unit.label}</Link>)}
    </nav>

    <form action={root} className="mt-3 grid gap-2 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3 md:grid-cols-[minmax(12rem,1fr)_12rem_11rem_auto]">
      {filters.unit !== "ALL" ? <input type="hidden" name="unit" value={filters.unit} /> : null}
      <label className="relative"><span className="sr-only">Search opportunities</span><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-600" /><input name="q" defaultValue={filters.query} placeholder="Search programs or organizations" className="h-10 w-full rounded-lg border border-white/10 bg-black/20 pl-9 pr-3 text-sm text-white outline-none placeholder:text-zinc-600 focus:border-white/20" /></label>
      <label><span className="sr-only">Status</span><select name="status" defaultValue={filters.status} className="h-10 w-full rounded-lg border border-white/10 bg-[#101010] px-3 text-sm text-zinc-300 outline-none focus:border-white/20"><option value="current">Current</option><option value="open">Open</option><option value="upcoming">Upcoming</option><option value="verification">Requires verification</option><option value="stale">Stale</option><option value="closed">Closed</option><option value="archived">Archived duplicates</option><option value="history">All history</option></select></label>
      <label><span className="sr-only">Sort</span><select name="sort" defaultValue={filters.sort} className="h-10 w-full rounded-lg border border-white/10 bg-[#101010] px-3 text-sm text-zinc-300 outline-none focus:border-white/20"><option value="discovered">Recently discovered</option><option value="deadline">Deadline</option><option value="amount">Funding amount</option></select></label>
      <button className="h-10 rounded-lg border border-white/10 bg-white/[0.07] px-4 text-sm font-medium text-white transition hover:bg-white/[0.11]" type="submit">Apply</button>
    </form>

    <div className={cn("mt-5 grid gap-5", opportunity && "xl:grid-cols-[minmax(0,1.4fr)_minmax(22rem,0.6fr)]")}>
      <section>
        <div className="hidden overflow-x-auto rounded-2xl border border-white/[0.08] lg:block">
          <Table className="min-w-[58rem]">
            <thead><tr><TableHead>Program</TableHead><TableHead>Units</TableHead><TableHead>Amount</TableHead><TableHead>Deadline</TableHead><TableHead>Status</TableHead><TableHead>Source</TableHead></tr></thead>
            <tbody>{directory.rows.map((item) => <tr key={item.id} className="last:[&_td]:border-b-0">
              <TableCell><Link href={`${root}?${queryString(base, { page: filters.page > 1 ? filters.page : undefined, opportunity: item.id })}`} className="font-medium text-white hover:underline">{item.title}</Link><p className="mt-1 max-w-72 truncate text-xs text-zinc-600">{item.funding_organization}</p></TableCell>
              <TableCell>{item.eligible_units.join(", ")}</TableCell><TableCell>{amountLabel(item.funding_amount, item.currency)}</TableCell><TableCell>{dateLabel(item.application_deadline)}</TableCell><TableCell><StatusPill item={item} /></TableCell><TableCell><ExternalLink href={item.official_announcement_url}>Official</ExternalLink></TableCell>
            </tr>)}</tbody>
          </Table>
        </div>
        <div className="space-y-2 lg:hidden">{directory.rows.map((item) => <Link key={item.id} href={`${root}?${queryString(base, { page: filters.page > 1 ? filters.page : undefined, opportunity: item.id })}`} className="block rounded-xl border border-white/[0.08] bg-white/[0.025] p-4"><div className="flex items-start justify-between gap-3"><h2 className="font-medium text-white">{item.title}</h2><StatusPill item={item} /></div><p className="mt-1 text-xs text-zinc-500">{item.funding_organization}</p><div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-400"><span>{item.eligible_units.join(", ")}</span><span>{amountLabel(item.funding_amount, item.currency)}</span><span>{dateLabel(item.application_deadline)}</span></div></Link>)}</div>
        {directory.rows.length === 0 ? <div className="rounded-2xl border border-white/[0.08] py-12 text-center text-sm text-zinc-500">No opportunities match these filters.</div> : null}
        <div className="mt-4 flex items-center justify-between text-sm text-zinc-500"><span>{directory.total} {directory.total === 1 ? "opportunity" : "opportunities"}</span><div className="flex items-center gap-2"><Link aria-disabled={filters.page <= 1} className={cn("rounded-lg border border-white/[0.08] p-2", filters.page <= 1 && "pointer-events-none opacity-30")} href={`${root}?${queryString(base, { page: filters.page - 1 > 1 ? filters.page - 1 : undefined })}`}><ChevronLeft className="size-4" /><span className="sr-only">Previous page</span></Link><span>{filters.page} / {pages}</span><Link aria-disabled={filters.page >= pages} className={cn("rounded-lg border border-white/[0.08] p-2", filters.page >= pages && "pointer-events-none opacity-30")} href={`${root}?${queryString(base, { page: filters.page + 1 })}`}><ChevronRight className="size-4" /><span className="sr-only">Next page</span></Link></div></div>
      </section>

      {opportunity ? <OpportunityDetails item={opportunity} closeHref={`${root}?${queryString(base, { page: filters.page > 1 ? filters.page : undefined })}`} /> : null}
    </div>

    <MonitoringSection overview={overview} />
  </div>;
}

function OpportunityDetails({ item, closeHref }: { item: RadarOpportunity; closeHref: string }) {
  const conditions = typeof item.raw_metadata.conditions === "string" ? item.raw_metadata.conditions : null;
  return <GlassCard className="h-fit p-5 sm:p-6 xl:sticky xl:top-4">
    <div className="flex items-start justify-between gap-3"><div><StatusPill item={item} /><p className="mt-3 text-xs uppercase tracking-[0.16em] text-zinc-600">{item.is_recurring_program ? "Recurring program" : "Application cycle"}</p><h2 className="mt-2 text-xl font-semibold text-white">{item.title}</h2><p className="mt-1 text-sm text-zinc-500">{item.funding_organization}</p></div><Link href={closeHref} className="text-sm text-zinc-500 hover:text-white">Close</Link></div>
    <div className="mt-5 space-y-5 text-sm">
      <Detail label="Description">{item.description}</Detail>
      <Detail label="Funding conditions">{conditions ?? "Not published"}</Detail>
      <Detail label="Eligibility requirements">{item.eligibility_requirements ?? "Not published"}</Detail>
      <div className="grid grid-cols-2 gap-4"><Detail label="Verified eligible units">{item.eligible_units.join(", ")}</Detail><Detail label="Potential collaboration units">{item.collaboration_units.length ? item.collaboration_units.join(", ") : "None identified"}</Detail><Detail label="Funding amount">{amountLabel(item.funding_amount, item.currency)}</Detail><Detail label="Application opens">{dateLabel(item.application_opens_on)}</Detail><Detail label="Deadline">{dateLabel(item.application_deadline)}</Detail><Detail label="Last verified">{dateLabel(item.last_verified_at, true)}</Detail></div>
      <Detail label="Official links"><span className="flex flex-wrap gap-4"><ExternalLink href={item.official_announcement_url}>Announcement</ExternalLink>{item.official_application_url ? <ExternalLink href={item.official_application_url}>Application</ExternalLink> : null}</span></Detail>
      <Detail label="Source evidence">{item.source_evidence.length ? <ul className="space-y-3">{item.source_evidence.map((evidence, index) => <li key={`${evidence.url}-${index}`} className="rounded-lg border border-white/[0.07] p-3"><p className="text-zinc-300">{evidence.excerpt}</p><a className="mt-2 inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-white" href={evidence.url} target="_blank" rel="noreferrer noopener">View evidence <ArrowUpRight className="size-3" /></a></li>)}</ul> : "Not published"}</Detail>
    </div>
  </GlassCard>;
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) { return <div><h3 className="mb-1 text-xs font-medium uppercase tracking-[0.12em] text-zinc-600">{label}</h3><div className="leading-6 text-zinc-300">{children}</div></div>; }

function MonitoringSection({ overview }: { overview: Parameters<typeof FundingRadarInterface>[0]["overview"] }) {
  return <section className="mt-8 border-t border-white/[0.08] pt-6"><div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><h2 className="text-lg font-semibold text-white">Monitoring</h2><p className="mt-1 text-sm text-zinc-500">{overview.lastRun ? `${overview.lastRun.sources_succeeded} of ${overview.lastRun.sources_checked} sources checked successfully` : "No completed execution"}</p></div><div className="flex gap-5 text-sm"><span><strong className="font-medium text-zinc-100">{overview.automaticSources}</strong> <span className="text-zinc-500">automatic</span></span><span><strong className="font-medium text-zinc-100">{overview.manualSources}</strong> <span className="text-zinc-500">manual</span></span></div></div>
    <DataTable className="mt-4 overflow-x-auto"><Table className="min-w-[42rem]"><thead><tr><TableHead>Official source</TableHead><TableHead>Organization</TableHead><TableHead>Monitoring</TableHead><TableHead>Accessibility</TableHead></tr></thead><tbody>{overview.sources.map((source) => <tr key={source.id} className="last:[&_td]:border-b-0"><TableCell><ExternalLink href={source.official_url}>{source.name}</ExternalLink></TableCell><TableCell>{source.funding_organization}</TableCell><TableCell className="capitalize">{source.monitoring_mode}</TableCell><TableCell className="capitalize">{source.last_check_status.replaceAll("_", " ")}</TableCell></tr>)}</tbody></Table></DataTable>
  </section>;
}
