import { assertSafeOfficialUrl } from "./security.ts";

const cache = new Map<string, string | null>();

function applies(robots: string, path: string) {
  let active = false;
  let allowedLength = -1;
  let deniedLength = -1;
  for (const raw of robots.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, "").trim();
    const [key, ...rest] = line.split(":");
    const value = rest.join(":").trim();
    if (key?.toLowerCase() === "user-agent") active = value === "*" || /ISIMA-SBHub-FundingRadar/i.test(value);
    if (!active || !value) continue;
    if (key.toLowerCase() === "allow" && path.startsWith(value)) allowedLength = Math.max(allowedLength, value.length);
    if (key.toLowerCase() === "disallow" && path.startsWith(value)) deniedLength = Math.max(deniedLength, value.length);
  }
  return deniedLength < 0 || allowedLength >= deniedLength;
}

export async function robotsAllows(url: URL, allowedHosts: Set<string>, signal: AbortSignal) {
  const origin = url.origin;
  if (!cache.has(origin)) {
    const robotsUrl = await assertSafeOfficialUrl(`${origin}/robots.txt`, allowedHosts);
    try {
      const response = await fetch(robotsUrl, { signal, redirect: "error", headers: { "user-agent": "ISIMA-SBHub-FundingRadar/1.0 (+https://isimasbhub.vercel.app)" } });
      cache.set(origin, response.ok ? (await response.text()).slice(0, 256_000) : null);
    } catch { cache.set(origin, null); }
  }
  const rules = cache.get(origin);
  return rules === null || rules === undefined ? true : applies(rules, `${url.pathname}${url.search}`);
}
