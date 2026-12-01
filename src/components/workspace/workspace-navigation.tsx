import Link from "next/link";

import type { AuthorizedWorkspace } from "@/lib/auth/authorization";
import { cn } from "@/lib/utils";

export function WorkspaceNavigation({
  currentWorkspaceId,
  workspaces,
}: {
  currentWorkspaceId: string;
  workspaces: AuthorizedWorkspace[];
}) {
  return (
    <nav aria-label="Authorized workspaces" className="border-b border-white/[0.07]">
      <div className="mx-auto max-w-[90rem] overflow-x-auto px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-max items-center gap-1 py-2">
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
                {workspace.name}
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
