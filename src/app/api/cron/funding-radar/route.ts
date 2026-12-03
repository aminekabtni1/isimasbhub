import { authorizeCronRequest } from "@/modules/funding-radar/cron-auth";
import { executeFundingRadarMonitoring } from "@/modules/funding-radar/monitor";

export const maxDuration = 60;

export async function GET(request: Request) {
  const auth = authorizeCronRequest(request.headers.get("authorization"), process.env.CRON_SECRET);
  if (!auth.authorized) return Response.json({ ok: false, error: auth.code }, { status: auth.status });
  try {
    const result = await executeFundingRadarMonitoring("cron");
    if (!result.accepted) return Response.json({ ok: false, error: result.reason, runId: result.runId }, { status: 409 });
    return Response.json({ ok: true, runId: result.runId, status: result.status, durationMs: result.durationMs });
  } catch {
    return Response.json({ ok: false, error: "crawler_execution_failed" }, { status: 500 });
  }
}
