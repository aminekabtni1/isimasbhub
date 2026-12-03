import { timingSafeEqual } from "node:crypto";

export function authorizeCronRequest(authorization: string | null, secret: string | undefined) {
  if (!secret) return { authorized: false as const, status: 503, code: "cron_not_configured" };
  const expected = Buffer.from(`Bearer ${secret}`);
  const provided = Buffer.from(authorization ?? "");
  const authorized = expected.length === provided.length && timingSafeEqual(expected, provided);
  return authorized ? { authorized: true as const } : { authorized: false as const, status: 401, code: "unauthorized" };
}
