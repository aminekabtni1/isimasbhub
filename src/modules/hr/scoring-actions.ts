"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAuthorizedOfficer, getAuthorizedWorkspace } from "@/lib/auth/authorization";
import { createClient } from "@/lib/supabase/server";
import { parseContributionCsv } from "@/modules/hr/scoring-csv";
import type { ScoringActionState } from "@/modules/hr/scoring-types";

const uuid = z.string().uuid();
const state = (status: "success" | "error", message: string): ScoringActionState => ({ status, message });

async function requireScoringMutation(workspaceId: string, mandateId: string) {
  const officer = await getAuthorizedOfficer();
  if (!officer || officer.role !== "HR") return { ok: false, error: "Only an active HR officer can manage scores." } as const;
  const workspace = await getAuthorizedWorkspace(workspaceId, officer);
  if (!workspace || workspace.type !== "HR") return { ok: false, error: "The HR workspace is not authorized." } as const;
  const supabase = await createClient();
  const { data: mandate } = await supabase.from("mandates").select("status").eq("id", mandateId).maybeSingle();
  if (mandate?.status !== "active") return { ok: false, error: "Archived mandate scores are immutable." } as const;
  return { ok: true, officer, supabase } as const;
}

export async function saveScoringRuleAction(_previous: ScoringActionState, formData: FormData): Promise<ScoringActionState> {
  const parsed = z.object({ workspaceId: uuid, mandateId: uuid, ruleId: z.union([uuid, z.literal("")]), name: z.string().trim().min(1).max(100), points: z.coerce.number().int().min(-32768).max(32767) }).safeParse({ workspaceId: formData.get("workspaceId"), mandateId: formData.get("mandateId"), ruleId: formData.get("ruleId") ?? "", name: formData.get("name"), points: formData.get("points") });
  if (!parsed.success) return state("error", parsed.error.issues[0]?.message ?? "Invalid scoring rule.");
  const access = await requireScoringMutation(parsed.data.workspaceId, parsed.data.mandateId); if (!access.ok) return state("error", access.error);
  const query = parsed.data.ruleId
    ? access.supabase.from("scoring_rules").update({ name: parsed.data.name, default_points: parsed.data.points }).eq("id", parsed.data.ruleId).eq("mandate_id", parsed.data.mandateId)
    : access.supabase.from("scoring_rules").insert({ mandate_id: parsed.data.mandateId, name: parsed.data.name, default_points: parsed.data.points, created_by: access.officer.id });
  const { error } = await query; if (error) return state("error", error.code === "23505" ? "A category with this name already exists." : "The scoring rule could not be saved.");
  revalidatePath(`/workspace/${parsed.data.workspaceId}/scores`); return state("success", "Scoring rule saved. Existing awards were not changed.");
}

export async function awardPointsAction(_previous: ScoringActionState, formData: FormData): Promise<ScoringActionState> {
  const parsed = z.object({ workspaceId: uuid, mandateId: uuid, ruleId: uuid, memberIds: z.array(uuid).min(1), contributionDate: z.string().date(), points: z.coerce.number().int().min(-32768).max(32767), reason: z.string().trim().min(1).max(500) }).safeParse({ workspaceId: formData.get("workspaceId"), mandateId: formData.get("mandateId"), ruleId: formData.get("ruleId"), memberIds: formData.getAll("memberIds"), contributionDate: formData.get("contributionDate"), points: formData.get("points"), reason: formData.get("reason") });
  if (!parsed.success) return state("error", parsed.error.issues[0]?.message ?? "Invalid award.");
  const access = await requireScoringMutation(parsed.data.workspaceId, parsed.data.mandateId); if (!access.ok) return state("error", access.error);
  const { data: rule } = await access.supabase.from("scoring_rules").select("name").eq("id", parsed.data.ruleId).eq("mandate_id", parsed.data.mandateId).maybeSingle();
  if (!rule) return state("error", "The selected category is unavailable.");
  const { error } = await access.supabase.from("point_transactions").insert(parsed.data.memberIds.map((memberId) => ({ member_id: memberId, mandate_id: parsed.data.mandateId, scoring_rule_id: parsed.data.ruleId, category_name: rule.name, points: parsed.data.points, contribution_date: parsed.data.contributionDate, source: "manual", reason: parsed.data.reason, responsible_officer: access.officer.id })));
  if (error) return state("error", "No points were awarded. Verify that every member belongs to this mandate.");
  revalidatePath(`/workspace/${parsed.data.workspaceId}/scores`); return state("success", `Awarded points to ${parsed.data.memberIds.length} member${parsed.data.memberIds.length === 1 ? "" : "s"}.`);
}

export async function correctPointsAction(_previous: ScoringActionState, formData: FormData): Promise<ScoringActionState> {
  const parsed = z.object({ workspaceId: uuid, mandateId: uuid, transactionId: uuid, delta: z.coerce.number().int().min(-32768).max(32767).refine((value) => value !== 0, "Correction cannot be zero."), reason: z.string().trim().min(3).max(500) }).safeParse({ workspaceId: formData.get("workspaceId"), mandateId: formData.get("mandateId"), transactionId: formData.get("transactionId"), delta: formData.get("delta"), reason: formData.get("reason") });
  if (!parsed.success) return state("error", parsed.error.issues[0]?.message ?? "Invalid correction.");
  const access = await requireScoringMutation(parsed.data.workspaceId, parsed.data.mandateId); if (!access.ok) return state("error", access.error);
  const { data: original } = await access.supabase.from("point_transactions").select("member_id, scoring_rule_id, category_name, contribution_date, event_id").eq("id", parsed.data.transactionId).eq("mandate_id", parsed.data.mandateId).maybeSingle();
  if (!original) return state("error", "The original transaction was not found.");
  const { error } = await access.supabase.from("point_transactions").insert({ member_id: original.member_id, mandate_id: parsed.data.mandateId, scoring_rule_id: original.scoring_rule_id, category_name: `${original.category_name} correction`, points: parsed.data.delta, contribution_date: original.contribution_date, source: "adjustment", event_id: original.event_id, adjustment_of: parsed.data.transactionId, reason: parsed.data.reason, responsible_officer: access.officer.id });
  if (error) return state("error", "The correction could not be recorded.");
  revalidatePath(`/workspace/${parsed.data.workspaceId}/scores`); return state("success", "Correction recorded without changing scoring history.");
}

export async function importContributionsAction(_previous: ScoringActionState, formData: FormData): Promise<ScoringActionState> {
  const csvText = formData.get("csvText"); const workspaceId = String(formData.get("workspaceId") ?? ""); const mandateId = String(formData.get("mandateId") ?? "");
  if (typeof csvText !== "string" || csvText.length > 1_000_000 || !uuid.safeParse(workspaceId).success || !uuid.safeParse(mandateId).success) return state("error", "The import request is invalid.");
  const preview = parseContributionCsv(csvText); if (!preview.records.length) return state("error", preview.issues[0]?.message ?? "The CSV has no valid records."); if (preview.records.length > 1000) return state("error", "A contribution import is limited to 1,000 rows.");
  const access = await requireScoringMutation(workspaceId, mandateId); if (!access.ok) return state("error", access.error);
  const [{ data: registrations }, { data: rules }] = await Promise.all([access.supabase.from("mandate_members").select("member:members!inner(id, full_name, ieee_id)").eq("mandate_id", mandateId), access.supabase.from("scoring_rules").select("id, name, default_points").eq("mandate_id", mandateId).eq("is_active", true)]);
  const members = new Map<string, { id: string; full_name: string }>(); (registrations ?? []).forEach((row) => { const member = Array.isArray(row.member) ? row.member[0] : row.member; if (member) members.set(member.ieee_id, { id: member.id, full_name: member.full_name }); });
  const ruleMap = new Map((rules ?? []).map((rule) => [rule.name.toLocaleLowerCase(), rule])); let imported = 0; let duplicates = 0; let invalid = preview.issues.length;
  for (const record of preview.records) {
    const member = members.get(record.ieeeId); const rule = ruleMap.get(record.category.toLocaleLowerCase());
    if (!member || member.full_name.trim().toLocaleLowerCase() !== record.fullName.trim().toLocaleLowerCase() || !rule) { invalid += 1; continue; }
    const importKey = createHash("sha256").update(`${mandateId}|${record.externalId || `${record.ieeeId}|${record.category.toLocaleLowerCase()}|${record.contributionDate}|${record.points ?? rule.default_points}|${record.reason}`}`).digest("hex");
    const { error } = await access.supabase.from("point_transactions").insert({ member_id: member.id, mandate_id: mandateId, scoring_rule_id: rule.id, category_name: rule.name, points: record.points ?? rule.default_points, contribution_date: record.contributionDate, source: "csv", reason: record.reason || "CSV contribution import", responsible_officer: access.officer.id, import_key: importKey });
    if (!error) imported += 1; else if (error.code === "23505") duplicates += 1; else invalid += 1;
  }
  revalidatePath(`/workspace/${workspaceId}/scores`); return state("success", `Imported ${imported}; skipped ${duplicates} duplicate${duplicates === 1 ? "" : "s"}; ${invalid} invalid.`);
}
