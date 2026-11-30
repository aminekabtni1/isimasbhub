import type { SupabaseClient } from "@supabase/supabase-js";

import { matchAttendanceIdentity } from "@/modules/hr/similarity";
import type { MemberIdentity } from "@/modules/hr/types";

export async function processAttendanceSubmission({
  actorId,
  eventId,
  fingerprint,
  fullName,
  ieeeId,
  source,
  supabase,
}: {
  actorId?: string | null;
  eventId: string;
  fingerprint?: string | null;
  fullName: string;
  ieeeId: string;
  source: "qr" | "csv" | "manual";
  supabase: SupabaseClient;
}) {
  const { data: event, error: eventError } = await supabase
    .from("events")
    .select("mandate_id")
    .eq("id", eventId)
    .maybeSingle();

  if (eventError || !event) throw new Error("The attendance event was not found.");

  const { data: registrations, error: memberError } = await supabase
    .from("mandate_members")
    .select("member:members!inner(id, full_name, ieee_id, created_at, updated_at)")
    .eq("mandate_id", event.mandate_id);

  if (memberError) throw new Error("Member identities could not be loaded.");

  const members: MemberIdentity[] = (registrations ?? []).flatMap((registration) => {
    const member = Array.isArray(registration.member)
      ? registration.member[0]
      : registration.member;
    return member
      ? [{
          createdAt: member.created_at,
          fullName: member.full_name,
          ieeeId: member.ieee_id,
          id: member.id,
          updatedAt: member.updated_at,
        }]
      : [];
  });
  const decision = matchAttendanceIdentity({ fullName, ieeeId }, members);
  const { data: submission, error: submissionError } = await supabase
    .from("attendance_submissions")
    .insert({
      event_id: eventId,
      id_similarity: decision.idSimilarity,
      match_reason: decision.reason,
      match_status: decision.status,
      matched_member_id: decision.matchedMemberId,
      name_similarity: decision.nameSimilarity,
      request_fingerprint: fingerprint ?? null,
      source,
      submitted_full_name: fullName,
      submitted_ieee_id: ieeeId,
    })
    .select("id")
    .single();

  if (submissionError || !submission) {
    throw new Error("Attendance submission could not be saved.");
  }

  let attendanceCreated = false;

  if (decision.status === "auto_confirmed" && decision.matchedMemberId) {
    const { error: attendanceError } = await supabase.from("attendance").insert({
      event_id: eventId,
      member_id: decision.matchedMemberId,
      recorded_by: actorId ?? null,
      submission_id: submission.id,
    });

    if (!attendanceError) {
      attendanceCreated = true;
    } else if (attendanceError.code !== "23505") {
      await supabase
        .from("attendance_submissions")
        .update({
          match_reason: "Automatic confirmation failed and requires HR review.",
          match_status: "pending",
        })
        .eq("id", submission.id);
      throw new Error("Submission saved for HR review; attendance was not confirmed.");
    }
  }

  return { attendanceCreated, decision, submissionId: submission.id };
}
