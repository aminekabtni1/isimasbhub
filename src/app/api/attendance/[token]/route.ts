import { NextResponse } from "next/server";
import { z } from "zod";

import { createAdminClient } from "@/lib/supabase/admin";
import { createAttendanceFingerprint } from "@/modules/hr/attendance-rate-limit";
import { validateCustomResponses } from "@/modules/hr/attendance-custom-fields";
import type { AttendanceFormField } from "@/modules/hr/attendance-types";

const tokenSchema = z.string().regex(/^[0-9a-f]{64}$/);
const requestSchema = z.object({
  fullName: z.string().trim().max(200).default(""),
  ieeeId: z.string().trim().max(64).default(""),
  customResponses: z.array(z.object({ fieldId: z.string().uuid(), value: z.union([z.string().max(2000), z.boolean()]) })).max(40).default([]),
}).refine((value) => value.fullName || value.ieeeId, "Provide a full name, an IEEE ID, or both.");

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
  if (Number.isFinite(contentLength) && contentLength > 32768) {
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
    const secret = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!secret) throw new Error("Server-side Supabase secret key is not configured.");
    const supabase = createAdminClient();
    const { data: rawFields, error: fieldsError } = await supabase.rpc("get_public_attendance_fields", { event_token: token });
    if (fieldsError) throw fieldsError;
    const fields: AttendanceFormField[] = (rawFields ?? []).map((field: { id: string; label: string; field_type: AttendanceFormField["type"]; required: boolean; options: string[] | null; position: number }) => ({ id: field.id, label: field.label, type: field.field_type, required: field.required, options: field.options ?? [], position: field.position }));
    const custom = validateCustomResponses(fields, input.data.customResponses);
    if (custom.error) return NextResponse.json({ message: custom.error }, { status: 400 });
    const fingerprint = createAttendanceFingerprint({
      token,
      ieeeId: input.data.ieeeId,
      fullName: input.data.fullName,
      secret,
    });
    const { error } = await supabase.rpc("submit_public_attendance", {
      event_token: token,
      full_name: input.data.fullName,
      ieee_id: input.data.ieeeId,
      request_fingerprint: fingerprint,
      custom_responses: input.data.customResponses,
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
          { message: "This attendee was submitted recently. Please wait before trying again." },
          { status: 429, headers: { "Retry-After": "600" } },
        );
      }
      return NextResponse.json({ message: "Attendance could not be submitted." }, { status: 503 });
    }

    return NextResponse.json({
      message: "Submission received successfully.",
    });
  } catch {
    return NextResponse.json({ message: "Attendance could not be submitted." }, { status: 503 });
  }
}
