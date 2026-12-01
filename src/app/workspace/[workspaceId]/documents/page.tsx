import { Archive, Search } from "lucide-react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { WorkspaceShell } from "@/components/workspace/workspace-shell";
import { AccessIndicator } from "@/components/workspace/access-indicator";
import { getAccessibleWorkspaces, getAuthorizedWorkspace, getMandates, requireAuthorizedOfficer } from "@/lib/auth/authorization";
import { createClient } from "@/lib/supabase/server";
import { DocumentExplorer } from "@/modules/documents/document-explorer";
import { getDocumentArchive } from "@/modules/documents/data";

export const instant=false;
export default async function DocumentsPage({params,searchParams}:{params:Promise<{workspaceId:string}>;searchParams:Promise<{mandate?:string;category?:string;q?:string;deleted?:string}>}){
  await connection();
  const officer=await requireAuthorizedOfficer();
  const {workspaceId}=await params;
  const workspace=await getAuthorizedWorkspace(workspaceId,officer);
  if(!workspace)notFound();
  const [workspaces,mandates]=await Promise.all([getAccessibleWorkspaces(officer),getMandates()]);
  const q=await searchParams;
  const mandate=mandates.find(m=>m.id===q.mandate)??mandates.find(m=>m.status==="active")??mandates[0];
  if(!mandate)notFound();
  const supabase=await createClient();
  const [archive,eventResult]=await Promise.all([
    getDocumentArchive(workspace.id,mandate.id,(q.q??"").slice(0,200),q.category,q.deleted==="1"),
    workspace.type==="FUNDING"?supabase.from("events").select("id,name,event_date").eq("mandate_id",mandate.id).eq("unit_id",workspace.unitId).order("event_date",{ascending:false}):Promise.resolve({data:[]}),
  ]);
  const events=(eventResult.data??[]).map(event=>({id:event.id,name:event.name,eventDate:event.event_date}));
  const canManage=officer.role!=="EXECUTIVE"||(workspace.type==="EXECUTIVE"&&workspace.unitId===officer.unitId);
  const isFunding=workspace.type==="FUNDING";
  return <WorkspaceShell currentWorkspaceId={workspace.id} mandates={mandates} officer={officer} selectedMandateId={mandate.id} workspaces={workspaces}><div className="mx-auto max-w-[90rem] px-4 py-8 sm:px-6 lg:px-8 lg:py-12"><section className="rounded-3xl border border-white/[0.08] bg-gradient-to-br from-white/[0.055] via-white/[0.025] to-transparent p-6 sm:p-8"><div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end"><div><div className="mb-5 flex size-12 items-center justify-center rounded-2xl border border-white/10"><Archive className="size-5 text-zinc-300"/></div><p className="text-xs uppercase tracking-[0.2em] text-zinc-500">{workspace.type} · Documents · {mandate.name}</p><h1 className="mt-4 text-3xl font-semibold text-white sm:text-4xl">{isFunding?"Event Funding":"Document archive"}</h1><p className="mt-3 text-zinc-400">{isFunding?"A shared archive for your unit’s Secretary and Treasurer.":"Private files, controlled versions and mandate handover records."}</p></div><div className="flex flex-wrap gap-3">{!canManage?<AccessIndicator kind="read-only"/>:null}{mandate.status==="archived"?<AccessIndicator kind="archived"/>:null}{workspace.type==="SECRETARY"?<a href={`/workspace/${workspace.id}/secretary?mandate=${mandate.id}`} className="inline-flex h-10 items-center rounded-xl border border-white/10 px-4 text-sm text-zinc-300">Meeting PVs</a>:null}{workspace.type==="TREASURER"?<a href={`/workspace/${workspace.id}/treasurer?mandate=${mandate.id}`} className="inline-flex h-10 items-center rounded-xl border border-white/10 px-4 text-sm text-zinc-300">Treasurer documents</a>:null}<form className="relative"><input type="hidden" name="mandate" value={mandate.id}/><Search className="absolute left-3 top-3 size-4 text-zinc-600"/><input name="q" defaultValue={q.q} placeholder="Search documents" className="h-10 rounded-xl border border-white/10 bg-black/20 pl-9 pr-3 text-sm text-white"/></form><a href={`?mandate=${mandate.id}&deleted=${q.deleted==="1"?"0":"1"}`} className="inline-flex h-10 items-center rounded-xl border border-white/10 px-4 text-sm text-zinc-300">{q.deleted==="1"?"Active files":"Deleted files"}</a></div></div></section><div className="mt-6"><DocumentExplorer categories={archive.categories} documents={archive.documents} mandateId={mandate.id} workspaceId={workspace.id} workspaceType={workspace.type} events={events} canManage={canManage} isArchived={mandate.status==="archived"} selectedCategory={q.category}/></div></div></WorkspaceShell>;
}
