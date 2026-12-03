import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

const OFFICIAL_SUFFIXES = [
  "ieee.org", "ieee.org.", "ieee-ras.org", "ieeer8.org", "ieee.tn",
  "ieeefoundation.org", "computer.org", "comsoc.org", "epics.ieee.org",
  "tryengineering.org", "ieeeht.org", "vtools.ieee.org", "hkn.ieee.org",
  "ieee-pes.org", "ieee-pels.org", "signalprocessingsociety.org",
] as const;

function privateAddress(address: string) {
  const normalized = address.toLowerCase().replace(/^::ffff:/, "");
  if (normalized === "::1" || normalized === "0.0.0.0" || normalized.startsWith("fe80:")) return true;
  if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true;
  const octets = normalized.split(".").map(Number);
  if (octets.length !== 4 || octets.some(Number.isNaN)) return false;
  return octets[0] === 10 || octets[0] === 127 || octets[0] === 0 ||
    (octets[0] === 169 && octets[1] === 254) ||
    (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) ||
    (octets[0] === 192 && octets[1] === 168) || octets[0] >= 224;
}

export function isOfficialIeeeHost(hostname: string) {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  return OFFICIAL_SUFFIXES.some((suffix) => host === suffix.replace(/\.$/, "") || host.endsWith(`.${suffix.replace(/\.$/, "")}`));
}

export async function assertSafeOfficialUrl(input: string, allowedHosts: Set<string>) {
  const url = new URL(input);
  if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443")) {
    throw new Error("Only credential-free HTTPS URLs on port 443 are allowed.");
  }
  if (!isOfficialIeeeHost(url.hostname) || !allowedHosts.has(url.hostname.toLowerCase())) {
    throw new Error(`Host is outside the approved IEEE source boundary: ${url.hostname}`);
  }
  if (isIP(url.hostname) && privateAddress(url.hostname)) throw new Error("Private network targets are blocked.");
  const addresses = await lookup(url.hostname, { all: true, verbatim: true });
  if (!addresses.length || addresses.some(({ address }) => privateAddress(address))) {
    throw new Error("DNS resolved to a private or unusable address.");
  }
  url.hash = "";
  return url;
}
