"use client";

import { useActionState, useMemo, useState } from "react";
import { FileUp, Plus, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { GlassDialog } from "@/components/ui/glass-dialog";
import { awardPointsAction, correctPointsAction, importContributionsAction, saveScoringRuleAction } from "@/modules/hr/scoring-actions";
import { parseContributionCsv } from "@/modules/hr/scoring-csv";
import type { PointTransaction, ScoreMember, ScoringActionState, ScoringRule } from "@/modules/hr/scoring-types";

const initial: ScoringActionState = { status: "idle" };
const inputClass = "h-11 w-full rounded-xl border border-white/10 bg-black/20 px-3.5 text-sm text-white outline-none focus:border-white/25";
function Message({ state }: { state: ScoringActionState }) { return state.message ? <p className={`text-sm ${state.status === "error" ? "text-red-300" : "text-emerald-300"}`}>{state.message}</p> : null; }

export function ScoringRulesDialog({ mandateId, rules, workspaceId }: { mandateId: string; rules: ScoringRule[]; workspaceId: string }) {
  const [state, action, pending] = useActionState(saveScoringRuleAction, initial); const [selected, setSelected] = useState("");
  const rule = rules.find((item) => item.id === selected);
  return <GlassDialog title="Scoring rules" description="Create categories or change defaults. Existing awards retain their stored values." trigger={<><SlidersHorizontal />Rules</>}>
    <form action={action} className="space-y-4" key={`${selected}-${rule?.defaultPoints ?? "new"}`}>
      <input type="hidden" name="workspaceId" value={workspaceId}/><input type="hidden" name="mandateId" value={mandateId}/>
      <label className="block space-y-2 text-sm text-zinc-300">Category<select name="ruleId" value={selected} onChange={(event) => setSelected(event.target.value)} className={inputClass}><option value="">New category</option>{rules.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
      <FormField id="rule-name" name="name" label="Category name" defaultValue={rule?.name ?? ""} required />
      <FormField id="rule-points" name="points" label="Default points" type="number" min={-32768} max={32767} defaultValue={rule?.defaultPoints ?? 0} required />
      <Message state={state}/><Button disabled={pending} className="h-11 w-full bg-zinc-100 text-zinc-950">{pending ? "Saving…" : "Save rule"}</Button>
    </form>
  </GlassDialog>;
}

export function AwardPointsDialog({ mandateId, members, rules, workspaceId }: { mandateId: string; members: ScoreMember[]; rules: ScoringRule[]; workspaceId: string }) {
  const [state, action, pending] = useActionState(awardPointsAction, initial); const [ruleId, setRuleId] = useState(rules[0]?.id ?? ""); const rule = rules.find((item) => item.id === ruleId);
  return <GlassDialog title="Award points" description="Award one contribution to one or several registered members." trigger={<><Plus/>Award points</>}>
    <form action={action} className="space-y-4" key={ruleId}>
      <input type="hidden" name="workspaceId" value={workspaceId}/><input type="hidden" name="mandateId" value={mandateId}/>
      <label className="block space-y-2 text-sm text-zinc-300">Members<select name="memberIds" multiple required className={`${inputClass} h-36 py-2`}>{members.map((member) => <option key={member.id} value={member.id}>{member.fullName} · {member.ieeeId}</option>)}</select><span className="block text-xs text-zinc-500">Use Ctrl/Cmd to select multiple members.</span></label>
      <label className="block space-y-2 text-sm text-zinc-300">Category<select name="ruleId" value={ruleId} onChange={(event) => setRuleId(event.target.value)} className={inputClass}>{rules.filter((item) => item.isActive).map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
      <FormField id="award-points" name="points" label="Points" type="number" defaultValue={rule?.defaultPoints ?? 0} required />
      <FormField id="award-date" name="contributionDate" label="Contribution date" type="date" required />
      <FormField id="award-reason" name="reason" label="Reason" maxLength={500} required />
      <Message state={state}/><Button disabled={pending || !members.length || !rules.length} className="h-11 w-full bg-zinc-100 text-zinc-950">{pending ? "Awarding…" : "Award points"}</Button>
    </form>
  </GlassDialog>;
}

export function ImportContributionsDialog({ mandateId, members, rules, workspaceId }: { mandateId: string; members: ScoreMember[]; rules: ScoringRule[]; workspaceId: string }) {
  const [state, action, pending] = useActionState(importContributionsAction, initial); const [csvText, setCsvText] = useState(""); const preview = useMemo(() => csvText ? parseContributionCsv(csvText) : { records: [], issues: [] }, [csvText]);
  const matchedRecords = useMemo(() => preview.records.filter((record) => members.some((member) => member.ieeeId === record.ieeeId && member.fullName.trim().toLocaleLowerCase() === record.fullName.trim().toLocaleLowerCase()) && rules.some((rule) => rule.isActive && rule.name.toLocaleLowerCase() === record.category.toLocaleLowerCase())), [members, preview.records, rules]);
  return <GlassDialog title="Import contributions" description="Preview contribution rows before inserting them into the immutable ledger." trigger={<><FileUp/>Import CSV</>}>
    <form action={action} className="space-y-4"><input type="hidden" name="workspaceId" value={workspaceId}/><input type="hidden" name="mandateId" value={mandateId}/><input type="hidden" name="csvText" value={csvText}/>
      <label className="flex h-11 cursor-pointer items-center justify-center rounded-xl border border-dashed border-white/15 text-sm text-zinc-300">Choose contribution CSV<input type="file" accept=".csv,text/csv" className="sr-only" onChange={async (event) => setCsvText(event.target.files?.[0] ? await event.target.files[0].text() : "")}/></label>
      <p className="text-xs leading-5 text-zinc-500">full_name,ieee_id,category,points,contribution_date,reason,external_id. Points may be blank to use the category default.</p>
      {csvText ? <div className="rounded-xl border border-white/[0.07] bg-black/20 p-3 text-sm text-zinc-400">{matchedRecords.length} matched · {preview.records.length - matchedRecords.length} unknown member/category · {preview.issues.length} invalid or duplicate</div> : null}
      {preview.issues.slice(0,4).map((issue) => <p className="text-xs text-red-300" key={`${issue.line}-${issue.message}`}>Line {issue.line}: {issue.message}</p>)}
      <Message state={state}/><Button disabled={pending || !matchedRecords.length} className="h-11 w-full bg-zinc-100 text-zinc-950">{pending ? "Importing…" : "Import matched rows"}</Button>
    </form>
  </GlassDialog>;
}

export function CorrectPointsDialog({ mandateId, transaction, workspaceId }: { mandateId: string; transaction: PointTransaction; workspaceId: string }) {
  const [state, action, pending] = useActionState(correctPointsAction, initial);
  return <GlassDialog title="Correct points" description={`Record an adjustment to ${transaction.memberName}'s ${transaction.categoryName} entry.`} triggerClassName="h-8 px-2.5 text-xs" trigger="Correct">
    <form action={action} className="space-y-4"><input type="hidden" name="workspaceId" value={workspaceId}/><input type="hidden" name="mandateId" value={mandateId}/><input type="hidden" name="transactionId" value={transaction.id}/>
      <FormField id={`delta-${transaction.id}`} name="delta" label="Point adjustment" type="number" required hint="Use a negative value to reduce the balance."/><FormField id={`reason-${transaction.id}`} name="reason" label="Correction reason" minLength={3} maxLength={500} required />
      <Message state={state}/><Button disabled={pending} className="h-11 w-full bg-zinc-100 text-zinc-950">{pending ? "Recording…" : "Record correction"}</Button>
    </form>
  </GlassDialog>;
}
