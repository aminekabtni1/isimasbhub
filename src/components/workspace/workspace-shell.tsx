import type { ReactNode } from "react";

import { WorkspaceHeader } from "@/components/workspace/workspace-header";
import { WorkspaceNavigation } from "@/components/workspace/workspace-navigation";
import type {
  AuthorizedOfficer,
  AuthorizedWorkspace,
  MandateSummary,
} from "@/lib/auth/authorization";

export function WorkspaceShell({
  children,
  currentWorkspaceId,
  mandates,
  officer,
  selectedMandateId,
  workspaces,
}: {
  children: ReactNode;
  currentWorkspaceId: string;
  mandates: MandateSummary[];
  officer: AuthorizedOfficer;
  selectedMandateId?: string;
  workspaces: AuthorizedWorkspace[];
}) {
  return (
    <main className="workspace-surface relative min-h-svh overflow-hidden bg-[#070707] text-zinc-100">
      <div className="workspace-grid pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className="pointer-events-none absolute -left-48 top-12 hidden size-[34rem] rounded-full bg-zinc-500/[0.055] blur-3xl sm:block" aria-hidden="true" />
      <div className="pointer-events-none absolute -right-56 top-1/3 hidden size-[38rem] rounded-full bg-white/[0.035] blur-3xl sm:block" aria-hidden="true" />
      <div className="relative z-10">
        <WorkspaceHeader mandates={mandates} officer={officer} selectedMandateId={selectedMandateId} />
        <WorkspaceNavigation currentWorkspaceId={currentWorkspaceId} workspaces={workspaces} />
        {children}
      </div>
    </main>
  );
}
