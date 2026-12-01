import { Building2, Eye, Info, Layers3 } from "lucide-react";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { DataTable, Table, TableCell, TableHead } from "@/components/ui/data-table";
import { FormField } from "@/components/ui/form-field";
import { GlassCard } from "@/components/ui/glass-card";
import { GlassDialog } from "@/components/ui/glass-dialog";
import { AccessIndicator } from "@/components/workspace/access-indicator";
import { DocumentFolderCard } from "@/components/workspace/document-folder-card";
import { EmptyState } from "@/components/workspace/empty-state";
import { WorkspaceShell } from "@/components/workspace/workspace-shell";
import {
  getAccessibleWorkspaces,
  getAuthorizedWorkspace,
  getMandates,
  requireAuthorizedOfficer,
} from "@/lib/auth/authorization";
import { MemberDirectory } from "@/modules/hr/member-directory";
import { getKnownMembers, getMandateRoster } from "@/modules/hr/data";
import { ExecutiveOverview } from "@/modules/executive/executive-overview";
import { createClient } from "@/lib/supabase/server";
import { AdminOverview } from "@/modules/admin/admin-overview";
import { getAdministrationData } from "@/modules/admin/data";

export const instant = false;

async function AdministrationPanel({
  workspace,
  activeMandate,
  notice,
}: {
  workspace: Parameters<typeof AdminOverview>[0]["workspace"];
  activeMandate: Awaited<ReturnType<typeof getMandates>>[number] | null;
  notice?: string;
}) {
  const administration = await getAdministrationData();
  return (
    <AdminOverview
      workspace={workspace}
      mandates={administration.mandates}
      officers={administration.officers}
      audit={administration.audit}
      status={administration.status}
      activeMandate={activeMandate}
      notice={notice}
    />
  );
}

export default async function ProtectedWorkspacePage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceId: string }>;
  searchParams: Promise<{ mandate?: string | string[]; q?: string | string[]; page?: string | string[]; notice?: string | string[] }>;
}) {
  const [officer, { workspaceId }, query] = await Promise.all([
    requireAuthorizedOfficer(),
    params,
    searchParams,
  ]);
  const workspace = await getAuthorizedWorkspace(workspaceId, officer);

  if (!workspace) {
    notFound();
  }

  const [workspaces, mandates] = await Promise.all([
    getAccessibleWorkspaces(officer),
    getMandates(),
  ]);
  const activeMandate = mandates.find((mandate) => mandate.status === "active");
  const requestedMandateId = typeof query.mandate === "string" ? query.mandate : undefined;
  const selectedMandate =
    mandates.find((mandate) => mandate.id === requestedMandateId) ?? activeMandate ?? mandates[0];
  const searchQuery = typeof query.q === "string" ? query.q.slice(0, 200) : "";
  const requestedPage = typeof query.page === "string" ? Number.parseInt(query.page, 10) : 1;
  const rosterPage = Number.isFinite(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const isExecutiveReadOnly =
    officer.role === "EXECUTIVE" &&
    (workspace.type !== "EXECUTIVE" || workspace.unitId !== officer.unitId);

  const workspacePurpose = {
    HR: "A focused environment for the branch's internal people operations.",
    SECRETARY: "A structured home for official records and branch documentation.",
    TREASURER: "A controlled workspace for financial and funding records.",
    EXECUTIVE: "A shared leadership view across officer business workspaces.",
    ADMIN: "A restricted environment for Web Manager oversight.",
    FUNDING: "A shared unit area for funding records and supporting documents.",
  }[workspace.type];

  const isMemberWorkspace =
    workspace.type === "HR" && (officer.role === "HR" || officer.role === "EXECUTIVE");

  if (officer.role === "ADMIN" && workspace.type === "ADMIN") {
    return (
      <WorkspaceShell
        currentWorkspaceId={workspace.id}
        mandates={mandates}
        officer={officer}
        selectedMandateId={selectedMandate?.id}
        workspaces={workspaces}
      >
        <Suspense
          fallback={
            <div className="mx-auto max-w-[90rem] px-4 py-10 text-sm text-zinc-400">
              Checking technical services…
            </div>
          }
        >
          <AdministrationPanel
            workspace={workspace}
            activeMandate={activeMandate ?? null}
            notice={typeof query.notice === "string" ? query.notice.slice(0, 200) : undefined}
          />
        </Suspense>
      </WorkspaceShell>
    );
  }

  if (officer.role === "EXECUTIVE" && workspace.type === "EXECUTIVE" && selectedMandate) {
    const supabase = await createClient();
    const { data: handoverCategory } = await supabase
      .from("document_categories")
      .select("id")
      .eq("workspace_id", workspace.id)
      .eq("mandate_id", selectedMandate.id)
      .eq("name", "Handover")
      .maybeSingle();

    return (
      <WorkspaceShell
        currentWorkspaceId={workspace.id}
        mandates={mandates}
        officer={officer}
        selectedMandateId={selectedMandate.id}
        workspaces={workspaces}
      >
        <ExecutiveOverview
          workspace={workspace}
          workspaces={workspaces}
          mandate={selectedMandate}
          handoverCategoryId={handoverCategory?.id ?? null}
        />
      </WorkspaceShell>
    );
  }

  if (isMemberWorkspace && selectedMandate) {
    const [knownMembers, rosterResult] = await Promise.all([
      officer.role === "HR" ? getKnownMembers() : Promise.resolve([]),
      getMandateRoster(selectedMandate.id, searchQuery, rosterPage),
    ]);

    return (
      <WorkspaceShell
        currentWorkspaceId={workspace.id}
        mandates={mandates}
        officer={officer}
        selectedMandateId={selectedMandate.id}
        workspaces={workspaces}
      >
        <MemberDirectory
          canManage={officer.role === "HR"}
          isArchived={selectedMandate.status === "archived"}
          knownMembers={knownMembers}
          mandateId={selectedMandate.id}
          mandateName={selectedMandate.name}
          roster={rosterResult.rows}
          total={rosterResult.total}
          page={rosterResult.page}
          pageSize={rosterResult.pageSize}
          searchQuery={searchQuery}
          workspaceId={workspace.id}
        />
      </WorkspaceShell>
    );
  }

  return (
    <WorkspaceShell
      currentWorkspaceId={workspace.id}
      mandates={mandates}
      officer={officer}
      selectedMandateId={selectedMandate?.id}
      workspaces={workspaces}
    >
      <div className="mx-auto max-w-[90rem] px-4 py-8 sm:px-6 sm:py-10 lg:px-8 lg:py-12">
        <section className="rounded-3xl border border-white/[0.08] bg-gradient-to-br from-white/[0.055] via-white/[0.025] to-transparent p-6 shadow-2xl shadow-black/30 backdrop-blur-xl sm:p-8 lg:p-10">
          <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
            <div className="max-w-3xl">
              <div className="mb-6 flex size-12 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.055]">
                <Building2 className="size-5 text-zinc-300" aria-hidden="true" />
              </div>
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-zinc-500">
                {workspace.type} · {officer.unitCode} · @{officer.username}
              </p>
              <h1 className="mt-4 text-3xl font-semibold tracking-[-0.035em] text-white sm:text-4xl lg:text-5xl">
                {workspace.name}
              </h1>
              <p className="mt-4 max-w-2xl text-base leading-7 text-zinc-400">
                {workspacePurpose}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {isExecutiveReadOnly ? (
                <AccessIndicator kind="read-only" />
              ) : (
                <AccessIndicator kind="protected" />
              )}
              <GlassDialog
                title="Workspace details"
                description="Verified account, unit and mandate context for this workspace."
                trigger={
                  <>
                    <Info aria-hidden="true" />
                    Details
                  </>
                }
              >
                <div className="grid gap-5 sm:grid-cols-2">
                  <FormField id="workspace-role" label="Officer role" value={officer.role} readOnly />
                  <FormField id="workspace-unit" label="Organizational unit" value={officer.unitCode} readOnly />
                  <FormField
                    id="workspace-mandate"
                    label="Active mandate"
                    value={activeMandate?.name ?? "Not available"}
                    readOnly
                    className="sm:col-span-2"
                  />
                </div>
              </GlassDialog>
            </div>
          </div>
        </section>

        <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(20rem,0.65fr)]">
          <GlassCard className="p-5 sm:p-6">
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium uppercase tracking-[0.16em] text-zinc-600">
                  Access directory
                </p>
                <h2 className="mt-2 text-xl font-semibold tracking-tight text-zinc-100">
                  Authorized workspaces
                </h2>
              </div>
              <Layers3 className="mt-1 size-4 text-zinc-600" aria-hidden="true" />
            </div>
            <DataTable className="overflow-x-auto">
              <Table className="min-w-[34rem]">
                <thead>
                  <tr>
                    <TableHead>Workspace</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Access</TableHead>
                  </tr>
                </thead>
                <tbody>
                  {workspaces.map((authorizedWorkspace) => {
                    const readOnly =
                      officer.role === "EXECUTIVE" &&
                      (authorizedWorkspace.type !== "EXECUTIVE" ||
                        authorizedWorkspace.unitId !== officer.unitId);

                    return (
                      <tr key={authorizedWorkspace.id} className="last:[&_td]:border-b-0">
                        <TableCell className="font-medium text-zinc-200">
                          {authorizedWorkspace.name}
                        </TableCell>
                        <TableCell>{authorizedWorkspace.type}</TableCell>
                        <TableCell>
                          <span className="inline-flex items-center gap-1.5 text-xs text-zinc-500">
                            {readOnly ? <Eye className="size-3" aria-hidden="true" /> : null}
                            {readOnly ? "Read-only" : "Assigned"}
                          </span>
                        </TableCell>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            </DataTable>
          </GlassCard>

          <GlassCard className="p-5 sm:p-6">
            <p className="text-xs font-medium uppercase tracking-[0.16em] text-zinc-600">
              Document archive
            </p>
            <h2 className="mt-2 text-xl font-semibold tracking-tight text-zinc-100">
              Workspace folders
            </h2>
            <div className="mt-5 space-y-4">
              {selectedMandate ? <a href={`/workspace/${workspace.id}/documents?mandate=${selectedMandate.id}`} className="block rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm font-medium text-zinc-200 transition hover:bg-white/[0.06]">Open document archive</a> : null}
              {selectedMandate && workspace.type === "SECRETARY" ? <a href={`/workspace/${workspace.id}/secretary?mandate=${selectedMandate.id}`} className="block rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm font-medium text-zinc-200 transition hover:bg-white/[0.06]">Open Secretary module</a> : null}
              {selectedMandate && workspace.type === "TREASURER" ? <a href={`/workspace/${workspace.id}/treasurer?mandate=${selectedMandate.id}`} className="block rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm font-medium text-zinc-200 transition hover:bg-white/[0.06]">Open Treasurer module</a> : null}
              <DocumentFolderCard
                title={workspace.name}
                description="No document categories have been configured for this workspace yet."
              />
              <EmptyState
                title="No folders to display"
                description="Document categories and archive operations will be introduced in a later step."
              />
            </div>
          </GlassCard>
        </div>
      </div>
    </WorkspaceShell>
  );
}
