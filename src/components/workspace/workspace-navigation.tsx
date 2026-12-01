import Link from "next/link";

import type { AuthorizedWorkspace } from "@/lib/auth/authorization";
import { cn } from "@/lib/utils";
import { workspaceLabel } from "@/lib/workspace-label";

const groupOrder = ["HR", "SECRETARY", "TREASURER", "FUNDING", "EXECUTIVE", "ADMIN"] as const;
const groupLabels: Record<string, string> = {
  HR: "HR",
  SECRETARY: "Secretary",
  TREASURER: "Treasurer",
  FUNDING: "Funding",
  EXECUTIVE: "Executive",
  ADMIN: "Web Manager",
};

export function WorkspaceNavigation({
  currentWorkspaceId,
  workspaces,
}: {
  currentWorkspaceId: string;
  workspaces: AuthorizedWorkspace[];
}) {
  const grouped = groupOrder
    .map((type) => ({ type, items: workspaces.filter((workspace) => workspace.type === type) }))
    .filter((group) => group.items.length > 0);
  const useGroups = workspaces.length > 5;

  return (
    <nav aria-label="Authorized workspaces" className="border-b border-white/[0.07]">
      <div className="mx-auto max-w-[90rem] px-4 sm:px-6 lg:px-8">
        {useGroups ? (
          <div className="flex flex-wrap items-center gap-1.5 py-2">
            {grouped.map((group) => {
              const active = group.items.some((workspace) => workspace.id === currentWorkspaceId);
              return (
                <details key={group.type} className="group relative">
                  <summary className={cn("cursor-pointer list-none rounded-lg px-3 py-2 text-sm transition [&::-webkit-details-marker]:hidden", active ? "bg-white/[0.08] text-white" : "text-zinc-500 hover:bg-white/[0.04] hover:text-zinc-200")}>
                    {groupLabels[group.type]}
                  </summary>
                  <div className="absolute left-0 z-40 mt-1 min-w-48 rounded-xl border border-white/10 bg-[#111]/95 p-1.5 shadow-2xl backdrop-blur-xl">
                    {group.items.map((workspace) => (
                      <Link key={workspace.id} href={`/workspace/${workspace.id}`} prefetch={false} aria-current={workspace.id === currentWorkspaceId ? "page" : undefined} className={cn("block rounded-lg px-3 py-2 text-sm", workspace.id === currentWorkspaceId ? "bg-white/[0.08] text-white" : "text-zinc-400 hover:bg-white/[0.05] hover:text-white")}>
                        {workspaceLabel(workspace)}
                      </Link>
                    ))}
                  </div>
                </details>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-1 py-2">
          {workspaces.map((workspace) => {
            const isCurrent = workspace.id === currentWorkspaceId;

            return (
              <Link
                key={workspace.id}
                href={`/workspace/${workspace.id}`}
                aria-current={isCurrent ? "page" : undefined}
                prefetch={!isCurrent && workspaces.length <= 5}
                className={cn(
                  "rounded-lg px-3 py-2 text-sm transition duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/15",
                  isCurrent
                    ? "bg-white/[0.08] text-white"
                    : "text-zinc-500 hover:bg-white/[0.035] hover:text-zinc-200",
                )}
              >
                {workspaceLabel(workspace)}
              </Link>
            );
          })}
          </div>
        )}
      </div>
    </nav>
  );
}
