"use client";

import { FileUp, Pencil, Plus, X } from "lucide-react";
import {
  useActionState,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import {
  addMemberAction,
  importMembersAction,
  updateMemberAction,
} from "@/modules/hr/actions";
import {
  normalizeMemberName,
  parseMemberCsv,
  type CsvMemberRecord,
} from "@/modules/hr/csv";
import {
  initialMemberActionState,
  type MemberIdentity,
  type MemberRosterRow,
} from "@/modules/hr/types";

function MemberDialog({
  children,
  description,
  title,
  trigger,
}: {
  children: (close: () => void) => ReactNode;
  description: string;
  title: string;
  trigger: (open: () => void) => ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const open = () => setIsOpen(true);
  const close = () => setIsOpen(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) dialog.showModal();
    if (!isOpen && dialog.open) dialog.close();
  }, [isOpen]);

  return (
    <>
      {trigger(open)}
      <dialog
        ref={dialogRef}
        className="m-auto w-[min(94vw,38rem)] rounded-3xl border border-white/10 bg-[#101011]/98 p-0 text-zinc-100 shadow-2xl shadow-black/70 backdrop:bg-black/75 backdrop:backdrop-blur-sm"
        onClose={close}
        onClick={(event) => {
          if (event.target === event.currentTarget) close();
        }}
      >
        <div className="p-6 sm:p-8">
          <div className="flex items-start justify-between gap-5">
            <div>
              <h2 className="text-xl font-semibold tracking-tight text-white">{title}</h2>
              <p className="mt-2 text-sm leading-6 text-zinc-400">{description}</p>
            </div>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label="Close dialog"
              className="rounded-full text-zinc-400 hover:bg-white/[0.06] hover:text-white"
              onClick={close}
            >
              <X aria-hidden="true" />
            </Button>
          </div>
          <div className="mt-7">{children(close)}</div>
        </div>
      </dialog>
    </>
  );
}

function ActionMessage({ state }: { state: typeof initialMemberActionState }) {
  if (state.status === "idle") return null;

  return (
    <p
      role="status"
      className={
        state.status === "success"
          ? "rounded-xl border border-emerald-300/15 bg-emerald-300/[0.06] px-4 py-3 text-sm text-emerald-100"
          : "rounded-xl border border-red-300/15 bg-red-300/[0.06] px-4 py-3 text-sm text-red-100"
      }
    >
      {state.message}
    </p>
  );
}

export function AddMemberDialog({
  mandateId,
  workspaceId,
}: {
  mandateId: string;
  workspaceId: string;
}) {
  const [state, action, pending] = useActionState(
    addMemberAction,
    initialMemberActionState,
  );

  return (
    <MemberDialog
      title="Add member"
      description="Create or reuse an IEEE member identity and register it in the active mandate."
      trigger={(open) => (
        <Button type="button" onClick={open} className="h-10 rounded-xl bg-zinc-100 px-4 text-zinc-950 hover:bg-white">
          <Plus aria-hidden="true" />
          Add member
        </Button>
      )}
    >
      {(close) => (
        <form action={action} className="space-y-5">
          <input type="hidden" name="workspaceId" value={workspaceId} />
          <input type="hidden" name="mandateId" value={mandateId} />
          <FormField
            id="add-full-name"
            name="fullName"
            label="Full name"
            autoComplete="name"
            maxLength={200}
            required
          />
          <FormField
            id="add-ieee-id"
            name="ieeeId"
            label="IEEE ID"
            maxLength={64}
            required
            hint="Stored as text; leading zeros are preserved."
          />
          <ActionMessage state={state} />
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="ghost" onClick={close}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={pending}
              className="bg-zinc-100 text-zinc-950 hover:bg-white"
            >
              {pending ? "Saving…" : "Add member"}
            </Button>
          </div>
        </form>
      )}
    </MemberDialog>
  );
}

export function EditMemberDialog({
  mandateId,
  member,
  workspaceId,
}: {
  mandateId: string;
  member: MemberRosterRow;
  workspaceId: string;
}) {
  const [state, action, pending] = useActionState(
    updateMemberAction,
    initialMemberActionState,
  );

  return (
    <MemberDialog
      title="Edit member"
      description="Update the durable member identity used across mandates."
      trigger={(open) => (
        <Button
          type="button"
          onClick={open}
          size="icon-sm"
          variant="ghost"
          aria-label={`Edit ${member.fullName}`}
          className="text-zinc-500 hover:bg-white/[0.05] hover:text-white"
        >
          <Pencil aria-hidden="true" />
        </Button>
      )}
    >
      {(close) => (
        <form action={action} className="space-y-5">
          <input type="hidden" name="workspaceId" value={workspaceId} />
          <input type="hidden" name="mandateId" value={mandateId} />
          <input type="hidden" name="memberId" value={member.id} />
          <FormField
            id={`edit-full-name-${member.id}`}
            name="fullName"
            label="Full name"
            defaultValue={member.fullName}
            maxLength={200}
            required
          />
          <FormField
            id={`edit-ieee-id-${member.id}`}
            name="ieeeId"
            label="IEEE ID"
            defaultValue={member.ieeeId}
            maxLength={64}
            required
            hint="Stored as text; leading zeros are preserved."
          />
          <ActionMessage state={state} />
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="ghost" onClick={close}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={pending}
              className="bg-zinc-100 text-zinc-950 hover:bg-white"
            >
              {pending ? "Saving…" : "Save changes"}
            </Button>
          </div>
        </form>
      )}
    </MemberDialog>
  );
}

type PreviewRecord = CsvMemberRecord & {
  detail: string;
  status: "ready" | "duplicate" | "invalid";
};

export function ImportMembersDialog({
  knownMembers,
  mandateId,
  roster,
  workspaceId,
}: {
  knownMembers: MemberIdentity[];
  mandateId: string;
  roster: MemberRosterRow[];
  workspaceId: string;
}) {
  const [csvText, setCsvText] = useState("");
  const [state, action, pending] = useActionState(
    importMembersAction,
    initialMemberActionState,
  );
  const preview = useMemo(() => {
    if (!csvText) return { issues: [], rows: [] as PreviewRecord[] };

    const parsed = parseMemberCsv(csvText);
    const knownById = new Map(knownMembers.map((member) => [member.ieeeId, member]));
    const registeredIds = new Set(roster.map((member) => member.ieeeId));
    const rows = parsed.records.map((record): PreviewRecord => {
      const existing = knownById.get(record.ieeeId);

      if (registeredIds.has(record.ieeeId)) {
        return { ...record, detail: "Already registered", status: "duplicate" };
      }

      if (
        existing &&
        normalizeMemberName(existing.fullName) !== normalizeMemberName(record.fullName)
      ) {
        return { ...record, detail: "IEEE ID belongs to another name", status: "invalid" };
      }

      return {
        ...record,
        detail: existing ? "Reuse existing identity" : "New identity",
        status: "ready",
      };
    });

    return { issues: parsed.issues, rows };
  }, [csvText, knownMembers, roster]);
  const readyCount = preview.rows.filter((row) => row.status === "ready").length;

  return (
    <MemberDialog
      title="Import members"
      description="Preview full_name,ieee_id records before registering valid members."
      trigger={(open) => (
        <Button
          type="button"
          onClick={open}
          variant="outline"
          className="h-10 rounded-xl border-white/10 bg-white/[0.03] px-4 text-zinc-300 hover:bg-white/[0.06] hover:text-white"
        >
          <FileUp aria-hidden="true" />
          Import CSV
        </Button>
      )}
    >
      {() => (
        <form action={action} className="space-y-5">
          <input type="hidden" name="workspaceId" value={workspaceId} />
          <input type="hidden" name="mandateId" value={mandateId} />
          <input type="hidden" name="csvText" value={csvText} />
          <label className="block rounded-2xl border border-dashed border-white/10 bg-black/20 p-5 text-center transition hover:border-white/20">
            <span className="text-sm font-medium text-zinc-300">Choose a CSV file</span>
            <span className="mt-1 block text-xs text-zinc-600">full_name,ieee_id · maximum 1 MB</span>
            <input
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              onChange={async (event) => {
                const file = event.target.files?.[0];
                if (!file || file.size > 1_000_000) {
                  setCsvText("");
                  return;
                }
                setCsvText(await file.text());
              }}
            />
          </label>

          {csvText ? (
            <div className="max-h-72 overflow-auto rounded-2xl border border-white/[0.08]">
              <table className="w-full min-w-[30rem] text-left text-sm">
                <thead className="sticky top-0 bg-[#151516] text-xs uppercase tracking-[0.12em] text-zinc-500">
                  <tr>
                    <th className="px-4 py-3">Line</th>
                    <th className="px-4 py-3">Full name</th>
                    <th className="px-4 py-3">IEEE ID</th>
                    <th className="px-4 py-3">Preview</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.rows.map((row) => (
                    <tr key={`${row.line}-${row.ieeeId}`} className="border-t border-white/[0.06]">
                      <td className="px-4 py-3 text-zinc-600">{row.line}</td>
                      <td className="px-4 py-3 text-zinc-300">{row.fullName}</td>
                      <td className="px-4 py-3 font-mono text-zinc-300">{row.ieeeId}</td>
                      <td className="px-4 py-3 text-xs text-zinc-500">{row.detail}</td>
                    </tr>
                  ))}
                  {preview.issues.map((issue) => (
                    <tr key={`issue-${issue.line}-${issue.message}`} className="border-t border-white/[0.06]">
                      <td className="px-4 py-3 text-red-200">{issue.line}</td>
                      <td colSpan={3} className="px-4 py-3 text-sm text-red-200">
                        {issue.message}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}

          <ActionMessage state={state} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-zinc-600">
              {csvText ? `${readyCount} ready to import` : "No file selected"}
            </p>
            <Button
              type="submit"
              disabled={pending || readyCount === 0}
              className="bg-zinc-100 text-zinc-950 hover:bg-white"
            >
              {pending ? "Importing…" : "Import valid records"}
            </Button>
          </div>
        </form>
      )}
    </MemberDialog>
  );
}
