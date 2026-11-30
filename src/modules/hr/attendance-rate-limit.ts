import { createHash } from "node:crypto";

import { normalizeIeeeId } from "./similarity";

export function createAttendanceFingerprint({
  token,
  clientAddress,
  ieeeId,
}: {
  token: string;
  clientAddress: string;
  ieeeId: string;
}) {
  return createHash("sha256")
    .update(`${token}\n${clientAddress}\n${normalizeIeeeId(ieeeId)}`)
    .digest("hex");
}
