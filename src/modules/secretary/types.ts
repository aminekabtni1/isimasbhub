export type MeetingMinute = {
  actionItems: string;
  agenda: string;
  createdAt: string;
  decisions: string;
  discussion: string;
  documentId: string | null;
  finalizedAt: string | null;
  id: string;
  location: string;
  meetingDate: string | null;
  participants: string;
  status: "draft" | "finalized";
  title: string;
  updatedAt: string;
};
