import { createHmac } from "node:crypto";

import { NextResponse } from "next/server";
import { z } from "zod";

import { createAdminClient } from "@/lib/supabase/admin";
import { processAttendanceSubmission } from "@/modules/hr/attendance-processing";

const tokenSchema = z.string().regex(/^[0-9a-f]{64}$/);
const requestSchema = z.object({
  fullName: z.string().trim().min(1).max(200),
  ieeeId: z.string().trim().min(1).max(64),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  if (!tokenSchema.safeParse(token).success) {
    return NextResponse.json({ message: "Invalid attendance link." }, { status: 404 });
  }

  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.startsWith("application/json")) {
    return NextResponse.json({ message: "Invalid request format." }, { status: 415 });
  }
  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > 4096) {
    return NextResponse.json({ message: "Request body is too large." }, { status: 413 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ message: "Invalid request body." }, { status: 400 });
  }
  const input = requestSchema.safeParse(payload);
  if (!input.success) {
    return NextResponse.json(
      { message: input.error.issues[0]?.message ?? "Invalid attendance details." },
      { status: 400 },
    );
  }

  const rateLimitSecret = process.env.ATTENDANCE_RATE_LIMIT_SECRET?.trim();
  if (!rateLimitSecret || rateLimitSecret.length < 32) {
    return NextResponse.json({ message: "Attendance service is not configured." }, { status: 503 });
  }

  try {
    const supabase = createAdminClient();
    const { data: event, error: eventError } = await supabase
      .from("events")
      .select("id, attendance_open, mandate:mandates!inner(status)")
      .eq("public_token", token)
      .maybeSingle();
    const mandate = Array.isArray(event?.mandate) ? event.mandate[0] : event?.mandate;

    if (eventError || !event) {
      return NextResponse.json({ message: "Invalid attendance link." }, { status: 404 });
    }
    if (!event.attendance_open || mandate?.status !== "active") {
      return NextResponse.json({ message: "Attendance is closed for this event." }, { status: 409 });
    }

    const forwardedFor = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    const clientAddress = forwardedFor || request.headers.get("x-real-ip") || "unknown";
    const userAgent = request.headers.get("user-agent") ?? "unknown";
    const fingerprint = createHmac("sha256", rateLimitSecret)
      .update(`${token}\n${clientAddress}\n${userAgent}`)
      .digest("hex");
    const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const { count, error: countError } = await supabase
      .from("attendance_submissions")
      .select("id", { count: "exact", head: true })
      .eq("event_id", event.id)
      .eq("request_fingerprint", fingerprint)
      .gte("submitted_at", since);

    if (countError) {
      return NextResponse.json({ message: "Attendance could not be submitted." }, { status: 503 });
    }
    if ((count ?? 0) >= 5) {
      return NextResponse.json(
        { message: "Too many attempts. Please wait before trying again." },
        { status: 429, headers: { "Retry-After": "600" } },
      );
    }

    const result = await processAttendanceSubmission({
      eventId: event.id,
      fingerprint,
      fullName: input.data.fullName,
      ieeeId: input.data.ieeeId,
      source: "qr",
      supabase,
    });

    return NextResponse.json({
      message: result.attendanceCreated
        ? "Attendance recorded successfully."
        : "Submission received for HR verification.",
    });
  } catch {
    return NextResponse.json({ message: "Attendance could not be submitted." }, { status: 503 });
  }
}
