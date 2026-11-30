function normalizeBaseUrl(value: string) {
  const url = new URL(value);
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("ATTENDANCE_BASE_URL must use http or https.");
  }

  return url.toString().replace(/\/$/, "");
}

export function getConfiguredAttendanceBaseUrl() {
  const configured = process.env.ATTENDANCE_BASE_URL?.trim();
  return configured ? normalizeBaseUrl(configured) : null;
}

export function buildAttendanceUrl(token: string, fallbackOrigin: string) {
  const baseUrl = getConfiguredAttendanceBaseUrl() ?? normalizeBaseUrl(fallbackOrigin);
  return `${baseUrl}/attendance/${token}`;
}
