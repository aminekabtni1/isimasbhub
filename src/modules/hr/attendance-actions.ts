"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getAuthorizedOfficer, getAuthorizedWorkspace } from "@/lib/auth/authorization";
import { createClient } from "@/lib/supabase/server";
import { processAttendanceSubmission } from "@/modules/hr/attendance-processing";
import type { AttendanceActionState } from "@/modules/hr/attendance-types";
import { parseMemberCsv } from "@/modules/hr/csv";

const uuid = z.string().uuid();
const identitySchema = z.object({
  fullName: z.string().trim().min(1, "Full name is required.").max(200),
  ieeeId: z.string().trim().min(1, "IEEE ID is required.").max(64),
});

function errorState(message: string): AttendanceActionState {
  return { message, status: "error" };
}

async function requireHrWorkspace(workspaceId: string) {
  const officer = await getAuthorizedOfficer();

  if (!officer || officer.role !== "HR") {
    return { error: "Only an active HR officer can manage attendance.", ok: false } as const;
  }

  const workspace = await getAuthorizedWorkspace(workspaceId, officer);
  if (!workspace || workspace.type !== "HR") {
    return { error: "The HR workspace is not authorized.", ok: false } as const;
  }

  return { officer, ok: true } as const;
}

async function requireEventMutation(workspaceId: string, eventId: string) {
  const access = await requireHrWorkspace(workspaceId);
  if (!access.ok) return access;

  const supabase = await createClient();
  const { data: event, error } = await supabase
    .from("events")
    .select("id, mandate_id, attendance_open, mandate:mandates!inner(status)")
    .eq("id", eventId)
    .maybeSingle();
  const mandate = Array.isArray(event?.mandate) ? event.mandate[0] : event?.mandate;

  if (error || !event) {
    return { error: "The event was not found.", ok: false } as const;
  }

  if (mandate?.status !== "active") {
    return { error: "Archived mandate events are read-only.", ok: false } as const;
  }

  return { event, officer: access.officer, ok: true, supabase } as const;
}

export async function createEventAction(
  _state: AttendanceActionState,
  formData: FormData,
): Promise<AttendanceActionState> {
  const parsed = z.object({
    attendancePoints: z.coerce.number().int().min(0).max(32767).default(5),
    eventDate: z.string().date(),
    mandateId: uuid,
    name: z.string().trim().min(1, "Event name is required.").max(200),
    unitId: uuid,
    workspaceId: uuid,
  }).safeParse({
    attendancePoints: formData.get("attendancePoints"),
    eventDate: formData.get("eventDate"),
    mandateId: formData.get("mandateId"),
    name: formData.get("name"),
    unitId: formData.get("unitId"),
    workspaceId: formData.get("workspaceId"),
  });

  if (!parsed.success) return errorState(parsed.error.issues[0]?.message ?? "Invalid event.");
  const access = await requireHrWorkspace(parsed.data.workspaceId);
  if (!access.ok) return errorState(access.error);

  const supabase = await createClient();
  const { data: mandate } = await supabase
    .from("mandates")
    .select("status")
    .eq("id", parsed.data.mandateId)
    .maybeSingle();

  if (mandate?.status !== "active") return errorState("Archived mandates are read-only.");

  const { error } = await supabase.from("events").insert({
    attendance_points: parsed.data.attendancePoints,
    created_by: access.officer.id,
    event_date: parsed.data.eventDate,
    mandate_id: parsed.data.mandateId,
    name: parsed.data.name,
    unit_id: parsed.data.unitId,
  });

  if (error) return errorState("The event could not be created.");
  revalidatePath(`/workspace/${parsed.data.workspaceId}/events`);
  return { message: "Event created with a unique static attendance link.", status: "success" };
}

export async function setAttendanceOpenAction(formData: FormData) {
  const parsed = z.object({ eventId: uuid, open: z.enum(["true", "false"]), workspaceId: uuid })
    .safeParse({
      eventId: formData.get("eventId"),
      open: formData.get("open"),
      workspaceId: formData.get("workspaceId"),
    });
  if (!parsed.success) return;
  const access = await requireEventMutation(parsed.data.workspaceId, parsed.data.eventId);
  if (!access.ok) return;

  await access.supabase
    .from("events")
    .update({ attendance_open: parsed.data.open === "true" })
    .eq("id", parsed.data.eventId);
  revalidatePath(`/workspace/${parsed.data.workspaceId}/events/${parsed.data.eventId}`);
}

export async function addManualAttendanceAction(
  _state: AttendanceActionState,
  formData: FormData,
): Promise<AttendanceActionState> {
  const parsed = identitySchema.extend({ eventId: uuid, workspaceId: uuid }).safeParse({
    eventId: formData.get("eventId"),
    fullName: formData.get("fullName"),
    ieeeId: formData.get("ieeeId"),
    workspaceId: formData.get("workspaceId"),
  });
  if (!parsed.success) return errorState(parsed.error.issues[0]?.message ?? "Invalid record.");
  const access = await requireEventMutation(parsed.data.workspaceId, parsed.data.eventId);
  if (!access.ok) return errorState(access.error);

  try {
    const result = await processAttendanceSubmission({
      actorId: access.officer.id,
      eventId: parsed.data.eventId,
      fullName: parsed.data.fullName,
      ieeeId: parsed.data.ieeeId,
      source: "manual",
      supabase: access.supabase,
    });
    revalidatePath(`/workspace/${parsed.data.workspaceId}/events/${parsed.data.eventId}`);
    return {
      message: result.attendanceCreated
        ? "Attendance confirmed automatically."
        : "Submission saved for HR review.",
      status: "success",
    };
  } catch (error) {
    return errorState(error instanceof Error ? error.message : "Attendance could not be saved.");
  }
}

export async function importAttendanceAction(
  _state: AttendanceActionState,
  formData: FormData,
): Promise<AttendanceActionState> {
  const csvText = formData.get("csvText");
  const eventId = formData.get("eventId");
  const workspaceId = formData.get("workspaceId");
  if (typeof csvText !== "string" || csvText.length > 1_000_000) {
    return errorState("The CSV file is invalid or exceeds 1 MB.");
  }
  const ids = z.object({ eventId: uuid, workspaceId: uuid }).safeParse({ eventId, workspaceId });
  if (!ids.success) return errorState("The import request is invalid.");

  const parsed = parseMemberCsv(csvText);
  if (parsed.records.length === 0) {
    return errorState(parsed.issues[0]?.message ?? "The CSV contains no valid records.");
  }
  if (parsed.records.length > 1000) return errorState("A CSV import is limited to 1,000 records.");
  const access = await requireEventMutation(ids.data.workspaceId, ids.data.eventId);
  if (!access.ok) return errorState(access.error);

  let confirmed = 0;
  let review = 0;
  for (const record of parsed.records) {
    try {
      const result = await processAttendanceSubmission({
        actorId: access.officer.id,
        eventId: ids.data.eventId,
        fullName: record.fullName,
        ieeeId: record.ieeeId,
        source: "csv",
        supabase: access.supabase,
      });
      if (result.attendanceCreated) confirmed += 1;
      else review += 1;
    } catch {
      review += 1;
    }
  }

  revalidatePath(`/workspace/${ids.data.workspaceId}/events/${ids.data.eventId}`);
  return {
    message: `Processed ${parsed.records.length} rows: ${confirmed} newly confirmed, ${review} for review or already recorded, ${parsed.issues.length} invalid.`,
    status: "success",
  };
}

export async function reviewAttendanceAction(formData: FormData) {
  const parsed = z.object({
    decision: z.enum(["confirm", "reject"]),
    eventId: uuid,
    memberId: z.string().optional(),
    submissionId: uuid,
    workspaceId: uuid,
  }).safeParse({
    decision: formData.get("decision"),
    eventId: formData.get("eventId"),
    memberId: formData.get("memberId") || undefined,
    submissionId: formData.get("submissionId"),
    workspaceId: formData.get("workspaceId"),
  });
  if (!parsed.success) return;
  const access = await requireEventMutation(parsed.data.workspaceId, parsed.data.eventId);
  if (!access.ok) return;
  const { supabase } = access;

  if (parsed.data.decision === "reject") {
    await supabase.from("attendance").delete().eq("submission_id", parsed.data.submissionId);
    await supabase
      .from("attendance_submissions")
      .update({
        match_reason: "Rejected by HR review.",
        match_status: "rejected",
        matched_member_id: null,
        reviewed_at: new Date().toISOString(),
        reviewed_by: access.officer.id,
      })
      .eq("id", parsed.data.submissionId)
      .eq("event_id", parsed.data.eventId);
  } else {
    const memberId = uuid.safeParse(parsed.data.memberId);
    if (!memberId.success) return;
    const { data: existing } = await supabase
      .from("attendance")
      .select("id")
      .eq("submission_id", parsed.data.submissionId)
      .maybeSingle();
    const attendanceResult = existing
      ? await supabase
          .from("attendance")
          .update({
            confirmed_at: new Date().toISOString(),
            member_id: memberId.data,
            recorded_by: access.officer.id,
          })
          .eq("id", existing.id)
      : await supabase.from("attendance").insert({
          event_id: parsed.data.eventId,
          member_id: memberId.data,
          recorded_by: access.officer.id,
          submission_id: parsed.data.submissionId,
        });

    if (!attendanceResult.error) {
      await supabase
        .from("attendance_submissions")
        .update({
          match_reason: "Confirmed or corrected by HR review.",
          match_status: "confirmed",
          matched_member_id: memberId.data,
          reviewed_at: new Date().toISOString(),
          reviewed_by: access.officer.id,
        })
        .eq("id", parsed.data.submissionId)
        .eq("event_id", parsed.data.eventId);
    }
  }

  revalidatePath(`/workspace/${parsed.data.workspaceId}/events/${parsed.data.eventId}`);
}
