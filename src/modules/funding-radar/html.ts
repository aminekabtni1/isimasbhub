import type { SourceEvidence } from "./types.ts";

const ENTITIES: Record<string, string> = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " " };
export function decodeEntities(value: string) {
  return value.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (_, entity: string) => {
    if (entity[0] === "#") {
      const hex = entity[1]?.toLowerCase() === "x";
      return String.fromCodePoint(Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10));
    }
    return ENTITIES[entity.toLowerCase()] ?? `&${entity};`;
  });
}

export function textFromHtml(html: string) {
  return decodeEntities(html.replace(/<(script|style|svg)[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/?(p|div|li|h[1-6]|br|section|article|tr)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ")).replace(/[ \t]+/g, " ").replace(/\n\s*/g, "\n").trim();
}

export function htmlTitle(html: string) {
  const h1 = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1];
  const title = h1 ?? html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "";
  return textFromHtml(title).replace(/\s+[|–-]\s+IEEE.*$/i, "").trim();
}

export function extractLinks(html: string, base: URL) {
  const links = new Set<string>();
  for (const match of html.matchAll(/<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>/gi)) {
    try { const url = new URL(decodeEntities(match[1]), base); if (url.protocol === "https:") { url.hash = ""; links.add(url.href); } } catch { /* ignore malformed links */ }
  }
  return [...links];
}

export function evidence(text: string, url: string, pattern: RegExp, fields: string[]): SourceEvidence | null {
  const match = pattern.exec(text);
  if (!match) return null;
  const start = Math.max(0, match.index - 180);
  return { url, excerpt: text.slice(start, Math.min(text.length, match.index + match[0].length + 260)).replace(/\s+/g, " "), fields };
}
