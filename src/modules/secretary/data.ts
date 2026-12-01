import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { MeetingMinute } from "@/modules/secretary/types";

function mapMinute(row: Record<string, string | null>): MeetingMinute {
  return {
    actionItems: row.action_items ?? "",
    agenda: row.agenda ?? "",
    createdAt: row.created_at ?? "",
    decisions: row.decisions ?? "",
    discussion: row.discussion ?? "",
    documentId: row.document_id,
    finalizedAt: row.finalized_at,
    id: row.id ?? "",
    location: row.location ?? "",
    meetingDate: row.meeting_date,
    participants: row.participants ?? "",
    status: row.status as MeetingMinute["status"],
    title: row.title ?? "",
    updatedAt: row.updated_at ?? "",
  };
}

const fields = "id,title,meeting_date,location,participants,agenda,discussion,decisions,action_items,status,document_id,created_at,updated_at,finalized_at";

export async function getMeetingMinutes(workspaceId: string, mandateId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("meeting_minutes").select(fields).eq("workspace_id", workspaceId).eq("mandate_id", mandateId).order("meeting_date", { ascending: false, nullsFirst: true }).order("updated_at", { ascending: false });
  return ((data ?? []) as Record<string, string | null>[]).map(mapMinute);
}

export async function getMeetingMinute(id: string, workspaceId: string, mandateId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("meeting_minutes").select(fields).eq("id", id).eq("workspace_id", workspaceId).eq("mandate_id", mandateId).maybeSingle();
  return data ? mapMinute(data as Record<string, string | null>) : null;
}

export async function getMeetingPvCategoryId(workspaceId: string, mandateId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("document_categories").select("id").eq("workspace_id", workspaceId).eq("mandate_id", mandateId).eq("name", "Meeting PVs").maybeSingle();
  return data?.id ?? null;
}
