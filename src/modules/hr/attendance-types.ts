import type { MemberActionState, MemberIdentity } from "@/modules/hr/types";

export type AttendanceEvent = {
  attendanceOpen: boolean;
  attendancePoints: number;
  fullNameRequired: boolean;
  ieeeIdRequired: boolean;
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
  submittedFullName: string | null;
  submittedIeeeId: string | null;
};

export type ConfirmedAttendance = {
  attendeeFullName: string;
  attendeeIeeeId: string | null;
  confirmedAt: string;
  id: string;
  invalidatedAt: string | null;
  member: MemberIdentity | null;
  submissionId: string | null;
  customResponses: AttendanceCustomResponse[];
};

export type AttendanceActionState = MemberActionState;

export type AttendanceFieldType = "short_text" | "long_text" | "email" | "phone" | "number" | "dropdown" | "checkbox";
export type AttendanceFormField = { id: string; label: string; type: AttendanceFieldType; required: boolean; options: string[]; position: number; deletedAt?: string | null };
export type AttendanceCustomResponse = { fieldId: string; label: string; type: AttendanceFieldType; value: string | boolean };

export const initialAttendanceActionState: AttendanceActionState = {
  message: "",
  status: "idle",
};
