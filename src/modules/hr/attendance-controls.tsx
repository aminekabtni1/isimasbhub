"use client";

import { Clipboard, FileUp, Plus, UserCheck } from "lucide-react";
import { useActionState, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { GlassDialog } from "@/components/ui/glass-dialog";
import {
  addManualAttendanceAction,
  createEventAction,
  importAttendanceAction,
  reviewAttendanceAction,
} from "@/modules/hr/attendance-actions";
import {
  initialAttendanceActionState,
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

export function CreateEventDialog({ mandateId, units, workspaceId }: { mandateId: string; units: Array<{ code: string; id: string; name: string }>; workspaceId: string }) {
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
        <FormField id="event-points" name="attendancePoints" label="Attendance point value" type="number" min={0} max={32767} defaultValue={5} required hint="Stored for Step 07; no points transactions are created yet." />
        <ActionMessage state={state} />
        <Button type="submit" disabled={pending} className="h-11 w-full bg-zinc-100 text-zinc-950 hover:bg-white">{pending ? "Creating…" : "Create event"}</Button>
      </form>
    </GlassDialog>
  );
}

export function CopyAttendanceLinkButton({ token }: { token: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button type="button" variant="outline" className="h-10 rounded-xl border-white/10 bg-white/[0.03] px-4 text-zinc-300" onClick={async () => {
      await navigator.clipboard.writeText(`${window.location.origin}/attendance/${token}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }}>
      <Clipboard aria-hidden="true" />{copied ? "Copied" : "Copy link"}
    </Button>
  );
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
