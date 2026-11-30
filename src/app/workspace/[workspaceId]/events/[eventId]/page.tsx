import { Download, ExternalLink, QrCode } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Button } from "@/components/ui/button";
import { DataTable, Table, TableCell, TableHead } from "@/components/ui/data-table";
import { GlassCard } from "@/components/ui/glass-card";
import { AccessIndicator } from "@/components/workspace/access-indicator";
import { EmptyState } from "@/components/workspace/empty-state";
import { WorkspaceShell } from "@/components/workspace/workspace-shell";
import {
  getAccessibleWorkspaces, getAuthorizedWorkspace, getMandates, requireAuthorizedOfficer,
} from "@/lib/auth/authorization";
import { getConfiguredAttendanceBaseUrl } from "@/lib/attendance-url";
import { setAttendanceOpenAction } from "@/modules/hr/attendance-actions";
import {
  AttendanceAutoRefresh, CopyAttendanceLinkButton, DeleteEventDialog, FullscreenQrButton, ImportAttendanceDialog, ManualAttendanceDialog, ReviewAttendanceControls,
} from "@/modules/hr/attendance-controls";
import {
  getAttendanceEvent, getAttendanceSubmissions, getConfirmedAttendance,
} from "@/modules/hr/attendance-data";
import { getKnownMembers } from "@/modules/hr/data";

export const instant = false;

export default async function EventDetailPage({ params }: { params: Promise<{ eventId: string; workspaceId: string }> }) {
  const officer = await requireAuthorizedOfficer();
  const { eventId, workspaceId } = await params;
  const workspace = await getAuthorizedWorkspace(workspaceId, officer);
  if (!workspace || workspace.type !== "HR" || !["HR", "EXECUTIVE"].includes(officer.role)) notFound();

  const [event, workspaces, mandates, submissions, confirmed, members] = await Promise.all([
    getAttendanceEvent(eventId), getAccessibleWorkspaces(officer), getMandates(),
    getAttendanceSubmissions(eventId), getConfirmedAttendance(eventId), getKnownMembers(),
  ]);
  if (!event) notFound();
  const canManage = officer.role === "HR" && event.mandateStatus === "active";
  const attendancePath = `/attendance/${event.publicToken}`;
  const qrPath = `${attendancePath}/qr`;
  const attendanceBaseUrl = getConfiguredAttendanceBaseUrl();
  const eventsPath = `/workspace/${workspace.id}/events?mandate=${event.mandateId}`;

  return (
    <WorkspaceShell currentWorkspaceId={workspace.id} mandates={mandates} officer={officer} selectedMandateId={event.mandateId} workspaces={workspaces}>
      <AttendanceAutoRefresh />
      <div className="mx-auto max-w-[90rem] px-4 py-8 sm:px-6 sm:py-10 lg:px-8 lg:py-12">
        <div className="mb-5"><Link href={eventsPath} className="text-sm text-zinc-500 transition hover:text-zinc-200">Events / {event.name}</Link></div>
        <section className="rounded-3xl border border-white/[0.08] bg-gradient-to-br from-white/[0.055] via-white/[0.025] to-transparent p-6 shadow-2xl shadow-black/30 backdrop-blur-xl sm:p-8">
          <div className="flex flex-col justify-between gap-7 lg:flex-row lg:items-end">
            <div><p className="text-xs font-medium uppercase tracking-[0.2em] text-zinc-500">{event.unitCode} · {event.mandateName}</p><h1 className="mt-4 text-3xl font-semibold tracking-[-0.035em] text-white sm:text-4xl">{event.name}</h1><p className="mt-3 text-zinc-400">{new Intl.DateTimeFormat("en-GB", { dateStyle: "long" }).format(new Date(`${event.eventDate}T00:00:00`))} · {event.attendancePoints} attendance points</p></div>
            <div className="flex flex-wrap gap-3">
              {!canManage ? <AccessIndicator kind={event.mandateStatus === "archived" ? "archived" : "read-only"} /> : null}
              {canManage ? <><DeleteEventDialog eventId={event.id} eventsPath={eventsPath} workspaceId={workspace.id} /><ManualAttendanceDialog eventId={event.id} workspaceId={workspace.id} /><ImportAttendanceDialog eventId={event.id} workspaceId={workspace.id} /><form action={setAttendanceOpenAction}><input type="hidden" name="workspaceId" value={workspace.id} /><input type="hidden" name="eventId" value={event.id} /><input type="hidden" name="open" value={event.attendanceOpen ? "false" : "true"} /><Button type="submit" className={event.attendanceOpen ? "h-10 rounded-xl bg-zinc-800 text-white" : "h-10 rounded-xl bg-zinc-100 text-zinc-950 hover:bg-white"}>{event.attendanceOpen ? "Close attendance" : "Open attendance"}</Button></form></> : null}
            </div>
          </div>
        </section>

        <div className="mt-6 grid gap-6 xl:grid-cols-[22rem_minmax(0,1fr)]">
          <GlassCard className="p-5 sm:p-6">
            <div className="flex items-center gap-2"><QrCode className="size-4 text-zinc-500" aria-hidden="true" /><h2 className="font-semibold text-zinc-100">Static attendance QR</h2></div>
            <div className="mt-5 overflow-hidden rounded-2xl bg-white p-4"><Image src={qrPath} alt={`QR code for ${event.name}`} width={320} height={320} unoptimized className="h-auto w-full" /></div>
            <div className="mt-4 flex flex-wrap gap-2"><CopyAttendanceLinkButton attendancePath={attendancePath} baseUrl={attendanceBaseUrl} /><FullscreenQrButton eventName={event.name} qrPath={qrPath} /><a href={`${qrPath}?download=1`} className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-4 text-sm font-medium text-zinc-300 transition hover:bg-white/[0.06]"><Download className="size-4" aria-hidden="true" />Download</a><a href={attendancePath} target="_blank" rel="noreferrer" className="inline-flex size-10 items-center justify-center rounded-xl border border-white/10 text-zinc-400 transition hover:bg-white/[0.05]" aria-label="Open public attendance form"><ExternalLink className="size-4" /></a></div>
          </GlassCard>

          <GlassCard className="min-w-0 p-5 sm:p-6">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.07] pb-5"><div><p className="text-xs uppercase tracking-[0.16em] text-zinc-600">Confirmed attendance</p><h2 className="mt-2 text-xl font-semibold text-zinc-100">{confirmed.length} member{confirmed.length === 1 ? "" : "s"}</h2></div><a href={`/workspace/${workspace.id}/events/${event.id}/export`} className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/10 px-4 text-sm text-zinc-300"><Download className="size-4" />Export CSV</a></div>
            {confirmed.length ? <DataTable className="mt-4 overflow-x-auto"><Table className="min-w-[34rem]"><thead><tr><TableHead>Member</TableHead><TableHead>IEEE ID</TableHead><TableHead>Confirmed</TableHead></tr></thead><tbody>{confirmed.map((record) => <tr key={record.id}><TableCell className="font-medium text-zinc-200">{record.member.fullName}</TableCell><TableCell className="font-mono">{record.member.ieeeId}</TableCell><TableCell>{new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(record.confirmedAt))}</TableCell></tr>)}</tbody></Table></DataTable> : <div className="mt-4"><EmptyState title="No confirmed attendance" description="Open attendance, add a record manually, or import a CSV." /></div>}
          </GlassCard>
        </div>

        <GlassCard className="mt-6 min-w-0 p-5 sm:p-6">
          <div className="border-b border-white/[0.07] pb-5"><p className="text-xs uppercase tracking-[0.16em] text-zinc-600">Review queue</p><h2 className="mt-2 text-xl font-semibold text-zinc-100">Attendance submissions</h2></div>
          {submissions.length ? <div className="mt-4 space-y-3">{submissions.map((submission) => <div key={submission.id} className="rounded-2xl border border-white/[0.07] bg-black/20 p-4"><div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-center"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><p className="font-medium text-zinc-200">{submission.submittedFullName}</p><span className="rounded-full border border-white/[0.08] px-2 py-0.5 text-xs text-zinc-500">{submission.matchStatus.replace("_", " ")}</span><span className="text-xs uppercase text-zinc-700">{submission.source}</span></div><p className="mt-1 font-mono text-sm text-zinc-400">{submission.submittedIeeeId}</p><p className="mt-2 text-xs leading-5 text-zinc-600">{submission.matchReason}{submission.nameSimilarity !== null ? ` · name ${Math.round(submission.nameSimilarity * 100)}%` : ""}</p></div>{canManage ? <ReviewAttendanceControls eventId={event.id} members={members} submission={submission} workspaceId={workspace.id} /> : <AccessIndicator kind="read-only" />}</div></div>)}</div> : <div className="mt-4"><EmptyState title="No submissions" description="QR, manual, and CSV submissions will appear here without exposing member suggestions publicly." /></div>}
        </GlassCard>
      </div>
    </WorkspaceShell>
  );
}
