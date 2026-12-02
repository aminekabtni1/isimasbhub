import "server-only";

import { createClient } from "@/lib/supabase/server";
import type {
  AttendanceEvent,
  AttendanceSubmission,
  ConfirmedAttendance,
  AttendanceFormField,
} from "@/modules/hr/attendance-types";

function firstRelation<T>(value: T | T[] | null): T | null {
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

export async function getAttendanceFormFields(eventId: string, includeDeleted = false): Promise<AttendanceFormField[]> {
  const supabase = await createClient();
  let query = supabase.from("attendance_form_fields").select("id,label,field_type,required,options,position,deleted_at").eq("event_id", eventId).order("position");
  if (!includeDeleted) query = query.is("deleted_at", null);
  const { data, error } = await query;
  return error ? [] : (data ?? []).map((field) => ({ id: field.id, label: field.label, type: field.field_type as AttendanceFormField["type"], required: field.required, options: Array.isArray(field.options) ? field.options.filter((option): option is string => typeof option === "string") : [], position: field.position, deletedAt: field.deleted_at }));
}

export async function getOrganizationalUnits() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("organizational_units")
    .select("id, code, name")
    .order("code");

  return error ? [] : (data ?? []);
}

export async function getAttendanceEvents(mandateId: string): Promise<AttendanceEvent[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("events")
    .select(
      "id, mandate_id, unit_id, name, event_date, attendance_points, attendance_open, full_name_required, ieee_id_required, public_token, created_at, updated_at, deleted_at, deleted_by, unit:organizational_units!inner(code, name), mandate:mandates!inner(name, status)",
    )
    .eq("mandate_id", mandateId)
    .is("deleted_at", null)
    .order("event_date", { ascending: false });

  if (error || !data) return [];

  return data.map((event) => {
    const unit = firstRelation(event.unit);
    const mandate = firstRelation(event.mandate);
    return {
      attendanceOpen: event.attendance_open,
      attendancePoints: event.attendance_points,
      fullNameRequired: event.full_name_required,
      ieeeIdRequired: event.ieee_id_required,
      createdAt: event.created_at,
      deletedAt: event.deleted_at,
      deletedBy: event.deleted_by,
      eventDate: event.event_date,
      id: event.id,
      mandateId: event.mandate_id,
      mandateName: mandate?.name,
      mandateStatus: mandate?.status as AttendanceEvent["mandateStatus"],
      name: event.name,
      publicToken: event.public_token,
      unitCode: unit?.code,
      unitId: event.unit_id,
      unitName: unit?.name,
      updatedAt: event.updated_at,
    };
  });
}

export async function getDeletedAttendanceEvents(
  mandateId: string,
): Promise<AttendanceEvent[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("events")
    .select(
      "id, mandate_id, unit_id, name, event_date, attendance_points, attendance_open, full_name_required, ieee_id_required, public_token, created_at, updated_at, deleted_at, deleted_by, unit:organizational_units!inner(code, name), mandate:mandates!inner(name, status)",
    )
    .eq("mandate_id", mandateId)
    .not("deleted_at", "is", null)
    .order("deleted_at", { ascending: false });

  if (error || !data) return [];

  return data.map((event) => {
    const unit = firstRelation(event.unit);
    const mandate = firstRelation(event.mandate);
    return {
      attendanceOpen: event.attendance_open,
      attendancePoints: event.attendance_points,
      fullNameRequired: event.full_name_required,
      ieeeIdRequired: event.ieee_id_required,
      createdAt: event.created_at,
      deletedAt: event.deleted_at,
      deletedBy: event.deleted_by,
      eventDate: event.event_date,
      id: event.id,
      mandateId: event.mandate_id,
      mandateName: mandate?.name,
      mandateStatus: mandate?.status as AttendanceEvent["mandateStatus"],
      name: event.name,
      publicToken: event.public_token,
      unitCode: unit?.code,
      unitId: event.unit_id,
      unitName: unit?.name,
      updatedAt: event.updated_at,
    };
  });
}

export async function getAttendanceEvent(eventId: string): Promise<AttendanceEvent | null> {
  const supabase = await createClient();
  const { data: event, error } = await supabase
    .from("events")
    .select(
      "id, mandate_id, unit_id, name, event_date, attendance_points, attendance_open, full_name_required, ieee_id_required, public_token, created_at, updated_at, deleted_at, deleted_by, unit:organizational_units!inner(code, name), mandate:mandates!inner(name, status)",
    )
    .eq("id", eventId)
    .is("deleted_at", null)
    .maybeSingle();

  if (error || !event) return null;
  const unit = firstRelation(event.unit);
  const mandate = firstRelation(event.mandate);

  return {
    attendanceOpen: event.attendance_open,
    attendancePoints: event.attendance_points,
    fullNameRequired: event.full_name_required,
    ieeeIdRequired: event.ieee_id_required,
    createdAt: event.created_at,
    deletedAt: event.deleted_at,
    deletedBy: event.deleted_by,
    eventDate: event.event_date,
    id: event.id,
    mandateId: event.mandate_id,
    mandateName: mandate?.name,
    mandateStatus: mandate?.status as AttendanceEvent["mandateStatus"],
    name: event.name,
    publicToken: event.public_token,
    unitCode: unit?.code,
    unitId: event.unit_id,
    unitName: unit?.name,
    updatedAt: event.updated_at,
  };
}

export async function getAttendanceSubmissions(
  eventId: string,
): Promise<AttendanceSubmission[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("attendance_submissions")
    .select(
      "id, submitted_full_name, submitted_ieee_id, source, match_status, match_reason, name_similarity, id_similarity, submitted_at, member:members(id, full_name, ieee_id, created_at, updated_at)",
    )
    .eq("event_id", eventId)
    .order("submitted_at", { ascending: false });

  if (error || !data) return [];

  return data.map((submission) => {
    const member = firstRelation(submission.member);
    return {
      id: submission.id,
      idSimilarity: submission.id_similarity === null ? null : Number(submission.id_similarity),
      matchReason: submission.match_reason,
      matchStatus: submission.match_status as AttendanceSubmission["matchStatus"],
      matchedMember: member
        ? {
            createdAt: member.created_at,
            fullName: member.full_name,
            ieeeId: member.ieee_id,
            id: member.id,
            updatedAt: member.updated_at,
          }
        : null,
      nameSimilarity:
        submission.name_similarity === null ? null : Number(submission.name_similarity),
      source: submission.source as AttendanceSubmission["source"],
      submittedAt: submission.submitted_at,
      submittedFullName: submission.submitted_full_name,
      submittedIeeeId: submission.submitted_ieee_id,
    };
  });
}

export async function getConfirmedAttendance(
  eventId: string,
): Promise<ConfirmedAttendance[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("attendance")
    .select(
      "id, submission_id, attendee_full_name, attendee_ieee_id, confirmed_at, invalidated_at, member:members(id, full_name, ieee_id, created_at, updated_at), responses:attendance_custom_responses(field_id,field_label,field_type,response)",
    )
    .eq("event_id", eventId)
    .order("confirmed_at", { ascending: false });

  if (error || !data) return [];

  return data.map((record) => {
    const member = firstRelation(record.member);
    return {
      attendeeFullName: record.attendee_full_name,
      attendeeIeeeId: record.attendee_ieee_id,
      confirmedAt: record.confirmed_at,
      id: record.id,
      invalidatedAt: record.invalidated_at,
      member: member ? {
        createdAt: member.created_at,
        fullName: member.full_name,
        ieeeId: member.ieee_id,
        id: member.id,
        updatedAt: member.updated_at,
      } : null,
      submissionId: record.submission_id,
      customResponses: (record.responses ?? []).map((response) => ({ fieldId: response.field_id, label: response.field_label, type: response.field_type as import("@/modules/hr/attendance-types").AttendanceFieldType, value: response.response as string | boolean })),
    };
  });
}
