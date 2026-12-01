"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { getAuthorizedOfficer, getAuthorizedWorkspace } from "@/lib/auth/authorization";
import { createClient } from "@/lib/supabase/server";
import { generateMeetingPvPdf } from "@/modules/secretary/pdf";

const uuid = z.string().uuid();
const base = z.object({ workspaceId: uuid, mandateId: uuid });
const minuteFields = base.extend({
  minuteId: uuid,
  title: z.string().trim().max(200),
  meetingDate: z.string().date().or(z.literal("")),
  location: z.string().trim().max(300),
  participants: z.string().max(20000),
  agenda: z.string().max(30000),
  discussion: z.string().max(50000),
  decisions: z.string().max(30000),
  actionItems: z.string().max(30000),
});

async function secretaryAccess(workspaceId: string, mandateId: string) {
  const officer = await getAuthorizedOfficer();
  if (!officer || officer.role !== "SECRETARY") return null;
  const workspace = await getAuthorizedWorkspace(workspaceId, officer);
  if (!workspace || workspace.type !== "SECRETARY" || workspace.unitId !== officer.unitId) return null;
  const supabase = await createClient();
  const { data: mandate } = await supabase.from("mandates").select("status").eq("id", mandateId).maybeSingle();
  return mandate?.status === "active" ? { officer, supabase, workspace } : null;
}

export async function createMeetingPvAction(formData: FormData) {
  const parsed = base.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return;
  const access = await secretaryAccess(parsed.data.workspaceId, parsed.data.mandateId);
  if (!access) return;
  const { data, error } = await access.supabase.from("meeting_minutes").insert({ mandate_id: parsed.data.mandateId, workspace_id: parsed.data.workspaceId, created_by: access.officer.id, updated_by: access.officer.id }).select("id").single();
  if (error || !data) return;
  redirect(`/workspace/${parsed.data.workspaceId}/secretary/${data.id}?mandate=${parsed.data.mandateId}`);
}

async function saveMinute(formData: FormData) {
  const parsed = minuteFields.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return null;
  const access = await secretaryAccess(parsed.data.workspaceId, parsed.data.mandateId);
  if (!access) return null;
  const values = { title: parsed.data.title, meeting_date: parsed.data.meetingDate || null, location: parsed.data.location, participants: parsed.data.participants, agenda: parsed.data.agenda, discussion: parsed.data.discussion, decisions: parsed.data.decisions, action_items: parsed.data.actionItems, updated_by: access.officer.id };
  const { data, error } = await access.supabase.from("meeting_minutes").update(values).eq("id", parsed.data.minuteId).eq("status", "draft").select("id").maybeSingle();
  return error || !data ? null : { ...access, ...parsed.data };
}

export async function saveMeetingPvAction(formData: FormData) {
  const saved = await saveMinute(formData);
  if (!saved) return;
  revalidatePath(`/workspace/${saved.workspaceId}/secretary/${saved.minuteId}`);
  redirect(`/workspace/${saved.workspaceId}/secretary/${saved.minuteId}?mandate=${saved.mandateId}&saved=1`);
}

export async function finalizeMeetingPvAction(formData: FormData) {
  const saved = await saveMinute(formData);
  if (!saved || !saved.title || !saved.meetingDate || !saved.location) return;
  const bytes = await generateMeetingPvPdf({ title: saved.title, meetingDate: saved.meetingDate, location: saved.location, participants: saved.participants, agenda: saved.agenda, discussion: saved.discussion, decisions: saved.decisions, actionItems: saved.actionItems, unitCode: saved.officer.unitCode });
  const { data: category } = await saved.supabase.from("document_categories").select("id").eq("workspace_id", saved.workspaceId).eq("mandate_id", saved.mandateId).eq("name", "Meeting PVs").maybeSingle();
  if (!category) return;
  const filename = `${saved.meetingDate}-${saved.title.replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-|-$/g, "") || "meeting-pv"}.pdf`;
  const { data: document, error: documentError } = await saved.supabase.from("documents").insert({ mandate_id: saved.mandateId, workspace_id: saved.workspaceId, category_id: category.id, name: saved.title, created_by: saved.officer.id }).select("id").single();
  if (documentError || !document) return;
  const versionId = crypto.randomUUID();
  const path = `${saved.mandateId}/${saved.workspaceId}/${document.id}/${versionId}/${filename}`;
  const { error: versionError } = await saved.supabase.from("document_versions").insert({ id: versionId, document_id: document.id, version_number: 1, storage_path: path, original_filename: filename, mime_type: "application/pdf", size_bytes: bytes.length, uploaded_by: saved.officer.id });
  if (versionError) return;
  const { error: uploadError } = await saved.supabase.storage.from("documents").upload(path, bytes, { contentType: "application/pdf", upsert: false });
  if (uploadError) {
    await saved.supabase.from("document_versions").update({ status: "failed" }).eq("id", versionId);
    return;
  }
  const { error: readyError } = await saved.supabase.from("document_versions").update({ status: "ready" }).eq("id", versionId).eq("status", "pending");
  if (readyError) return;
  const { error: currentError } = await saved.supabase.from("documents").update({ current_version_id: versionId }).eq("id", document.id);
  if (currentError) return;
  const { error: finalError } = await saved.supabase.from("meeting_minutes").update({ status: "finalized", document_id: document.id, finalized_at: new Date().toISOString(), updated_by: saved.officer.id }).eq("id", saved.minuteId).eq("status", "draft");
  if (finalError) return;
  revalidatePath(`/workspace/${saved.workspaceId}/documents`);
  revalidatePath(`/workspace/${saved.workspaceId}/secretary`);
  redirect(`/workspace/${saved.workspaceId}/secretary?mandate=${saved.mandateId}&finalized=1`);
}
