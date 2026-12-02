import { createHmac } from "node:crypto";

function normalizeIdentity(value: string) {
  return value.trim().toLocaleLowerCase().replace(/[^a-z0-9]/g, "");
}

export function createAttendanceFingerprint({
  token,
  ieeeId,
  fullName,
  secret,
}: {
  token: string;
  ieeeId: string;
  fullName: string;
  secret: string;
}) {
  return createHmac("sha256", secret)
    .update(`${token}\n${ieeeId ? `id:${normalizeIdentity(ieeeId)}` : `name:${normalizeIdentity(fullName)}`}`)
    .digest("hex");
}
