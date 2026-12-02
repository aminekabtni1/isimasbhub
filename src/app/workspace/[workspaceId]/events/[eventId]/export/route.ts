import { NextResponse } from "next/server";

import { getAuthorizedOfficer, getAuthorizedWorkspace } from "@/lib/auth/authorization";
import { getAttendanceEvent, getConfirmedAttendance, getAttendanceFormFields } from "@/modules/hr/attendance-data";
import { serializeConfigurableAttendanceCsv } from "@/modules/hr/csv";

export async function GET(_request: Request, { params }: { params: Promise<{ eventId: string; workspaceId: string }> }) {
  const officer = await getAuthorizedOfficer();
  if (!officer || !["HR", "EXECUTIVE"].includes(officer.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { eventId, workspaceId } = await params;
  const workspace = await getAuthorizedWorkspace(workspaceId, officer);
  if (!workspace || workspace.type !== "HR") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const event = await getAttendanceEvent(eventId);
  if (!event) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const attendance = await getConfirmedAttendance(eventId);
  const fields = await getAttendanceFormFields(eventId, true);
  const csv = serializeConfigurableAttendanceCsv(attendance.filter((record) => !record.invalidatedAt).map((record) => ({ fullName: record.attendeeFullName, ieeeId: record.attendeeIeeeId, responses: record.customResponses })), fields);
  const safeName = event.name.replace(/[^a-zA-Z0-9_-]+/g, "-").toLowerCase();
  return new NextResponse(csv, { headers: { "Cache-Control": "private, no-store", "Content-Disposition": `attachment; filename="${safeName || "event"}-attendance.csv"`, "Content-Type": "text/csv; charset=utf-8" } });
}
