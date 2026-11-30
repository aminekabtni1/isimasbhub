"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import {
  getAuthorizedOfficer,
  getAuthorizedWorkspace,
} from "@/lib/auth/authorization";
import { createClient } from "@/lib/supabase/server";
import {
  normalizeMemberName,
  parseMemberCsv,
} from "@/modules/hr/csv";
import type { MemberActionState } from "@/modules/hr/types";

const memberSchema = z.object({
  fullName: z.string().trim().min(1, "Full name is required.").max(200),
  ieeeId: z.string().trim().min(1, "IEEE ID is required.").max(64),
  mandateId: z.string().uuid(),
  workspaceId: z.string().uuid(),
});

async function requireHrMutation(workspaceId: string, mandateId: string) {
  const officer = await getAuthorizedOfficer();

  if (!officer || officer.role !== "HR") {
    return { error: "Only an active HR officer can modify member records.", ok: false } as const;
  }

  const workspace = await getAuthorizedWorkspace(workspaceId, officer);

  if (!workspace || workspace.type !== "HR") {
    return { error: "The HR workspace is not authorized.", ok: false } as const;
  }

  const supabase = await createClient();
  const { data: mandate, error } = await supabase
    .from("mandates")
    .select("id, status")
    .eq("id", mandateId)
    .maybeSingle();

  if (error || !mandate) {
    return { error: "The selected mandate does not exist.", ok: false } as const;
  }

  if (mandate.status !== "active") {
    return { error: "Archived mandate rosters are read-only.", ok: false } as const;
  }

  return { officer, ok: true, supabase } as const;
}

function invalidState(message: string): MemberActionState {
  return { message, status: "error" };
}

export async function addMemberAction(
  _previousState: MemberActionState,
  formData: FormData,
): Promise<MemberActionState> {
  const parsed = memberSchema.safeParse({
    fullName: formData.get("fullName"),
    ieeeId: formData.get("ieeeId"),
    mandateId: formData.get("mandateId"),
    workspaceId: formData.get("workspaceId"),
  });

  if (!parsed.success) {
    return invalidState(parsed.error.issues[0]?.message ?? "Invalid member record.");
  }

  const access = await requireHrMutation(parsed.data.workspaceId, parsed.data.mandateId);

  if (!access.ok) {
    return invalidState(access.error);
  }

  const { supabase } = access;
  const { data: existingMember, error: lookupError } = await supabase
    .from("members")
    .select("id, full_name")
    .eq("ieee_id", parsed.data.ieeeId)
    .maybeSingle();

  if (lookupError) {
    return invalidState("The member identity could not be checked.");
  }

  if (
    existingMember &&
    normalizeMemberName(existingMember.full_name) !== normalizeMemberName(parsed.data.fullName)
  ) {
    return invalidState("This IEEE ID already belongs to a different member identity.");
  }

  let memberId = existingMember?.id;

  if (!memberId) {
    const { data: createdMember, error: createError } = await supabase
      .from("members")
      .insert({ full_name: parsed.data.fullName, ieee_id: parsed.data.ieeeId })
      .select("id")
      .single();

    if (createError || !createdMember) {
      return invalidState(
        createError?.code === "23505"
          ? "This IEEE ID already exists."
          : "The member identity could not be created.",
      );
    }

    memberId = createdMember.id;
  }

  const { error: registrationError } = await supabase.from("mandate_members").insert({
    mandate_id: parsed.data.mandateId,
    member_id: memberId,
  });

  if (registrationError) {
    return invalidState(
      registrationError.code === "23505"
        ? "This member is already registered in the selected mandate."
        : "The member could not be registered in this mandate.",
    );
  }

  revalidatePath(`/workspace/${parsed.data.workspaceId}`);
  return { message: "Member added to the active mandate.", status: "success" };
}

export async function updateMemberAction(
  _previousState: MemberActionState,
  formData: FormData,
): Promise<MemberActionState> {
  const parsed = memberSchema.extend({ memberId: z.string().uuid() }).safeParse({
    fullName: formData.get("fullName"),
    ieeeId: formData.get("ieeeId"),
    mandateId: formData.get("mandateId"),
    memberId: formData.get("memberId"),
    workspaceId: formData.get("workspaceId"),
  });

  if (!parsed.success) {
    return invalidState(parsed.error.issues[0]?.message ?? "Invalid member record.");
  }

  const access = await requireHrMutation(parsed.data.workspaceId, parsed.data.mandateId);

  if (!access.ok) {
    return invalidState(access.error);
  }

  const { supabase } = access;
  const { data: registration } = await supabase
    .from("mandate_members")
    .select("id")
    .eq("mandate_id", parsed.data.mandateId)
    .eq("member_id", parsed.data.memberId)
    .maybeSingle();

  if (!registration) {
    return invalidState("This member is not registered in the selected mandate.");
  }

  const { error } = await supabase
    .from("members")
    .update({ full_name: parsed.data.fullName, ieee_id: parsed.data.ieeeId })
    .eq("id", parsed.data.memberId);

  if (error) {
    return invalidState(
      error.code === "23505"
        ? "This IEEE ID already belongs to another member."
        : "The member could not be updated.",
    );
  }

  revalidatePath(`/workspace/${parsed.data.workspaceId}`);
  return { message: "Member updated.", status: "success" };
}

export async function importMembersAction(
  _previousState: MemberActionState,
  formData: FormData,
): Promise<MemberActionState> {
  const csvText = formData.get("csvText");
  const mandateId = formData.get("mandateId");
  const workspaceId = formData.get("workspaceId");

  if (
    typeof csvText !== "string" ||
    csvText.length > 1_000_000 ||
    typeof mandateId !== "string" ||
    typeof workspaceId !== "string"
  ) {
    return invalidState("The CSV import request is invalid.");
  }

  const identifiers = z.object({
    mandateId: z.string().uuid(),
    workspaceId: z.string().uuid(),
  }).safeParse({ mandateId, workspaceId });

  if (!identifiers.success) {
    return invalidState("The CSV import request is invalid.");
  }

  const preview = parseMemberCsv(csvText);

  if (preview.records.length === 0) {
    return invalidState(preview.issues[0]?.message ?? "The CSV contains no valid records.");
  }

  const access = await requireHrMutation(workspaceId, mandateId);

  if (!access.ok) {
    return invalidState(access.error);
  }

  const { supabase } = access;
  const ieeeIds = preview.records.map((record) => record.ieeeId);
  const { data: existingMembers, error: lookupError } = await supabase
    .from("members")
    .select("id, full_name, ieee_id")
    .in("ieee_id", ieeeIds);

  if (lookupError) {
    return invalidState("Existing member identities could not be checked.");
  }

  const existingByIeeeId = new Map(
    (existingMembers ?? []).map((member) => [member.ieee_id, member]),
  );
  const acceptedRecords = preview.records.filter((record) => {
    const existing = existingByIeeeId.get(record.ieeeId);
    return (
      !existing ||
      normalizeMemberName(existing.full_name) === normalizeMemberName(record.fullName)
    );
  });
  const newRecords = acceptedRecords.filter(
    (record) => !existingByIeeeId.has(record.ieeeId),
  );

  if (newRecords.length > 0) {
    const { data: createdMembers, error: createError } = await supabase
      .from("members")
      .insert(
        newRecords.map((record) => ({
          full_name: record.fullName,
          ieee_id: record.ieeeId,
        })),
      )
      .select("id, full_name, ieee_id");

    if (createError || !createdMembers) {
      return invalidState("The new member identities could not be imported.");
    }

    createdMembers.forEach((member) => existingByIeeeId.set(member.ieee_id, member));
  }

  const memberIds = acceptedRecords.flatMap((record) => {
    const member = existingByIeeeId.get(record.ieeeId);
    return member ? [member.id] : [];
  });
  if (memberIds.length === 0) {
    return invalidState("No importable member identities remain after validation.");
  }
  const { data: existingRegistrations } = await supabase
    .from("mandate_members")
    .select("member_id")
    .eq("mandate_id", mandateId)
    .in("member_id", memberIds);
  const registeredIds = new Set(
    (existingRegistrations ?? []).map((registration) => registration.member_id),
  );
  const registrations = memberIds
    .filter((memberId) => !registeredIds.has(memberId))
    .map((memberId) => ({ mandate_id: mandateId, member_id: memberId }));

  if (registrations.length > 0) {
    const { error: registrationError } = await supabase
      .from("mandate_members")
      .insert(registrations);

    if (registrationError) {
      return invalidState("Member identities were saved, but mandate registration failed.");
    }
  }

  const skipped =
    preview.issues.length +
    (preview.records.length - acceptedRecords.length) +
    (memberIds.length - registrations.length);

  revalidatePath(`/workspace/${workspaceId}`);
  return {
    message: `Imported ${registrations.length} member${registrations.length === 1 ? "" : "s"}; skipped ${skipped}.`,
    status: "success",
  };
}
