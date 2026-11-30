import { CalendarDays, ChevronRight, CircleDot } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { GlassCard } from "@/components/ui/glass-card";
import { AccessIndicator } from "@/components/workspace/access-indicator";
import { EmptyState } from "@/components/workspace/empty-state";
import { WorkspaceShell } from "@/components/workspace/workspace-shell";
import {
  getAccessibleWorkspaces,
  getAuthorizedWorkspace,
  getMandates,
  requireAuthorizedOfficer,
} from "@/lib/auth/authorization";
import { CreateEventDialog, DeletedEventsDialog } from "@/modules/hr/attendance-controls";
import {
  getAttendanceEvents,
  getDeletedAttendanceEvents,
  getOrganizationalUnits,
} from "@/modules/hr/attendance-data";
import { getScoringRules } from "@/modules/hr/scoring-data";

export const instant = false;

export default async function EventsPage({ params, searchParams }: {
  params: Promise<{ workspaceId: string }>;
  searchParams: Promise<{ mandate?: string | string[] }>;
}) {
  const officer = await requireAuthorizedOfficer();
  const { workspaceId } = await params;
  const workspace = await getAuthorizedWorkspace(workspaceId, officer);
  if (!workspace || workspace.type !== "HR" || !["HR", "EXECUTIVE"].includes(officer.role)) notFound();

  const query = await searchParams;
  const [workspaces, mandates, units] = await Promise.all([
    getAccessibleWorkspaces(officer), getMandates(), getOrganizationalUnits(),
  ]);
  const requested = typeof query.mandate === "string" ? query.mandate : undefined;
  const mandate = mandates.find((item) => item.id === requested) ?? mandates.find((item) => item.status === "active") ?? mandates[0];
  const [events, scoringRules] = mandate
    ? await Promise.all([getAttendanceEvents(mandate.id), getScoringRules(mandate.id)])
    : [[], []];
  const attendanceDefault = scoringRules.find((rule) => rule.name.toLocaleLowerCase() === "attendance")?.defaultPoints ?? 5;
  const canManage = officer.role === "HR" && mandate?.status === "active";
  const deletedEvents = canManage && mandate
    ? await getDeletedAttendanceEvents(mandate.id)
    : [];

  return (
    <WorkspaceShell currentWorkspaceId={workspace.id} mandates={mandates} officer={officer} selectedMandateId={mandate?.id} workspaces={workspaces}>
      <div className="mx-auto max-w-[90rem] px-4 py-8 sm:px-6 sm:py-10 lg:px-8 lg:py-12">
        <section className="rounded-3xl border border-white/[0.08] bg-gradient-to-br from-white/[0.055] via-white/[0.025] to-transparent p-6 shadow-2xl shadow-black/30 backdrop-blur-xl sm:p-8">
          <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-zinc-500">HR · Events · {mandate?.name ?? "No mandate"}</p>
              <h1 className="mt-4 text-3xl font-semibold tracking-[-0.035em] text-white sm:text-4xl">Event attendance</h1>
              <p className="mt-3 max-w-2xl text-base leading-7 text-zinc-400">Independent events, static QR attendance, and reviewed member matching.</p>
            </div>
            <div className="flex flex-wrap gap-3">
              {officer.role === "EXECUTIVE" ? <AccessIndicator kind="read-only" /> : null}
              {mandate?.status === "archived" ? <AccessIndicator kind="archived" /> : null}
              <Link href={`/workspace/${workspace.id}?mandate=${mandate?.id ?? ""}`} className="inline-flex h-10 items-center rounded-xl border border-white/10 bg-white/[0.03] px-4 text-sm font-medium text-zinc-300 transition hover:bg-white/[0.06]">Member directory</Link>
              <Link href={`/workspace/${workspace.id}/scores?mandate=${mandate?.id ?? ""}`} className="inline-flex h-10 items-center rounded-xl border border-white/10 bg-white/[0.03] px-4 text-sm font-medium text-zinc-300 transition hover:bg-white/[0.06]">Scores</Link>
              {canManage ? <DeletedEventsDialog events={deletedEvents} workspaceId={workspace.id} /> : null}
              {canManage && mandate ? <CreateEventDialog attendanceDefault={attendanceDefault} mandateId={mandate.id} units={units} workspaceId={workspace.id} /> : null}
            </div>
          </div>
        </section>

        {events.length ? (
          <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {events.map((event) => (
              <Link key={event.id} href={`/workspace/${workspace.id}/events/${event.id}`} className="group">
                <GlassCard className="h-full p-5 transition duration-200 group-hover:border-white/15 group-hover:bg-white/[0.045] sm:p-6">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex size-11 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04]"><CalendarDays className="size-4 text-zinc-400" aria-hidden="true" /></div>
                    <span className="inline-flex items-center gap-2 text-xs text-zinc-500"><CircleDot className={`size-3 ${event.attendanceOpen ? "text-emerald-300" : "text-zinc-700"}`} aria-hidden="true" />{event.attendanceOpen ? "Open" : "Closed"}</span>
                  </div>
                  <h2 className="mt-6 text-lg font-semibold text-zinc-100">{event.name}</h2>
                  <p className="mt-2 text-sm text-zinc-500">{new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" }).format(new Date(`${event.eventDate}T00:00:00`))} · {event.unitCode} · {event.attendancePoints} points</p>
                  <span className="mt-6 inline-flex items-center gap-2 text-sm text-zinc-400">Review attendance <ChevronRight className="size-4 transition group-hover:translate-x-0.5" aria-hidden="true" /></span>
                </GlassCard>
              </Link>
            ))}
          </div>
        ) : (
          <div className="mt-6"><GlassCard className="p-6"><EmptyState title="No events in this mandate" description={canManage ? "Create the first event when its details are confirmed." : "No attendance events are available to consult."} /></GlassCard></div>
        )}
      </div>
    </WorkspaceShell>
  );
}
