import type { MemberActionState, MemberIdentity } from "@/modules/hr/types";

export type AttendanceEvent = {
  attendanceOpen: boolean;
  attendancePoints: number;
  createdAt: string;
  deletedAt: string | null;
  deletedBy: string | null;
  eventDate: string;
  id: string;
  mandateId: string;
  mandateName?: string;
  mandateStatus?: "active" | "archived";
  name: string;
  publicToken: string;
  unitCode?: string;
  unitId: string;
  unitName?: string;
  updatedAt: string;
};

export type AttendanceSubmissionStatus =
  | "auto_confirmed"
  | "pending"
  | "unmatched"
  | "confirmed"
  | "rejected";

export type AttendanceSubmission = {
  id: string;
  idSimilarity: number | null;
  matchReason: string;
  matchStatus: AttendanceSubmissionStatus;
  matchedMember: MemberIdentity | null;
  nameSimilarity: number | null;
  source: "qr" | "csv" | "manual";
  submittedAt: string;
  submittedFullName: string;
  submittedIeeeId: string;
};

export type ConfirmedAttendance = {
  confirmedAt: string;
  id: string;
  member: MemberIdentity;
  submissionId: string | null;
};

export type AttendanceActionState = MemberActionState;

export const initialAttendanceActionState: AttendanceActionState = {
  message: "",
  status: "idle",
};
