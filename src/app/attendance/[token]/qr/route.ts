import QRCode from "qrcode";

import { buildAttendanceUrl } from "@/lib/attendance-url";
import { createPublicClient } from "@/lib/supabase/public";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  if (!/^[0-9a-f]{64}$/.test(token)) return new Response("Not found", { status: 404 });

  try {
    const supabase = createPublicClient();
    const { data, error } = await supabase.rpc("get_public_attendance_event", {
      event_token: token,
    });
    if (error || !data?.length) return new Response("Not found", { status: 404 });

    const attendanceUrl = buildAttendanceUrl(token, new URL(request.url).origin);
    const svg = await QRCode.toString(attendanceUrl, {
      color: { dark: "#050505", light: "#ffffff" },
      errorCorrectionLevel: "M",
      margin: 2,
      type: "svg",
      width: 640,
    });
    const download = new URL(request.url).searchParams.get("download") === "1";
    return new Response(svg, {
      headers: {
        "Cache-Control": "private, no-store",
        ...(download
          ? { "Content-Disposition": `attachment; filename="attendance-${token.slice(0, 8)}-qr.svg"` }
          : {}),
        "Content-Type": "image/svg+xml; charset=utf-8",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("QR code unavailable", { status: 503 });
  }
}
