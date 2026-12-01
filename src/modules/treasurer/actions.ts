"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { getAuthorizedOfficer, getAuthorizedWorkspace } from "@/lib/auth/authorization";
import { createClient } from "@/lib/supabase/server";
import { generateFinancialDocumentPdf } from "@/modules/treasurer/pdf";
import { financialDocumentCategories } from "@/modules/treasurer/types";

const uuid = z.string().uuid();
const documentType = z.enum(["invoice", "receipt", "sponsorship", "financial_report"]);
const base = z.object({ workspaceId: uuid, mandateId: uuid });
const formSchema = base.extend({
  financialDocumentId: uuid,
  type: documentType,
  title: z.string().trim().max(200),
  documentDate: z.string().date().or(z.literal("")),
  eventId: z.string().uuid().or(z.literal("")),
  counterparty: z.string().trim().max(300),
  referenceNumber: z.string().trim().max(100),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/),
  amount: z.string().trim().regex(/^(?:\d{1,11}(?:\.\d{1,3})?)?$/),
  details: z.string().max(50000),
});

async function treasurerAccess(workspaceId: string, mandateId: string) {
  const officer = await getAuthorizedOfficer();
  if (!officer || officer.role !== "TREASURER") return null;
  const workspace = await getAuthorizedWorkspace(workspaceId, officer);
  if (!workspace || workspace.type !== "TREASURER" || workspace.unitId !== officer.unitId) return null;
  const supabase = await createClient();
  const { data: mandate } = await supabase.from("mandates").select("status").eq("id", mandateId).maybeSingle();
  return mandate?.status === "active" ? { officer, supabase, workspace } : null;
}

export async function createFinancialDocumentAction(formData: FormData) {
  const parsed = base.extend({ type: documentType }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return;
  const access = await treasurerAccess(parsed.data.workspaceId, parsed.data.mandateId);
  if (!access) return;
  const { data, error } = await access.supabase.from("financial_documents").insert({ mandate_id: parsed.data.mandateId, workspace_id: parsed.data.workspaceId, document_type: parsed.data.type, created_by: access.officer.id, updated_by: access.officer.id }).select("id").single();
  if (error || !data) return;
  redirect(`/workspace/${parsed.data.workspaceId}/treasurer/${data.id}?mandate=${parsed.data.mandateId}`);
}

async function save(formData: FormData) {
  const parsed = formSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return null;
  const access = await treasurerAccess(parsed.data.workspaceId, parsed.data.mandateId);
  if (!access) return null;
  const values = { title: parsed.data.title, document_date: parsed.data.documentDate || null, event_id: parsed.data.eventId || null, counterparty: parsed.data.counterparty, reference_number: parsed.data.referenceNumber, currency: parsed.data.currency, amount: parsed.data.amount || null, details: parsed.data.details, updated_by: access.officer.id };
  const { data, error } = await access.supabase.from("financial_documents").update(values).eq("id", parsed.data.financialDocumentId).eq("document_type", parsed.data.type).eq("status", "draft").select("id").maybeSingle();
  return error || !data ? null : { ...access, ...parsed.data };
}

export async function saveFinancialDocumentAction(formData: FormData) {
  const saved = await save(formData);
  if (!saved) return;
  revalidatePath(`/workspace/${saved.workspaceId}/treasurer/${saved.financialDocumentId}`);
  redirect(`/workspace/${saved.workspaceId}/treasurer/${saved.financialDocumentId}?mandate=${saved.mandateId}&saved=1`);
}

export async function finalizeFinancialDocumentAction(formData: FormData) {
  const saved = await save(formData);
  if (!saved || !saved.title || !saved.documentDate) return;
  let eventName = "No event reference";
  if (saved.eventId) {
    const { data: event } = await saved.supabase.from("events").select("name,event_date").eq("id", saved.eventId).eq("mandate_id", saved.mandateId).maybeSingle();
    if (!event) return;
    eventName = `${event.name} (${event.event_date})`;
  }
  const bytes = await generateFinancialDocumentPdf({ type: saved.type, title: saved.title, documentDate: saved.documentDate, eventName, counterparty: saved.counterparty, referenceNumber: saved.referenceNumber, currency: saved.currency, amount: saved.amount, details: saved.details, unitCode: saved.officer.unitCode });
  const categoryName = financialDocumentCategories[saved.type];
  const { data: category } = await saved.supabase.from("document_categories").select("id").eq("workspace_id", saved.workspaceId).eq("mandate_id", saved.mandateId).eq("name", categoryName).maybeSingle();
  if (!category) return;
  const slug = saved.title.replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-|-$/g, "") || saved.type;
  const filename = `${saved.documentDate}-${slug}.pdf`;
  const { data: document, error: documentError } = await saved.supabase.from("documents").insert({ mandate_id: saved.mandateId, workspace_id: saved.workspaceId, category_id: category.id, name: saved.title, created_by: saved.officer.id }).select("id").single();
  if (documentError || !document) return;
  const versionId = crypto.randomUUID();
  const path = `${saved.mandateId}/${saved.workspaceId}/${document.id}/${versionId}/${filename}`;
  const { error: versionError } = await saved.supabase.from("document_versions").insert({ id: versionId, document_id: document.id, version_number: 1, storage_path: path, original_filename: filename, mime_type: "application/pdf", size_bytes: bytes.length, uploaded_by: saved.officer.id });
  if (versionError) return;
  const { error: uploadError } = await saved.supabase.storage.from("documents").upload(path, bytes, { contentType: "application/pdf", upsert: false });
  if (uploadError) { await saved.supabase.from("document_versions").update({ status: "failed" }).eq("id", versionId); return; }
  const { error: readyError } = await saved.supabase.from("document_versions").update({ status: "ready" }).eq("id", versionId).eq("status", "pending");
  if (readyError) return;
  const { error: currentError } = await saved.supabase.from("documents").update({ current_version_id: versionId }).eq("id", document.id);
  if (currentError) return;
  const { error: finalError } = await saved.supabase.from("financial_documents").update({ status: "finalized", document_id: document.id, finalized_at: new Date().toISOString(), updated_by: saved.officer.id }).eq("id", saved.financialDocumentId).eq("status", "draft");
  if (finalError) return;
  revalidatePath(`/workspace/${saved.workspaceId}/documents`);
  revalidatePath(`/workspace/${saved.workspaceId}/treasurer`);
  redirect(`/workspace/${saved.workspaceId}/treasurer?mandate=${saved.mandateId}&finalized=1`);
}
