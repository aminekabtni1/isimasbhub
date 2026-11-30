import { createHash } from "node:crypto";

import { NextResponse } from "next/server";
import { z } from "zod";

import { createPublicClient } from "@/lib/supabase/public";
import { normalizeIeeeId } from "@/modules/hr/similarity";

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

  try {
    const supabase = createPublicClient();
    const forwardedFor = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    const clientAddress = forwardedFor || request.headers.get("x-real-ip") || "unknown";
    const fingerprint = createHash("sha256")
      .update(`${token}\n${clientAddress}\n${normalizeIeeeId(input.data.ieeeId)}`)
      .digest("hex");
    const { data, error } = await supabase.rpc("submit_public_attendance", {
      event_token: token,
      full_name: input.data.fullName,
      ieee_id: input.data.ieeeId,
      request_fingerprint: fingerprint,
    });

    if (error) {
      if (error.message.includes("invalid_attendance_link")) {
        return NextResponse.json({ message: "Invalid attendance link." }, { status: 404 });
      }
      if (error.message.includes("attendance_closed")) {
        return NextResponse.json({ message: "Attendance is closed for this event." }, { status: 409 });
      }
      if (error.message.includes("rate_limit_exceeded")) {
        return NextResponse.json(
          { message: "Too many attempts for this IEEE ID. Please wait before trying again." },
          { status: 429, headers: { "Retry-After": "600" } },
        );
      }
      return NextResponse.json({ message: "Attendance could not be submitted." }, { status: 503 });
    }

    const result = data?.[0];

    return NextResponse.json({
      message: result?.attendance_created
        ? "Attendance recorded successfully."
        : "Submission received for HR verification.",
    });
  } catch {
    return NextResponse.json({ message: "Attendance could not be submitted." }, { status: 503 });
  }
}
