import QRCode from "qrcode";

import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  if (!/^[0-9a-f]{64}$/.test(token)) return new Response("Not found", { status: 404 });

  try {
    const supabase = createAdminClient();
    const { data: event } = await supabase
      .from("events")
      .select("name")
      .eq("public_token", token)
      .maybeSingle();
    if (!event) return new Response("Not found", { status: 404 });

    const origin = new URL(request.url).origin;
    const svg = await QRCode.toString(`${origin}/attendance/${token}`, {
      color: { dark: "#050505", light: "#ffffff" },
      errorCorrectionLevel: "M",
      margin: 2,
      type: "svg",
      width: 640,
    });
    const download = new URL(request.url).searchParams.get("download") === "1";
    const safeName = event.name.replace(/[^a-zA-Z0-9_-]+/g, "-").toLowerCase();

    return new Response(svg, {
      headers: {
        "Cache-Control": "private, no-store",
        ...(download
          ? { "Content-Disposition": `attachment; filename="${safeName || "event"}-attendance-qr.svg"` }
          : {}),
        "Content-Type": "image/svg+xml; charset=utf-8",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("QR code unavailable", { status: 503 });
  }
}
