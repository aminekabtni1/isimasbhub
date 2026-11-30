import { NextResponse } from "next/server";
import { getAuthorizedOfficer, getAuthorizedWorkspace, getMandates } from "@/lib/auth/authorization";
import { serializeRankingsCsv } from "@/modules/hr/scoring-csv";
import { getPeriodBounds, getRankings } from "@/modules/hr/scoring-data";

export async function GET(request: Request, { params }: { params: Promise<{ workspaceId: string }> }) {
  const officer = await getAuthorizedOfficer(); if (!officer || !["HR","EXECUTIVE"].includes(officer.role)) return NextResponse.json({error:"Forbidden"},{status:403});
  const { workspaceId } = await params; const workspace = await getAuthorizedWorkspace(workspaceId, officer); if (!workspace || workspace.type !== "HR") return NextResponse.json({error:"Forbidden"},{status:403});
  const url = new URL(request.url); const mandateId = url.searchParams.get("mandate"); const mandates = await getMandates(); const mandate = mandates.find((item)=>item.id===mandateId); if (!mandate) return NextResponse.json({error:"Not found"},{status:404});
  const period = /^(annual|q[1-4]|month-(?:[1-9]|1[0-2]))$/.test(url.searchParams.get("period") ?? "") ? url.searchParams.get("period")! : "annual"; const year = Number(url.searchParams.get("year")) || new Date().getUTCFullYear(); const bounds = getPeriodBounds(period, year); const rows = await getRankings(mandate.id, bounds.from, bounds.to, (url.searchParams.get("q") ?? "").slice(0,200));
  const csv = serializeRankingsCsv(rows.map((row)=>({rank:row.rank,memberName:row.fullName,ieeeId:row.ieeeId,totalPoints:row.totalPoints})));
  return new NextResponse(csv,{headers:{"Cache-Control":"private, no-store","Content-Disposition":`attachment; filename="${mandate.name.replace(/[^a-zA-Z0-9_-]+/g,"-")}-${period}-rankings.csv"`,"Content-Type":"text/csv; charset=utf-8"}});
}
