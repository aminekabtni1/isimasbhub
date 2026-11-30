import type {
  OfficerRole,
  WorkspaceType,
} from "@/lib/auth/officer-identities";

type WorkspaceAccessOfficer = {
  role: OfficerRole;
  unitId: string;
};

type WorkspaceAccessTarget = {
  type: WorkspaceType;
  unitId: string;
};

export function canAccessWorkspace(
  officer: WorkspaceAccessOfficer,
  workspace: WorkspaceAccessTarget,
) {
  switch (officer.role) {
    case "HR":
      return workspace.unitId === officer.unitId && workspace.type === "HR";
    case "SECRETARY":
      return (
        workspace.unitId === officer.unitId &&
        (workspace.type === "SECRETARY" || workspace.type === "FUNDING")
      );
    case "TREASURER":
      return (
        workspace.unitId === officer.unitId &&
        (workspace.type === "TREASURER" || workspace.type === "FUNDING")
      );
    case "EXECUTIVE":
      return workspace.type !== "ADMIN";
    case "ADMIN":
      return workspace.unitId === officer.unitId && workspace.type === "ADMIN";
  }
}
