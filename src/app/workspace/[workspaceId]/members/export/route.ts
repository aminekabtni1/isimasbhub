import { NextResponse } from "next/server";

import {
  getAuthorizedOfficer,
  getAuthorizedWorkspace,
  getMandates,
} from "@/lib/auth/authorization";
import { serializeMemberCsv } from "@/modules/hr/csv";
import { getMandateRoster } from "@/modules/hr/data";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ workspaceId: string }> },
) {
  const officer = await getAuthorizedOfficer();

  if (!officer || (officer.role !== "HR" && officer.role !== "EXECUTIVE")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { workspaceId } = await params;
  const workspace = await getAuthorizedWorkspace(workspaceId, officer);

  if (!workspace || workspace.type !== "HR") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const mandateId = new URL(request.url).searchParams.get("mandate");
  const mandates = await getMandates();
  const mandate = mandates.find((candidate) => candidate.id === mandateId);

  if (!mandate) {
    return NextResponse.json({ error: "Invalid mandate" }, { status: 400 });
  }

  const pageSize = 1_000;
  const firstPage = await getMandateRoster(mandate.id, "", 1, pageSize);
  const pageCount = Math.ceil(firstPage.total / pageSize);
  const remainingPages = await Promise.all(
    Array.from({ length: Math.max(0, pageCount - 1) }, (_, index) =>
      getMandateRoster(mandate.id, "", index + 2, pageSize),
    ),
  );
  const roster = [firstPage, ...remainingPages].flatMap((page) => page.rows);
  const csv = serializeMemberCsv(
    roster.map((member) => ({ fullName: member.fullName, ieeeId: member.ieeeId })),
  );
  const filename = `members-${mandate.name.replace(/[^a-zA-Z0-9_-]+/g, "-")}.csv`;

  return new NextResponse(csv, {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Content-Type": "text/csv; charset=utf-8",
    },
  });
}
