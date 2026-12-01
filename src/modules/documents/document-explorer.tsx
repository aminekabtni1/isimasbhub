"use client";

import { useState } from "react";
import Link from "next/link";
import { ArchiveRestore, CalendarDays, Download, Eye, FileClock, FileUp, Folder, FolderPlus, Pencil, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { GlassCard } from "@/components/ui/glass-card";
import { GlassDialog } from "@/components/ui/glass-dialog";
import { FormField } from "@/components/ui/form-field";
import { createCategoryAction, mutateDocumentAction } from "@/modules/documents/actions";
import type { ArchiveDocument, DocumentCategory, DocumentVersion, FundingEventOption } from "@/modules/documents/types";

const button = "inline-flex h-9 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 text-sm text-zinc-300 transition hover:bg-white/[0.07]";
const formatDate = (value:string) => new Intl.DateTimeFormat("en-GB", { dateStyle:"medium" }).format(new Date(value));
type Props={categories:DocumentCategory[];documents:ArchiveDocument[];mandateId:string;workspaceId:string;workspaceType:string;canManage:boolean;isArchived:boolean;selectedCategory?:string;events:FundingEventOption[]};

function VersionHistory({documentId,workspaceId,latest}:{documentId:string;workspaceId:string;latest:number}){
  const[versions,setVersions]=useState<DocumentVersion[]|null>(null);const[loading,setLoading]=useState(false);const[error,setError]=useState("");
  async function load(){if(versions||loading)return;setLoading(true);setError("");try{const response=await fetch(`/api/documents/${documentId}/versions?workspaceId=${workspaceId}`);const payload=await response.json();if(!response.ok)throw new Error();setVersions(payload.versions??[]);}catch{setError("Version history is unavailable.");}finally{setLoading(false);}}
  return <details className="mt-4 border-t border-white/[0.07] pt-3" onToggle={event=>{if(event.currentTarget.open)void load();}}><summary className="cursor-pointer text-xs text-zinc-500">Version history · latest v{latest}</summary>{loading?<p className="mt-2 text-xs text-zinc-600">Loading versions…</p>:null}{error?<p className="mt-2 text-xs text-red-300">{error}</p>:null}{versions?.map(version=><p key={version.id} className="mt-2 text-xs leading-5 text-zinc-500">v{version.versionNumber} · {version.originalFilename}<br/>Uploaded by {version.uploadedByUsername} on {formatDate(version.createdAt)}</p>)}</details>;
}

export function DocumentExplorer({categories,documents,mandateId,workspaceId,workspaceType,canManage,isArchived,selectedCategory,events}:Props){
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const isFunding=workspaceType==="FUNDING";
  async function upload(file:File,categoryId:string,document?:ArchiveDocument){
    setBusy(true);setMessage("");
    const r=await fetch("/api/documents/upload",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({workspaceId,mandateId,categoryId,documentId:document?.id,name:document?.name??file.name,filename:file.name,mimeType:file.type,size:file.size})});
    const prep=await r.json();
    if(!r.ok){setMessage(prep.error??"Upload failed");setBusy(false);return;}
    const s=createClient();
    const {error}=await s.storage.from("documents").uploadToSignedUrl(prep.path,prep.token,file,{contentType:file.type});
    if(error){setMessage("Direct upload failed");setBusy(false);return;}
    const finalize=await fetch("/api/documents/upload",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({workspaceId,mandateId,documentId:prep.documentId,versionId:prep.versionId})});
    if(!finalize.ok){setMessage("The upload could not be finalized");setBusy(false);return;}
    location.reload();
  }
  return <div className="space-y-6">
    <div className="flex gap-3 overflow-x-auto pb-1"><Link prefetch={false} className={button} href={`?mandate=${mandateId}`}><Folder className="size-4"/>All files</Link>{categories.map(c=><Link prefetch={false} key={c.id} className={`${button} ${selectedCategory===c.id?"border-white/25 bg-white/[0.08]":""}`} href={`?mandate=${mandateId}&category=${c.id}`}>{c.isEventFunding?<CalendarDays className="size-4"/>:<Folder className="size-4"/>}{c.name}</Link>)}</div>
    {canManage&&!isArchived?<div className="flex flex-wrap gap-3"><GlassDialog title={isFunding?"New event funding folder":"New category"} description={isFunding?"Create a shared folder for a funded event. Linking an HR event is optional.":"Add a folder to this mandate workspace."} trigger={<><FolderPlus/>{isFunding?"New event folder":"New category"}</>}><form action={createCategoryAction} className="space-y-4"><input type="hidden" name="workspaceId" value={workspaceId}/><input type="hidden" name="mandateId" value={mandateId}/><FormField id="category-name" name="name" label={isFunding?"Event or folder name":"Category name"} required/>{isFunding?<label className="block text-sm text-zinc-300">Existing HR event <span className="text-zinc-600">(optional)</span><select name="fundingEventId" className="mt-2 h-11 w-full rounded-xl border border-white/10 bg-zinc-950 px-3 text-zinc-200"><option value="">No linked HR event</option>{events.map(event=><option key={event.id} value={event.id}>{event.name} · {event.eventDate}</option>)}</select></label>:null}<button className={`${button} w-full justify-center`}>Create folder</button></form></GlassDialog><label className={button}><FileUp className="size-4"/>{busy?"Uploading…":"Upload file"}<input type="file" className="sr-only" disabled={busy} onChange={e=>{const f=e.target.files?.[0];const category=selectedCategory??categories[0]?.id;if(f&&category)void upload(f,category)}}/></label></div>:null}
    {message?<p className="text-sm text-red-300">{message}</p>:null}
    {documents.length?<div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{documents.map(d=>{const previewable=!!d.currentVersion&&(/^(application\/pdf|image\/|text\/)/.test(d.currentVersion.mimeType));return <GlassCard key={d.id} className="p-5"><div className="flex items-start justify-between"><div className="flex size-10 items-center justify-center rounded-xl border border-white/10"><FileClock className="size-4 text-zinc-400"/></div><span className="text-xs text-zinc-600">{d.currentVersion?`${(d.currentVersion.sizeBytes/1024).toFixed(1)} KB`:"Pending"}</span></div><h2 className="mt-5 truncate font-semibold text-zinc-100">{d.name}</h2><p className="mt-2 text-xs leading-5 text-zinc-500">Uploaded by {d.currentVersion?.uploadedByUsername??"—"}<br/>Created {formatDate(d.createdAt)} · Modified {formatDate(d.updatedAt)}<br/>{d.currentVersion?`Latest version v${d.currentVersion.versionNumber}`:"No file"} · {d.currentVersion?.mimeType??"No file"}</p><div className="mt-5 flex flex-wrap gap-2">{d.currentVersion?<>{previewable?<a className={button} href={`/workspace/${workspaceId}/documents/${d.id}/file`} target="_blank"><Eye className="size-4"/>Preview</a>:null}<a className={button} href={`/workspace/${workspaceId}/documents/${d.id}/file?download=1`}><Download className="size-4"/>Download</a></>:null}{canManage&&!isArchived?<><label className={button}><FileUp className="size-4"/>Replace<input type="file" className="sr-only" onChange={e=>{const f=e.target.files?.[0];if(f)void upload(f,d.categoryId,d)}}/></label><GlassDialog title="Rename document" description="Change the shared archive display name." trigger={<><Pencil/>Rename</>}><form action={mutateDocumentAction} className="space-y-4"><input type="hidden" name="workspaceId" value={workspaceId}/><input type="hidden" name="mandateId" value={mandateId}/><input type="hidden" name="documentId" value={d.id}/><input type="hidden" name="operation" value="rename"/><FormField id={`rename-${d.id}`} name="name" label="Document name" defaultValue={d.name} required/><button className={`${button} w-full justify-center`}>Save name</button></form></GlassDialog><form action={mutateDocumentAction}><input type="hidden" name="workspaceId" value={workspaceId}/><input type="hidden" name="mandateId" value={mandateId}/><input type="hidden" name="documentId" value={d.id}/><input type="hidden" name="operation" value={d.deletedAt?"restore":"delete"}/><button className={button}>{d.deletedAt?<><ArchiveRestore className="size-4"/>Restore</>:<><Trash2 className="size-4"/>Delete</>}</button></form></>:null}</div>{d.currentVersion?<VersionHistory documentId={d.id} workspaceId={workspaceId} latest={d.currentVersion.versionNumber}/>:null}</GlassCard>})}</div>:<GlassCard className="p-8 text-center text-zinc-500">No documents in this folder.</GlassCard>}
  </div>;
}
