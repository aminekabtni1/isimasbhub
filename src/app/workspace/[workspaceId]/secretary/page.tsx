import { connection } from "next/server";
import { notFound } from "next/navigation";
import { FilePlus2, FileText, FolderArchive } from "lucide-react";

import { AccessIndicator } from "@/components/workspace/access-indicator";
import { WorkspaceShell } from "@/components/workspace/workspace-shell";
import { GlassCard } from "@/components/ui/glass-card";
import { getAccessibleWorkspaces, getAuthorizedWorkspace, getMandates, requireAuthorizedOfficer } from "@/lib/auth/authorization";
import { createMeetingPvAction } from "@/modules/secretary/actions";
import { getMeetingMinutes, getMeetingPvCategoryId } from "@/modules/secretary/data";

export const instant = false;

export default async function SecretaryPage({ params, searchParams }: { params: Promise<{ workspaceId: string }>; searchParams: Promise<{ mandate?: string; finalized?: string }> }) {
  await connection();
  const officer = await requireAuthorizedOfficer();
  const { workspaceId } = await params;
  const workspace = await getAuthorizedWorkspace(workspaceId, officer);
  if (!workspace || workspace.type !== "SECRETARY") notFound();
  const [workspaces, mandates] = await Promise.all([getAccessibleWorkspaces(officer), getMandates()]);
  const funding = workspaces.find((item) => item.type === "FUNDING" && item.unitId === workspace.unitId);
  const query = await searchParams;
  const mandate = mandates.find((item) => item.id === query.mandate) ?? mandates.find((item) => item.status === "active") ?? mandates[0];
  if (!mandate) notFound();
  const [minutes, meetingPvCategoryId] = await Promise.all([getMeetingMinutes(workspace.id, mandate.id), getMeetingPvCategoryId(workspace.id, mandate.id)]);
  const writable = officer.role === "SECRETARY" && officer.unitId === workspace.unitId && mandate.status === "active";
  return <WorkspaceShell currentWorkspaceId={workspace.id} mandates={mandates} officer={officer} selectedMandateId={mandate.id} workspaces={workspaces}>
    <div className="mx-auto max-w-[90rem] px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
      <section className="rounded-3xl border border-white/[0.08] bg-gradient-to-br from-white/[0.055] via-white/[0.025] to-transparent p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div><div className="mb-5 flex size-12 items-center justify-center rounded-2xl border border-white/10"><FileText className="size-5 text-zinc-300" /></div><p className="text-xs uppercase tracking-[0.2em] text-zinc-500">{workspace.name} · {mandate.name}</p><h1 className="mt-4 text-3xl font-semibold text-white sm:text-4xl">Secretary archive</h1><p className="mt-3 text-zinc-400">Create meeting PVs or archive existing Secretary documents.</p></div>
          <div className="flex flex-wrap gap-3">{officer.role === "EXECUTIVE" ? <AccessIndicator kind="read-only" /> : null}{mandate.status === "archived" ? <AccessIndicator kind="archived" /> : null}<a className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-4 text-sm text-zinc-200" href={`/workspace/${workspace.id}/documents?mandate=${mandate.id}`}><FolderArchive className="size-4" />Document archive</a>{funding ? <a className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-4 text-sm text-zinc-200" href={`/workspace/${funding.id}/documents?mandate=${mandate.id}`}>Event Funding</a> : null}{meetingPvCategoryId ? <a className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-4 text-sm text-zinc-200" href={`/workspace/${workspace.id}/documents?mandate=${mandate.id}&category=${meetingPvCategoryId}`}>Upload existing PV</a> : null}{writable ? <form action={createMeetingPvAction}><input type="hidden" name="workspaceId" value={workspace.id} /><input type="hidden" name="mandateId" value={mandate.id} /><button className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/15 bg-white px-4 text-sm font-medium text-black"><FilePlus2 className="size-4" />Create PV</button></form> : null}</div>
        </div>
      </section>
      {query.finalized === "1" ? <p className="mt-5 rounded-xl border border-emerald-300/15 bg-emerald-300/[0.06] px-4 py-3 text-sm text-emerald-200">The meeting PV was finalized and archived as a PDF.</p> : null}
      <div className="mt-7 grid gap-4 md:grid-cols-2 xl:grid-cols-3">{minutes.length ? minutes.map((minute) => <GlassCard key={minute.id} className="p-5"><div className="flex items-start justify-between gap-4"><div className="flex size-10 items-center justify-center rounded-xl border border-white/10"><FileText className="size-4 text-zinc-400" /></div><span className={`rounded-full border px-2.5 py-1 text-xs ${minute.status === "finalized" ? "border-emerald-300/15 text-emerald-200" : "border-amber-200/15 text-amber-100"}`}>{minute.status === "finalized" ? "Archived" : "Draft"}</span></div><h2 className="mt-5 font-semibold text-white">{minute.title || "Untitled meeting PV"}</h2><p className="mt-2 text-sm text-zinc-500">{minute.meetingDate ?? "Date not set"} · {minute.location || "Location not set"}</p><div className="mt-5 flex gap-2"><a className="inline-flex h-9 items-center rounded-xl border border-white/10 px-3 text-sm text-zinc-300" href={`/workspace/${workspace.id}/secretary/${minute.id}?mandate=${mandate.id}`}>{minute.status === "draft" && writable ? "Continue draft" : "View PV"}</a>{minute.documentId ? <a className="inline-flex h-9 items-center rounded-xl border border-white/10 px-3 text-sm text-zinc-300" href={`/workspace/${workspace.id}/documents/${minute.documentId}/file`} target="_blank">PDF</a> : null}</div></GlassCard>) : <GlassCard className="p-10 text-center text-zinc-500 md:col-span-2 xl:col-span-3">No meeting PVs have been created for this mandate.</GlassCard>}</div>
    </div>
  </WorkspaceShell>;
}
