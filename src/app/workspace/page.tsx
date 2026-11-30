import { redirect } from "next/navigation";

import {
  getPrimaryWorkspace,
  requireAuthorizedOfficer,
} from "@/lib/auth/authorization";

export const instant = false;

export default async function WorkspaceIndexPage() {
  const officer = await requireAuthorizedOfficer();
  const workspace = await getPrimaryWorkspace(officer);

  if (!workspace) {
    redirect("/login?error=unauthorized");
  }

  redirect(`/workspace/${workspace.id}`);
}
