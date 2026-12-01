import { connection } from "next/server";
import { notFound } from "next/navigation";
import { ArrowLeft, Eye, FileCheck2, Save } from "lucide-react";

import { AccessIndicator } from "@/components/workspace/access-indicator";
import { WorkspaceShell } from "@/components/workspace/workspace-shell";
import { getAccessibleWorkspaces, getAuthorizedWorkspace, getMandates, requireAuthorizedOfficer } from "@/lib/auth/authorization";
import { finalizeMeetingPvAction, saveMeetingPvAction } from "@/modules/secretary/actions";
import { getMeetingMinute } from "@/modules/secretary/data";

export const instant = false;
const input = "h-11 w-full rounded-xl border border-white/10 bg-black/20 px-3.5 text-sm text-white outline-none focus:border-white/25";
const area = `${input} min-h-28 resize-y py-3`;

export default async function MeetingPvPage({ params, searchParams }: { params: Promise<{ workspaceId: string; minuteId: string }>; searchParams: Promise<{ mandate?: string; saved?: string }> }) {
  await connection();
  const officer = await requireAuthorizedOfficer();
  const { workspaceId, minuteId } = await params;
  const workspace = await getAuthorizedWorkspace(workspaceId, officer);
  if (!workspace || workspace.type !== "SECRETARY") notFound();
  const [workspaces, mandates] = await Promise.all([getAccessibleWorkspaces(officer), getMandates()]);
  const query = await searchParams;
  const mandate = mandates.find((item) => item.id === query.mandate) ?? mandates.find((item) => item.status === "active") ?? mandates[0];
  if (!mandate) notFound();
  const minute = await getMeetingMinute(minuteId, workspace.id, mandate.id);
  if (!minute) notFound();
  const writable = officer.role === "SECRETARY" && officer.unitId === workspace.unitId && mandate.status === "active" && minute.status === "draft";
  const previewSections = [["Participants", minute.participants], ["Agenda", minute.agenda], ["Discussion", minute.discussion], ["Decisions", minute.decisions], ["Action items", minute.actionItems]];
  return <WorkspaceShell currentWorkspaceId={workspace.id} mandates={mandates} officer={officer} selectedMandateId={mandate.id} workspaces={workspaces}>
    <div className="mx-auto max-w-[90rem] px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><a href={`/workspace/${workspace.id}/secretary?mandate=${mandate.id}`} className="inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-white"><ArrowLeft className="size-4" />Secretary archive</a><div className="flex gap-2">{officer.role === "EXECUTIVE" ? <AccessIndicator kind="read-only" /> : null}{mandate.status === "archived" ? <AccessIndicator kind="archived" /> : null}</div></div>
      {query.saved === "1" ? <p className="mb-5 rounded-xl border border-emerald-300/15 bg-emerald-300/[0.06] px-4 py-3 text-sm text-emerald-200">Draft saved.</p> : null}
      <div className="grid gap-6 xl:grid-cols-[1.05fr_.95fr]">
        <section className="rounded-3xl border border-white/[0.09] bg-white/[0.035] p-5 sm:p-7"><p className="text-xs uppercase tracking-[0.2em] text-zinc-500">Meeting PV · {minute.status}</p><h1 className="mt-3 text-2xl font-semibold text-white">{writable ? "Edit draft" : "Meeting PV details"}</h1><form className="mt-7 space-y-5"><input type="hidden" name="workspaceId" value={workspace.id} /><input type="hidden" name="mandateId" value={mandate.id} /><input type="hidden" name="minuteId" value={minute.id} /><label className="block space-y-2"><span className="text-sm text-zinc-300">Meeting title</span><input className={input} name="title" defaultValue={minute.title} disabled={!writable} maxLength={200} required /></label><div className="grid gap-4 sm:grid-cols-2"><label className="block space-y-2"><span className="text-sm text-zinc-300">Date</span><input className={input} type="date" name="meetingDate" defaultValue={minute.meetingDate ?? ""} disabled={!writable} required /></label><label className="block space-y-2"><span className="text-sm text-zinc-300">Location</span><input className={input} name="location" defaultValue={minute.location} disabled={!writable} required /></label></div>{[["participants", "Participants", minute.participants], ["agenda", "Agenda", minute.agenda], ["discussion", "Discussion", minute.discussion], ["decisions", "Decisions", minute.decisions], ["actionItems", "Action items", minute.actionItems]].map(([name, label, value]) => <label key={name} className="block space-y-2"><span className="text-sm text-zinc-300">{label}</span><textarea className={area} name={name} defaultValue={value} disabled={!writable} /></label>)}{writable ? <div className="flex flex-wrap gap-3 border-t border-white/[0.07] pt-5"><button formAction={saveMeetingPvAction} className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/10 px-4 text-sm text-zinc-200"><Save className="size-4" />Save draft</button><button formAction={finalizeMeetingPvAction} className="inline-flex h-10 items-center gap-2 rounded-xl bg-white px-4 text-sm font-medium text-black"><FileCheck2 className="size-4" />Generate PDF and finalize</button></div> : null}</form></section>
        <section className="self-start rounded-3xl border border-white/[0.09] bg-zinc-100 p-6 text-zinc-900 shadow-2xl sm:p-9 xl:sticky xl:top-6"><div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-zinc-500"><Eye className="size-4" />Preview</div><p className="mt-7 text-xs font-semibold uppercase tracking-[0.16em]">ISIMA IEEE Student Branch</p><h2 className="mt-3 text-2xl font-bold">{minute.title || "Untitled meeting PV"}</h2><p className="mt-2 text-sm text-zinc-500">{workspace.name} · {minute.meetingDate ?? "Date not set"} · {minute.location || "Location not set"}</p><div className="mt-6 border-t border-zinc-300 pt-2">{previewSections.map(([label, value]) => <div key={label} className="mt-5"><h3 className="text-xs font-bold uppercase tracking-[0.14em] text-zinc-500">{label}</h3><p className="mt-2 whitespace-pre-wrap text-sm leading-6">{value || "-"}</p></div>)}</div></section>
      </div>
    </div>
  </WorkspaceShell>;
}
