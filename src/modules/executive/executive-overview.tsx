import { Archive, CalendarDays, FileText, FolderArchive, Landmark, Trophy, Users } from "lucide-react";
import type React from "react";

import { GlassCard } from "@/components/ui/glass-card";
import { AccessIndicator } from "@/components/workspace/access-indicator";
import type { AuthorizedWorkspace, MandateSummary } from "@/lib/auth/authorization";

const linkClass="group flex items-center justify-between gap-4 rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4 transition hover:border-white/15 hover:bg-white/[0.055]";
const unitOrder=["SB","CS","CIS","RAS","WIE"];
function unitOf(workspace:AuthorizedWorkspace){return workspace.name.split(" ")[0]??"";}
function ordered(workspaces:AuthorizedWorkspace[],type:AuthorizedWorkspace["type"]){return workspaces.filter(item=>item.type===type).sort((a,b)=>unitOrder.indexOf(unitOf(a))-unitOrder.indexOf(unitOf(b)));}
function WorkspaceLink({href,title,description,icon}:{href:string;title:string;description:string;icon:React.ReactNode}){return <a className={linkClass} href={href}><span className="flex min-w-0 items-center gap-3"><span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-white/10 text-zinc-400">{icon}</span><span className="min-w-0"><span className="block truncate text-sm font-medium text-zinc-100">{title}</span><span className="mt-1 block text-xs text-zinc-500">{description}</span></span></span><span className="text-zinc-600 transition group-hover:translate-x-0.5 group-hover:text-zinc-300">→</span></a>}

export function ExecutiveOverview({workspace,workspaces,mandate,handoverCategoryId}:{workspace:AuthorizedWorkspace;workspaces:AuthorizedWorkspace[];mandate:MandateSummary;handoverCategoryId:string|null}){
  const hr=workspaces.find(item=>item.type==="HR");
  const secretaries=ordered(workspaces,"SECRETARY");
  const treasurers=ordered(workspaces,"TREASURER");
  const funding=ordered(workspaces,"FUNDING");
  const mandateQuery=`mandate=${mandate.id}`;
  return <div className="mx-auto max-w-[90rem] px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
    <section className="rounded-3xl border border-white/[0.08] bg-gradient-to-br from-white/[0.055] via-white/[0.025] to-transparent p-6 shadow-2xl shadow-black/30 sm:p-8 lg:p-10"><div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end"><div><p className="text-xs uppercase tracking-[0.2em] text-zinc-500">Executive · {mandate.name}</p><h1 className="mt-4 text-3xl font-semibold tracking-[-0.035em] text-white sm:text-4xl">Chair and Vice Chair workspace</h1><p className="mt-3 max-w-2xl text-zinc-400">Centralized access to branch operations and archives, with management limited to Executive documents.</p></div><div className="flex gap-2">{mandate.status==="archived"?<AccessIndicator kind="archived"/>:<AccessIndicator kind="protected"/>}</div></div></section>

    {hr?<section className="mt-7"><h2 className="mb-4 text-sm font-medium uppercase tracking-[0.18em] text-zinc-500">Human Resources</h2><div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4"><WorkspaceLink href={`/workspace/${hr.id}?${mandateQuery}`} title="Member directory" description="Mandate roster and CSV export" icon={<Users className="size-4"/>}/><WorkspaceLink href={`/workspace/${hr.id}/events?${mandateQuery}`} title="Events and attendance" description="Events, submissions and attendance exports" icon={<CalendarDays className="size-4"/>}/><WorkspaceLink href={`/workspace/${hr.id}/scores?${mandateQuery}&period=month-${new Date().getUTCMonth()+1}`} title="Monthly rankings" description="Monthly contribution leaderboard" icon={<Trophy className="size-4"/>}/><WorkspaceLink href={`/workspace/${hr.id}/scores?${mandateQuery}&period=annual`} title="Quarterly and annual rankings" description="Calendar quarters and mandate totals" icon={<Trophy className="size-4"/>}/></div></section>:null}

    <div className="mt-7 grid gap-7 xl:grid-cols-2"><section><h2 className="mb-4 text-sm font-medium uppercase tracking-[0.18em] text-zinc-500">Secretary archives</h2><div className="space-y-3">{secretaries.map(item=><WorkspaceLink key={item.id} href={`/workspace/${item.id}/secretary?${mandateQuery}`} title={item.name} description="Meeting PVs and Secretary archive" icon={<FileText className="size-4"/>}/>)}</div></section><section><h2 className="mb-4 text-sm font-medium uppercase tracking-[0.18em] text-zinc-500">Treasurer archives</h2><div className="space-y-3">{treasurers.map(item=><WorkspaceLink key={item.id} href={`/workspace/${item.id}/treasurer?${mandateQuery}`} title={item.name} description="Financial documents and archive" icon={<Landmark className="size-4"/>}/>)}</div></section></div>

    <section className="mt-7"><h2 className="mb-4 text-sm font-medium uppercase tracking-[0.18em] text-zinc-500">Event Funding</h2><div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">{funding.map(item=><WorkspaceLink key={item.id} href={`/workspace/${item.id}/documents?${mandateQuery}`} title={item.name} description="Shared unit funding files" icon={<FolderArchive className="size-4"/>}/>)}</div></section>

    <section className="mt-7"><h2 className="mb-4 text-sm font-medium uppercase tracking-[0.18em] text-zinc-500">Executive archive</h2><GlassCard className="grid gap-3 p-5 md:grid-cols-2"><WorkspaceLink href={`/workspace/${workspace.id}/documents?${mandateQuery}`} title="Executive documents" description="Manage active-mandate leadership files" icon={<Archive className="size-4"/>}/><WorkspaceLink href={`/workspace/${workspace.id}/documents?${mandateQuery}${handoverCategoryId?`&category=${handoverCategoryId}`:""}`} title="Executive handover" description="Leadership continuity and handover files" icon={<FolderArchive className="size-4"/>}/></GlassCard></section>
  </div>;
}
