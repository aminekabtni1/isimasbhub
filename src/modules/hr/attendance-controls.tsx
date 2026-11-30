"use client";

import { ArchiveRestore, Clipboard, FileUp, Maximize2, Plus, Trash2, UserCheck, X } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { GlassDialog } from "@/components/ui/glass-dialog";
import {
  addManualAttendanceAction,
  createEventAction,
  deleteEventAction,
  importAttendanceAction,
  restoreEventAction,
  reviewAttendanceAction,
} from "@/modules/hr/attendance-actions";
import {
  initialAttendanceActionState,
  type AttendanceEvent,
  type AttendanceSubmission,
} from "@/modules/hr/attendance-types";
import { parseMemberCsv } from "@/modules/hr/csv";
import type { MemberIdentity } from "@/modules/hr/types";

const selectClass = "h-11 w-full rounded-xl border border-white/10 bg-black/20 px-3.5 text-sm text-white outline-none focus:border-white/25 focus:ring-2 focus:ring-white/[0.07]";

function ActionMessage({ state }: { state: typeof initialAttendanceActionState }) {
  if (state.status === "idle") return null;
  return (
    <p role="status" className={state.status === "success" ? "rounded-xl border border-emerald-300/15 bg-emerald-300/[0.06] px-4 py-3 text-sm text-emerald-100" : "rounded-xl border border-red-300/15 bg-red-300/[0.06] px-4 py-3 text-sm text-red-100"}>
      {state.message}
    </p>
  );
}

export function DeleteEventDialog({
  eventId,
  eventsPath,
  workspaceId,
}: {
  eventId: string;
  eventsPath: string;
  workspaceId: string;
}) {
  const router = useRouter();
  const [state, action, pending] = useActionState(
    deleteEventAction,
    initialAttendanceActionState,
  );

  useEffect(() => {
    if (state.status === "success") {
      router.replace(eventsPath);
      router.refresh();
    }
  }, [eventsPath, router, state.status]);

  return (
    <GlassDialog
      title="Delete event"
      description="Events without submissions or attendance are permanently deleted. Events with attendance history are hidden and can be restored."
      trigger={<><Trash2 aria-hidden="true" />Delete event</>}
      triggerClassName="border-red-300/15 bg-red-300/[0.045] text-red-200 hover:bg-red-300/[0.09] hover:text-red-100"
    >
      <form action={action} className="space-y-5">
        <input type="hidden" name="workspaceId" value={workspaceId} />
        <input type="hidden" name="eventId" value={eventId} />
        <div className="rounded-2xl border border-red-300/10 bg-red-300/[0.035] p-4 text-sm leading-6 text-zinc-300">
          This action immediately disables the public attendance link. Historical attendance is never removed.
        </div>
        <ActionMessage state={state} />
        <Button
          type="submit"
          disabled={pending}
          className="h-11 w-full bg-red-200 text-red-950 hover:bg-red-100"
        >
          {pending ? "Deleting…" : "Confirm delete event"}
        </Button>
      </form>
    </GlassDialog>
  );
}

export function DeletedEventsDialog({
  events,
  workspaceId,
}: {
  events: AttendanceEvent[];
  workspaceId: string;
}) {
  return (
    <GlassDialog
      title="Deleted events"
      description="Restore a deleted active-mandate event. Restored attendance remains closed until HR opens it again."
      trigger={<><ArchiveRestore aria-hidden="true" />Deleted events{events.length ? ` (${events.length})` : ""}</>}
    >
      {events.length ? (
        <div className="space-y-3">
          {events.map((event) => (
            <div
              key={event.id}
              className="flex flex-col gap-4 rounded-2xl border border-white/[0.07] bg-black/20 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <p className="font-medium text-zinc-200">{event.name}</p>
                <p className="mt-1 text-xs text-zinc-600">
                  {event.unitCode} · deleted {event.deletedAt
                    ? new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" }).format(new Date(event.deletedAt))
                    : "recently"}
                </p>
              </div>
              <form action={restoreEventAction}>
                <input type="hidden" name="workspaceId" value={workspaceId} />
                <input type="hidden" name="eventId" value={event.id} />
                <Button type="submit" size="sm" className="bg-zinc-100 text-zinc-950 hover:bg-white">
                  <ArchiveRestore aria-hidden="true" />Restore
                </Button>
              </form>
            </div>
          ))}
        </div>
      ) : (
        <p className="rounded-2xl border border-white/[0.07] bg-black/20 p-5 text-sm text-zinc-500">
          No deleted events are available for this mandate.
        </p>
      )}
    </GlassDialog>
  );
}

export function CreateEventDialog({ attendanceDefault, mandateId, units, workspaceId }: { attendanceDefault: number; mandateId: string; units: Array<{ code: string; id: string; name: string }>; workspaceId: string }) {
  const [state, action, pending] = useActionState(createEventAction, initialAttendanceActionState);
  return (
    <GlassDialog title="Create event" description="Create an independent event with one static attendance QR code." trigger={<><Plus aria-hidden="true" />Create event</>}>
      <form action={action} className="space-y-5">
        <input type="hidden" name="workspaceId" value={workspaceId} />
        <input type="hidden" name="mandateId" value={mandateId} />
        <FormField id="event-name" name="name" label="Event name" maxLength={200} required />
        <FormField id="event-date" name="eventDate" label="Event date" type="date" required />
        <div className="space-y-2">
          <label htmlFor="event-unit" className="text-sm font-medium text-zinc-300">Organizing unit</label>
          <select id="event-unit" name="unitId" className={selectClass} required>
            {units.map((unit) => <option key={unit.id} value={unit.id} className="bg-zinc-950">{unit.code} · {unit.name}</option>)}
          </select>
        </div>
        <FormField id="event-points" name="attendancePoints" label="Attendance point value" type="number" min={0} max={32767} defaultValue={attendanceDefault} required hint="Defaults from the mandate's Attendance rule and remains fixed for this event." />
        <ActionMessage state={state} />
        <Button type="submit" disabled={pending} className="h-11 w-full bg-zinc-100 text-zinc-950 hover:bg-white">{pending ? "Creating…" : "Create event"}</Button>
      </form>
    </GlassDialog>
  );
}

export function CopyAttendanceLinkButton({ attendancePath, baseUrl }: { attendancePath: string; baseUrl: string | null }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button type="button" variant="outline" className="h-10 rounded-xl border-white/10 bg-white/[0.03] px-4 text-zinc-300" onClick={async () => {
      await navigator.clipboard.writeText(`${baseUrl ?? window.location.origin}${attendancePath}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }}>
      <Clipboard aria-hidden="true" />{copied ? "Copied" : "Copy link"}
    </Button>
  );
}

export function FullscreenQrButton({ eventName, qrPath }: { eventName: string; qrPath: string }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <>
      <Button type="button" variant="outline" className="h-10 rounded-xl border-white/10 bg-white/[0.03] px-4 text-zinc-300" onClick={() => setOpen(true)}>
        <Maximize2 aria-hidden="true" />Fullscreen
      </Button>
      {open ? (
        <div role="dialog" aria-modal="true" aria-label={`${eventName} attendance QR code`} className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-xl" onClick={() => setOpen(false)}>
          <div className="relative w-full max-w-2xl rounded-3xl border border-white/10 bg-[#101011] p-5 shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <Button type="button" size="icon" variant="ghost" aria-label="Close fullscreen QR code" className="absolute right-3 top-3 z-10 rounded-full bg-black/70 text-white" onClick={() => setOpen(false)}><X aria-hidden="true" /></Button>
            <div className="rounded-2xl bg-white p-5"><Image src={qrPath} alt={`QR code for ${eventName}`} width={720} height={720} unoptimized priority className="mx-auto h-auto w-full" /></div>
            <p className="mt-4 text-center text-base font-medium text-white">{eventName}</p>
            <p className="mt-1 text-center text-sm text-zinc-500">Scan to open attendance</p>
          </div>
        </div>
      ) : null}
    </>
  );
}

export function AttendanceAutoRefresh() {
  const router = useRouter();

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const interval = window.setInterval(refresh, 4000);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refresh);
    };
  }, [router]);

  return null;
}

export function ManualAttendanceDialog({ eventId, workspaceId }: { eventId: string; workspaceId: string }) {
  const [state, action, pending] = useActionState(addManualAttendanceAction, initialAttendanceActionState);
  return (
    <GlassDialog title="Add attendance" description="Submit a name and IEEE ID through the same matching rules as QR attendance." trigger={<><UserCheck aria-hidden="true" />Add manually</>}>
      <form action={action} className="space-y-5">
        <input type="hidden" name="workspaceId" value={workspaceId} />
        <input type="hidden" name="eventId" value={eventId} />
        <FormField id="manual-full-name" name="fullName" label="Full name" maxLength={200} required />
        <FormField id="manual-ieee-id" name="ieeeId" label="IEEE ID" maxLength={64} required hint="Leading zeros are preserved." />
        <ActionMessage state={state} />
        <Button type="submit" disabled={pending} className="h-11 w-full bg-zinc-100 text-zinc-950 hover:bg-white">{pending ? "Processing…" : "Process attendance"}</Button>
      </form>
    </GlassDialog>
  );
}

export function ImportAttendanceDialog({ eventId, workspaceId }: { eventId: string; workspaceId: string }) {
  const [csvText, setCsvText] = useState("");
  const [state, action, pending] = useActionState(importAttendanceAction, initialAttendanceActionState);
  const preview = useMemo(() => csvText ? parseMemberCsv(csvText) : { issues: [], records: [] }, [csvText]);
  return (
    <GlassDialog title="Import attendance" description="Preview full_name,ieee_id records and apply the QR matching rules." trigger={<><FileUp aria-hidden="true" />Import CSV</>}>
      <form action={action} className="space-y-5">
        <input type="hidden" name="workspaceId" value={workspaceId} />
        <input type="hidden" name="eventId" value={eventId} />
        <input type="hidden" name="csvText" value={csvText} />
        <label className="block rounded-2xl border border-dashed border-white/10 bg-black/20 p-5 text-center text-sm text-zinc-300">
          Choose full_name,ieee_id CSV
          <input type="file" accept=".csv,text/csv" className="sr-only" onChange={async (event) => {
            const file = event.target.files?.[0];
            setCsvText(file && file.size <= 1_000_000 ? await file.text() : "");
          }} />
        </label>
        {csvText ? <div className="rounded-xl border border-white/[0.07] bg-black/20 px-4 py-3 text-sm text-zinc-400">{preview.records.length} valid · {preview.issues.length} invalid or duplicate</div> : null}
        <ActionMessage state={state} />
        <Button type="submit" disabled={pending || preview.records.length === 0} className="h-11 w-full bg-zinc-100 text-zinc-950 hover:bg-white">{pending ? "Importing…" : "Import valid records"}</Button>
      </form>
    </GlassDialog>
  );
}

export function ReviewAttendanceControls({ eventId, members, submission, workspaceId }: { eventId: string; members: MemberIdentity[]; submission: AttendanceSubmission; workspaceId: string }) {
  return (
    <form action={reviewAttendanceAction} className="flex min-w-64 flex-col gap-2 sm:flex-row">
      <input type="hidden" name="workspaceId" value={workspaceId} />
      <input type="hidden" name="eventId" value={eventId} />
      <input type="hidden" name="submissionId" value={submission.id} />
      <select name="memberId" aria-label="Confirmed member" className={`${selectClass} h-9 min-w-48 py-0`} defaultValue={submission.matchedMember?.id ?? ""}>
        <option value="">Select member</option>
        {members.map((member) => <option key={member.id} value={member.id} className="bg-zinc-950">{member.fullName} · {member.ieeeId}</option>)}
      </select>
      <Button type="submit" name="decision" value="confirm" size="sm" className="h-9 bg-zinc-100 text-zinc-950">Confirm</Button>
      <Button type="submit" name="decision" value="reject" size="sm" variant="ghost" className="h-9 text-zinc-500 hover:text-red-200">Reject</Button>
    </form>
  );
}
