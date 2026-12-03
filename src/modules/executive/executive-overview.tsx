import { AccessIndicator } from "@/components/workspace/access-indicator";
import type { AuthorizedWorkspace, MandateSummary } from "@/lib/auth/authorization";
import { workspaceLabel } from "@/lib/workspace-label";

const unitOrder = ["SB", "CS", "CIS", "RAS", "WIE"];
const linkClass = "rounded-xl border border-white/[0.08] bg-white/[0.025] px-4 py-3 text-sm font-medium text-zinc-200 transition hover:border-white/15 hover:bg-white/[0.05]";
function unitOf(workspace: AuthorizedWorkspace) { return workspace.name.split(" ")[0] ?? ""; }
function ordered(workspaces: AuthorizedWorkspace[], type: AuthorizedWorkspace["type"]) {
  return workspaces.filter((item) => item.type === type).sort((a, b) => unitOrder.indexOf(unitOf(a)) - unitOrder.indexOf(unitOf(b)));
}
function AreaLink({ href, children }: { href: string; children: React.ReactNode }) { return <a className={linkClass} href={href}>{children}</a>; }

export function ExecutiveOverview({ workspace, workspaces, mandate, handoverCategoryId }: { workspace: AuthorizedWorkspace; workspaces: AuthorizedWorkspace[]; mandate: MandateSummary; handoverCategoryId: string | null }) {
  const hr = workspaces.find((item) => item.type === "HR");
  const secretaries = ordered(workspaces, "SECRETARY");
  const treasurers = ordered(workspaces, "TREASURER");
  const funding = ordered(workspaces, "FUNDING");
  const mandateQuery = `mandate=${mandate.id}`;
  return <div className="mx-auto max-w-[90rem] px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
    <section className="flex flex-col justify-between gap-4 rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5 sm:flex-row sm:items-end sm:p-6">
      <div><p className="text-xs uppercase tracking-[0.2em] text-zinc-500">{mandate.name}</p><h1 className="mt-2 text-2xl font-semibold text-white sm:text-3xl">Executive</h1></div>
      {mandate.status === "archived" ? <AccessIndicator kind="archived" /> : null}
    </section>

    {hr ? <section className="mt-6"><h2 className="mb-3 text-sm font-medium text-zinc-400">HR</h2><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4"><AreaLink href={`/workspace/${hr.id}?${mandateQuery}`}>Members</AreaLink><AreaLink href={`/workspace/${hr.id}/events?${mandateQuery}`}>Events &amp; Attendance</AreaLink><AreaLink href={`/workspace/${hr.id}/scores?${mandateQuery}&period=month-${new Date().getUTCMonth() + 1}`}>Monthly Rankings</AreaLink><AreaLink href={`/workspace/${hr.id}/scores?${mandateQuery}&period=annual`}>All Rankings</AreaLink></div></section> : null}

    <div className="mt-6 grid gap-6 xl:grid-cols-2"><section><h2 className="mb-3 text-sm font-medium text-zinc-400">Secretary</h2><div className="grid gap-2 sm:grid-cols-2">{secretaries.map((item) => <AreaLink key={item.id} href={`/workspace/${item.id}/secretary?${mandateQuery}`}>{workspaceLabel(item)}</AreaLink>)}</div></section><section><h2 className="mb-3 text-sm font-medium text-zinc-400">Treasurer</h2><div className="grid gap-2 sm:grid-cols-2">{treasurers.map((item) => <AreaLink key={item.id} href={`/workspace/${item.id}/treasurer?${mandateQuery}`}>{workspaceLabel(item)}</AreaLink>)}</div></section></div>

    <section className="mt-6"><h2 className="mb-3 text-sm font-medium text-zinc-400">Funding</h2><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">{funding.map((item) => <AreaLink key={item.id} href={`/workspace/${item.id}/documents?${mandateQuery}`}>{workspaceLabel(item)}</AreaLink>)}</div></section>

    <section className="mt-6"><h2 className="mb-3 text-sm font-medium text-zinc-400">Executive</h2><div className="grid gap-2 sm:grid-cols-3"><AreaLink href={`/workspace/${workspace.id}/funding-radar`}>Funding Radar</AreaLink><AreaLink href={`/workspace/${workspace.id}/documents?${mandateQuery}`}>Documents</AreaLink><AreaLink href={`/workspace/${workspace.id}/documents?${mandateQuery}${handoverCategoryId ? `&category=${handoverCategoryId}` : ""}`}>Handover</AreaLink></div></section>
  </div>;
}
