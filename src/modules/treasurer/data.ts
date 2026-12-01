import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { FinancialDocument } from "@/modules/treasurer/types";

const fields = "id,document_type,title,document_date,event_id,counterparty,reference_number,currency,amount,details,status,document_id,created_at,updated_at,finalized_at";
function map(row: Record<string, string | null>): FinancialDocument { return { id: row.id ?? "", type: row.document_type as FinancialDocument["type"], title: row.title ?? "", documentDate: row.document_date, eventId: row.event_id, counterparty: row.counterparty ?? "", referenceNumber: row.reference_number ?? "", currency: row.currency ?? "TND", amount: row.amount, details: row.details ?? "", status: row.status as FinancialDocument["status"], documentId: row.document_id, createdAt: row.created_at ?? "", updatedAt: row.updated_at ?? "", finalizedAt: row.finalized_at }; }

export async function getFinancialDocuments(workspaceId: string, mandateId: string) { const supabase = await createClient(); const { data } = await supabase.from("financial_documents").select(fields).eq("workspace_id", workspaceId).eq("mandate_id", mandateId).order("document_date", { ascending: false, nullsFirst: true }).order("updated_at", { ascending: false }); return ((data ?? []) as Record<string, string | null>[]).map(map); }
export async function getFinancialDocument(id: string, workspaceId: string, mandateId: string) { const supabase = await createClient(); const { data } = await supabase.from("financial_documents").select(fields).eq("id", id).eq("workspace_id", workspaceId).eq("mandate_id", mandateId).maybeSingle(); return data ? map(data as Record<string, string | null>) : null; }
export async function getTreasurerCategoryIds(workspaceId: string, mandateId: string) { const supabase = await createClient(); const { data } = await supabase.from("document_categories").select("id,name").eq("workspace_id", workspaceId).eq("mandate_id", mandateId); return Object.fromEntries((data ?? []).map((item) => [item.name, item.id])) as Record<string, string>; }
export async function getReferenceEvents(mandateId: string) { const supabase = await createClient(); const { data } = await supabase.from("events").select("id,name,event_date").eq("mandate_id", mandateId).is("deleted_at", null).order("event_date", { ascending: false }); return data ?? []; }
