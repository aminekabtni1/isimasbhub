import { connection } from "next/server";
import { notFound } from "next/navigation";
import { FilePlus2, FileText, FolderArchive, Landmark } from "lucide-react";

import { GlassCard } from "@/components/ui/glass-card";
import { AccessIndicator } from "@/components/workspace/access-indicator";
import { WorkspaceShell } from "@/components/workspace/workspace-shell";
import { getAccessibleWorkspaces, getAuthorizedWorkspace, getMandates, requireAuthorizedOfficer } from "@/lib/auth/authorization";
import { createFinancialDocumentAction } from "@/modules/treasurer/actions";
import { getFinancialDocuments, getTreasurerCategoryIds } from "@/modules/treasurer/data";
import { financialDocumentCategories, financialDocumentLabels, type FinancialDocumentType } from "@/modules/treasurer/types";

export const instant = false;
const types = Object.keys(financialDocumentLabels) as FinancialDocumentType[];

export default async function TreasurerPage({ params, searchParams }: { params: Promise<{ workspaceId: string }>; searchParams: Promise<{ mandate?: string; finalized?: string }> }) {
  await connection();
  const officer = await requireAuthorizedOfficer();
  const { workspaceId } = await params;
  const workspace = await getAuthorizedWorkspace(workspaceId, officer);
  if (!workspace || workspace.type !== "TREASURER") notFound();
  const [workspaces, mandates] = await Promise.all([getAccessibleWorkspaces(officer), getMandates()]);
  const query = await searchParams;
  const mandate = mandates.find((item) => item.id === query.mandate) ?? mandates.find((item) => item.status === "active") ?? mandates[0];
  if (!mandate) notFound();
  const [documents, categories] = await Promise.all([getFinancialDocuments(workspace.id, mandate.id), getTreasurerCategoryIds(workspace.id, mandate.id)]);
  const funding = workspaces.find((item) => item.type === "FUNDING" && item.unitId === workspace.unitId);
  const writable = officer.role === "TREASURER" && officer.unitId === workspace.unitId && mandate.status === "active";
  return <WorkspaceShell currentWorkspaceId={workspace.id} mandates={mandates} officer={officer} selectedMandateId={mandate.id} workspaces={workspaces}>
    <div className="mx-auto max-w-[90rem] px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
      <section className="rounded-3xl border border-white/[0.08] bg-gradient-to-br from-white/[0.055] via-white/[0.025] to-transparent p-6 sm:p-8"><div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end"><div><div className="mb-5 flex size-12 items-center justify-center rounded-2xl border border-white/10"><Landmark className="size-5 text-zinc-300" /></div><p className="text-xs uppercase tracking-[0.2em] text-zinc-500">{workspace.name} · {mandate.name}</p><h1 className="mt-4 text-3xl font-semibold text-white sm:text-4xl">Treasurer documents</h1><p className="mt-3 text-zinc-400">Prepare and archive financial documents without accounting or balance tracking.</p></div><div className="flex flex-wrap gap-3">{officer.role === "EXECUTIVE" ? <AccessIndicator kind="read-only" /> : null}{mandate.status === "archived" ? <AccessIndicator kind="archived" /> : null}<a className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/10 px-4 text-sm text-zinc-200" href={`/workspace/${workspace.id}/documents?mandate=${mandate.id}`}><FolderArchive className="size-4" />Document archive</a>{funding ? <a className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/10 px-4 text-sm text-zinc-200" href={`/workspace/${funding.id}/documents?mandate=${mandate.id}`}>Shared Funding</a> : null}</div></div></section>
      {query.finalized === "1" ? <p className="mt-5 rounded-xl border border-emerald-300/15 bg-emerald-300/[0.06] px-4 py-3 text-sm text-emerald-200">The document was finalized and archived as a PDF.</p> : null}
      {writable ? <section className="mt-6 rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5"><h2 className="font-semibold text-white">Create a document</h2><p className="mt-2 text-sm text-zinc-500">Supplier-issued invoices and receipts must be uploaded in their original form. Generated invoices are for ISIMA-issued documents only.</p><div className="mt-4 flex flex-wrap gap-3">{types.map((type) => <div key={type} className="flex overflow-hidden rounded-xl border border-white/10"><form action={createFinancialDocumentAction}><input type="hidden" name="workspaceId" value={workspace.id} /><input type="hidden" name="mandateId" value={mandate.id} /><input type="hidden" name="type" value={type} /><button className="inline-flex h-10 items-center gap-2 bg-white/[0.04] px-3 text-sm text-zinc-200"><FilePlus2 className="size-4" />{financialDocumentLabels[type]}</button></form>{categories[financialDocumentCategories[type]] ? <a className="inline-flex h-10 items-center border-l border-white/10 px-3 text-xs text-zinc-400" href={`/workspace/${workspace.id}/documents?mandate=${mandate.id}&category=${categories[financialDocumentCategories[type]]}`}>Upload</a> : null}</div>)}</div></section> : null}
      <div className="mt-7 grid gap-4 md:grid-cols-2 xl:grid-cols-3">{documents.length ? documents.map((item) => <GlassCard key={item.id} className="p-5"><div className="flex items-start justify-between"><div className="flex size-10 items-center justify-center rounded-xl border border-white/10"><FileText className="size-4 text-zinc-400" /></div><span className={`rounded-full border px-2.5 py-1 text-xs ${item.status === "finalized" ? "border-emerald-300/15 text-emerald-200" : "border-amber-200/15 text-amber-100"}`}>{item.status === "finalized" ? "Archived" : "Draft"}</span></div><p className="mt-5 text-xs uppercase tracking-[0.14em] text-zinc-500">{financialDocumentLabels[item.type]}</p><h2 className="mt-2 font-semibold text-white">{item.title || `Untitled ${financialDocumentLabels[item.type].toLowerCase()}`}</h2><p className="mt-2 text-sm text-zinc-500">{item.documentDate ?? "Date not set"}{item.amount ? ` · ${item.amount} ${item.currency}` : ""}</p><div className="mt-5 flex gap-2"><a className="inline-flex h-9 items-center rounded-xl border border-white/10 px-3 text-sm text-zinc-300" href={`/workspace/${workspace.id}/treasurer/${item.id}?mandate=${mandate.id}`}>{item.status === "draft" && writable ? "Continue draft" : "View document"}</a>{item.documentId ? <a className="inline-flex h-9 items-center rounded-xl border border-white/10 px-3 text-sm text-zinc-300" href={`/workspace/${workspace.id}/documents/${item.documentId}/file`} target="_blank">PDF</a> : null}</div></GlassCard>) : <GlassCard className="p-10 text-center text-zinc-500 md:col-span-2 xl:col-span-3">No generated Treasurer documents for this mandate.</GlassCard>}</div>
    </div>
  </WorkspaceShell>;
}
