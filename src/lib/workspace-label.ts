import type { AuthorizedWorkspace } from "@/lib/auth/authorization";

export function workspaceLabel(workspace: Pick<AuthorizedWorkspace, "name" | "type">) {
  if (workspace.type === "EXECUTIVE") return "Executive";
  if (workspace.type === "ADMIN") return "Web Manager";

  return workspace.name
    .replace(/\s+Workspace$/i, "")
    .replace(/\s+Area$/i, "")
    .replace(/\s+Funding$/i, " Funding");
}
