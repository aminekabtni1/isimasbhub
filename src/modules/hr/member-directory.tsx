import { Archive, Award, CalendarDays, Download, Eye, Search, UsersRound } from "lucide-react";
import Link from "next/link";

import { DataTable, Table, TableCell, TableHead } from "@/components/ui/data-table";
import { GlassCard } from "@/components/ui/glass-card";
import { AccessIndicator } from "@/components/workspace/access-indicator";
import { EmptyState } from "@/components/workspace/empty-state";
import {
  AddMemberDialog,
  EditMemberDialog,
  ImportMembersDialog,
} from "@/modules/hr/member-actions";
import type { MemberIdentity, MemberRosterRow } from "@/modules/hr/types";

export function MemberDirectory({
  canManage,
  isArchived,
  knownMembers,
  mandateId,
  mandateName,
  roster,
  total,
  page,
  pageSize,
  searchQuery,
  workspaceId,
}: {
  canManage: boolean;
  isArchived: boolean;
  knownMembers: MemberIdentity[];
  mandateId: string;
  mandateName: string;
  roster: MemberRosterRow[];
  total: number;
  page: number;
  pageSize: number;
  searchQuery: string;
  workspaceId: string;
}) {
  const writable = canManage && !isArchived;

  return (
    <div className="mx-auto max-w-[90rem] px-4 py-8 sm:px-6 sm:py-10 lg:px-8 lg:py-12">
      <section className="rounded-3xl border border-white/[0.08] bg-gradient-to-br from-white/[0.055] via-white/[0.025] to-transparent p-6 shadow-2xl shadow-black/30 backdrop-blur-xl sm:p-8 lg:p-10">
        <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
          <div className="max-w-3xl">
            <div className="mb-6 flex size-12 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.055]">
              <UsersRound className="size-5 text-zinc-300" aria-hidden="true" />
            </div>
            <p className="text-xs font-medium uppercase tracking-[0.2em] text-zinc-500">
              HR · Member management · {mandateName}
            </p>
            <h1 className="mt-4 text-3xl font-semibold tracking-[-0.035em] text-white sm:text-4xl lg:text-5xl">
              Member directory
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-7 text-zinc-400">
              Maintain durable IEEE member identities and mandate registrations.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {!canManage ? <AccessIndicator kind="read-only" /> : null}
            {isArchived ? <AccessIndicator kind="archived" /> : null}
            <a href={`/workspace/${workspaceId}/events?mandate=${encodeURIComponent(mandateId)}`} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-4 text-sm font-medium text-zinc-300 transition hover:bg-white/[0.06] hover:text-white">
              <CalendarDays className="size-4" aria-hidden="true" />Events
            </a>
            <a href={`/workspace/${workspaceId}/scores?mandate=${encodeURIComponent(mandateId)}`} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-4 text-sm font-medium text-zinc-300 transition hover:bg-white/[0.06] hover:text-white">
              <Award className="size-4" aria-hidden="true" />Scores
            </a>
            <a href={`/workspace/${workspaceId}/documents?mandate=${encodeURIComponent(mandateId)}`} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-4 text-sm font-medium text-zinc-300 transition hover:bg-white/[0.06] hover:text-white">
              <Archive className="size-4" aria-hidden="true" />Documents
            </a>
            {writable ? (
              <>
                <ImportMembersDialog
                  knownMembers={knownMembers}
                  mandateId={mandateId}
                  roster={roster}
                  workspaceId={workspaceId}
                />
                <AddMemberDialog mandateId={mandateId} workspaceId={workspaceId} />
              </>
            ) : null}
            <a
              href={`/workspace/${workspaceId}/members/export?mandate=${encodeURIComponent(mandateId)}`}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-4 text-sm font-medium text-zinc-300 transition hover:bg-white/[0.06] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/15"
            >
              <Download className="size-4" aria-hidden="true" />
              Export CSV
            </a>
          </div>
        </div>
      </section>

      <GlassCard className="mt-6 p-5 sm:p-6">
        <div className="flex flex-col gap-4 border-b border-white/[0.07] pb-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-zinc-100">
              {mandateName} roster
            </h2>
            <p className="mt-1 text-sm text-zinc-500">
              {total} matching registered member{total === 1 ? "" : "s"}
            </p>
          </div>
          <form method="get" className="relative w-full sm:w-80">
            <input type="hidden" name="mandate" value={mandateId} />
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-zinc-600"
              aria-hidden="true"
            />
            <input
              type="search"
              name="q"
              defaultValue={searchQuery}
              placeholder="Search name or IEEE ID"
              aria-label="Search members"
              className="h-11 w-full rounded-xl border border-white/10 bg-black/20 pl-10 pr-4 text-sm text-white outline-none transition placeholder:text-zinc-600 focus:border-white/20 focus:ring-2 focus:ring-white/[0.06]"
            />
          </form>
        </div>

        {roster.length > 0 ? (
          <DataTable className="mt-5 overflow-x-auto">
            <Table className="min-w-[42rem]">
              <thead>
                <tr>
                  <TableHead>Full name</TableHead>
                  <TableHead>IEEE ID</TableHead>
                  <TableHead>Registered</TableHead>
                  <TableHead className="w-16 text-right">Access</TableHead>
                </tr>
              </thead>
              <tbody>
                {roster.map((member) => (
                  <tr key={member.registrationId} className="last:[&_td]:border-b-0">
                    <TableCell className="font-medium text-zinc-200">{member.fullName}</TableCell>
                    <TableCell className="font-mono text-zinc-300">{member.ieeeId}</TableCell>
                    <TableCell>
                      {new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" }).format(
                        new Date(member.registeredAt),
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      {writable ? (
                        <EditMemberDialog
                          mandateId={mandateId}
                          member={member}
                          workspaceId={workspaceId}
                        />
                      ) : (
                        <Eye className="ml-auto size-4 text-zinc-600" aria-label="Read-only" />
                      )}
                    </TableCell>
                  </tr>
                ))}
              </tbody>
            </Table>
          </DataTable>
        ) : (
          <div className="mt-5">
            <EmptyState
              title={searchQuery ? "No matching members" : "No registered members"}
              description={
                searchQuery
                  ? "Try another name or IEEE ID."
                  : isArchived
                    ? "This archived mandate has no member registrations."
                    : "Add members manually or import the required CSV format."
              }
            />
          </div>
        )}
        {total > pageSize ? (
          <nav className="mt-5 flex items-center justify-between border-t border-white/[0.07] pt-4" aria-label="Member directory pages">
            <span className="text-xs text-zinc-500">Page {page} of {Math.ceil(total / pageSize)}</span>
            <div className="flex gap-2">
              {page > 1 ? <Link className="rounded-lg border border-white/10 px-3 py-2 text-sm text-zinc-300" href={`?mandate=${encodeURIComponent(mandateId)}&q=${encodeURIComponent(searchQuery)}&page=${page - 1}`}>Previous</Link> : null}
              {page * pageSize < total ? <Link className="rounded-lg border border-white/10 px-3 py-2 text-sm text-zinc-300" href={`?mandate=${encodeURIComponent(mandateId)}&q=${encodeURIComponent(searchQuery)}&page=${page + 1}`}>Next</Link> : null}
            </div>
          </nav>
        ) : null}
      </GlassCard>
    </div>
  );
}
