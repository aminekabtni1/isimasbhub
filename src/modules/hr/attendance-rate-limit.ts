import { createHmac } from "node:crypto";

function normalizeIeeeId(value: string) {
  return value.trim().toLocaleLowerCase().replace(/[^a-z0-9]/g, "");
}

export function createAttendanceFingerprint({
  token,
  ieeeId,
  secret,
}: {
  token: string;
  ieeeId: string;
  secret: string;
}) {
  return createHmac("sha256", secret)
    .update(`${token}\n${normalizeIeeeId(ieeeId)}`)
    .digest("hex");
}
