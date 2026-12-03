import { createHash } from "node:crypto";
import { evidence, extractLinks, htmlTitle, textFromHtml } from "./html.ts";
import type { ExtractedOpportunity, FundingSource, FundingUnit } from "./types.ts";

const FUNDING_SIGNAL = /\b(funding|grants?|financial support|call for proposals?|chapter support|award(?:ed)? up to)\b/i;
const ELIGIBILITY_SIGNAL = /\b(eligible|eligibility|student branch(?: chapter)?s?|chapters?|organizational units?|IEEE members?)\b/i;
const CLOSED_SIGNAL = /\b(closed|expired|deadline has passed|applications? (?:are )?closed)\b/i;
const OPEN_SIGNAL = /\b(apply now|applications? (?:are )?open|submit (?:a |your )?(?:proposal|application))\b/i;
const RECURRING_SIGNAL = /\b(annually|annual|each year|per calendar year|twice annually|rolling|recurring)\b/i;

function isoDate(value: string) {
  const parsed = new Date(`${value.replace(/(st|nd|rd|th)\b/gi, "")} 12:00:00 UTC`);
  return Number.isNaN(parsed.valueOf()) ? null : parsed.toISOString().slice(0, 10);
}

function labelledDate(text: string, labels: RegExp) {
  const month = "(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)";
  const first = text.match(new RegExp(`${labels.source}[^\\n.]{0,70}?(${month}\\s+\\d{1,2}(?!\\d)(?:st|nd|rd|th)?(?:,?\\s+20\\d{2})?)`, "i"));
  const second = text.match(new RegExp(`(${month}\\s+\\d{1,2}(?!\\d)(?:st|nd|rd|th)?(?:,?\\s+20\\d{2})?)[^\\n.]{0,45}?${labels.source}`, "i"));
  const dayFirst = text.match(new RegExp(`${labels.source}[^\\n.]{0,70}?(\\d{1,2}(?!\\d)(?:st|nd|rd|th)?\\s+${month}(?:,?\\s+20\\d{2})?)`, "i"));
  const dayFirstBefore = text.match(new RegExp(`(\\d{1,2}(?!\\d)(?:st|nd|rd|th)?\\s+${month}(?:,?\\s+20\\d{2})?)[^\\n.]{0,45}?${labels.source}`, "i"));
  const raw = first?.[1] ?? second?.[1] ?? dayFirst?.[1] ?? dayFirstBefore?.[1];
  if (!raw) return null;
  const withYear = /20\d{2}/.test(raw) ? raw : `${raw}, ${new Date().getUTCFullYear()}`;
  return isoDate(withYear);
}

function amount(text: string) {
  const match = text.match(/(?:up to|max(?:imum)?(?: of)?|award(?:ed)?(?: up to)?)\s*(?:USD\s*)?\$\s?([\d,]+(?:\.\d{1,2})?)|(?:up to|max(?:imum)?(?: of)?)\s*([\d,]+(?:\.\d{1,2})?)\s*USD/i);
  if (!match) return { funding_amount: null, currency: null };
  return { funding_amount: Number((match[1] ?? match[2]).replaceAll(",", "")), currency: "USD" };
}

function classifyUnits(text: string, source: FundingSource): FundingUnit[] {
  const units = new Set<FundingUnit>();
  if (/robotics and automation|\bRAS\b/i.test(text)) units.add("RAS");
  if (/computational intelligence|\bCIS\b/i.test(text)) units.add("CIS");
  if (/computer society/i.test(text)) units.add("CS");
  if (/women in engineering|\bWIE\b/i.test(text)) units.add("WIE");
  if (/student branch|organizational unit|active IEEE members?/i.test(text)) units.add("SB");
  if (/active IEEE members?|all IEEE (?:organizational units|chapters)/i.test(text)) source.relevant_units.forEach((unit) => units.add(unit));
  if (/all IEEE (?:organizational units|chapters)|sections,? chapters,? affinity groups,? (?:and )?student branches/i.test(text)) {
    source.relevant_units.forEach((unit) => units.add(unit));
  }
  return [...units].filter((unit) => source.relevant_units.includes(unit));
}

function statusFor(text: string, opens: string | null, deadline: string | null) {
  const today = new Date().toISOString().slice(0, 10);
  if (deadline && deadline < today) return "closed" as const;
  if (opens && opens > today) return "upcoming" as const;
  if (CLOSED_SIGNAL.test(text)) return "closed" as const;
  if (OPEN_SIGNAL.test(text) && (!deadline || deadline >= today)) return "open" as const;
  return "unverified" as const;
}

function programBlocks(text: string) {
  const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
  const starts = lines.map((line, index) => FUNDING_SIGNAL.test(line) && line.length <= 140 && !/[.!?]$/.test(line) ? index : -1).filter((index) => index >= 0);
  if (!starts.length) return [];
  return starts.slice(0, 12).map((start, offset) => {
    const end = starts[offset + 1] ?? Math.min(lines.length, start + 24);
    return { title: lines[start].replace(/^#+\s*/, ""), text: lines.slice(start, Math.min(end, start + 24)).join("\n") };
  });
}

function normalizeTitle(title: string) {
  return title.replace(/\s+/g, " ").replace(/^[•*-]+\s*/, "").trim().slice(0, 180);
}

function spsChapterFunding(
  source: FundingSource,
  pageUrl: string,
  pageText: string,
  links: string[],
): ExtractedOpportunity[] | null {
  if (source.funding_organization !== "IEEE Signal Processing Society") return null;
  if (!/\/community-involvement\/chapter-resources\/?$/i.test(new URL(pageUrl).pathname)) return null;

  const speaker = pageText.match(/Speaker Expenses\s+([\s\S]*?)(?=Additional Chapter Support|Student Branch Chapter Support)/i)?.[1]?.trim();
  const studentBranch = pageText.match(/Student Branch Chapter Support\s+([\s\S]*?)(?=Student Branch Chapter Growth Reward|IEEE Signal Processing Society)/i)?.[1]?.trim();
  if (!speaker || !studentBranch || !/up to \$3,500/i.test(speaker) || !/eligible for \$500 annually/i.test(studentBranch)) return null;

  const sbcApplication = links.find((link) => link === "https://app.smartsheet.com/b/form/7b10c64ace744504b37e3379e237a408") ?? null;
  const common = {
    funding_organization: source.funding_organization,
    eligible_units: [] as FundingUnit[],
    collaboration_units: ["SB"] as FundingUnit[],
    currency: "USD",
    application_opens_on: null,
    application_deadline: null,
    status: "unverified" as const,
    is_recurring_program: true,
    cycle_identifier: "recurring",
    raw_metadata: {
      extractor: "ieee-sps-chapter-funding-v1",
      verification: "source_evidence",
      conditions: "Available only through an SPS Chapter or SPS Student Branch Chapter; ISIMA has no SPS chapter.",
    },
  };
  return [
    {
      ...common,
      title: "Speaker Expenses",
      description: speaker.replace(/\s+/g, " ").slice(0, 700),
      funding_amount: 3500,
      eligibility_requirements: "SPS Chapters and SPS Student Branch Chapters scheduling pre-approved Society-appointed or invited speakers.",
      official_announcement_url: pageUrl,
      official_application_url: null,
      unique_identifier: "ieee-sps-speaker-expenses|recurring",
      program_identifier: "ieee-sps-speaker-expenses",
      source_evidence: [
        { url: pageUrl, excerpt: `Speaker Expenses ${speaker}`.replace(/\s+/g, " ").slice(0, 520), fields: ["title", "description", "funding_amount", "eligible_units"] },
      ],
    },
    {
      ...common,
      title: "Student Branch Chapter Support",
      description: studentBranch.replace(/\s+/g, " ").slice(0, 700),
      funding_amount: 500,
      eligibility_requirements: "IEEE Signal Processing Society Student Branch Chapters.",
      official_announcement_url: pageUrl,
      official_application_url: sbcApplication,
      unique_identifier: "ieee-sps-student-branch-chapter-support|recurring",
      program_identifier: "ieee-sps-student-branch-chapter-support",
      source_evidence: [
        { url: pageUrl, excerpt: `Student Branch Chapter Support ${studentBranch}`.replace(/\s+/g, " ").slice(0, 520), fields: ["title", "description", "funding_amount", "eligible_units", "official_application_url"] },
      ],
    },
  ];
}

export function extractHtmlOpportunities(source: FundingSource, pageUrl: string, html: string): ExtractedOpportunity[] {
  const pageText = textFromHtml(html);
  const links = extractLinks(html, new URL(pageUrl));
  const spsFunding = spsChapterFunding(source, pageUrl, pageText, links);
  if (spsFunding) return spsFunding;
  const blocks = programBlocks(pageText);
  const pageHeading = htmlTitle(html);
  const candidates = blocks.length ? blocks : FUNDING_SIGNAL.test(pageText) ? [{ title: pageHeading, text: pageText.slice(0, 6000) }] : [];
  const results: ExtractedOpportunity[] = [];

  for (const candidate of candidates) {
    const title = normalizeTitle(candidate.title);
    if (title.length < 5 || !FUNDING_SIGNAL.test(candidate.text) || !ELIGIBILITY_SIGNAL.test(candidate.text)) continue;
    if (/\bavailable\b.*\bmaximum\b/i.test(title)) continue;
    if (!/(program|initiative grants?|start-up grants?|chapter grants?|student (?:branch )?chapter funding|funding\s*(?:(?:&|and)\s*)?(?:opportunities|support|available|levels|form)|financial support|call for proposals?)/i.test(title)) continue;
    const formProgram = /funding form/i.test(title) && /Women in Engineering/i.test(source.funding_organization);
    if (candidate.text.replace(/\s+/g, " ").length < 90 && !formProgram) continue;
    const eligibleUnits = classifyUnits(`${source.funding_organization}\n${candidate.text}`, source);
    if (!eligibleUnits.length) continue;
    const opening = labelledDate(candidate.text, /(?:applications?\s+(?:re)?open|opening date|opens?|reopens?)/i);
    let deadline = labelledDate(candidate.text, /(?:(?:application|submission|proposal)?\s*deadline|closes?(?:\s+on)?)/i);
    if (opening && deadline === opening && /\breopens?\b/i.test(candidate.text)) deadline = null;
    const money = amount(candidate.text);
    const applicationUrl = links.find((link) => /apply|application|proposal|request-form|smartsheet|foundant/i.test(link)) ?? null;
    const recurring = RECURRING_SIGNAL.test(candidate.text) || /\breopens?\b/i.test(candidate.text) || formProgram || /Chapter (?:Start-Up|Initiative) Grants?/i.test(title);
    if (money.funding_amount === null && !(applicationUrl && recurring)) continue;
    const programIdentifier = createHash("sha256").update(`${source.funding_organization}|${title}`.toLowerCase()).digest("hex").slice(0, 32);
    const cycle = deadline?.slice(0, 4) ?? opening?.slice(0, 4) ?? (recurring ? "recurring" : null);
    const identifierBasis = /Chapter (?:Start-Up|Initiative) Grants?/i.test(title) ? pageUrl : (cycle ?? pageUrl);
    const identifier = createHash("sha256").update(`${programIdentifier}|${identifierBasis}`).digest("hex");
    const eligibilityMatch = candidate.text.match(/(?:eligibility|eligible|who can apply)[\s:–-]*([^\n]{20,500})/i);
    const description = candidate.text.replace(/\s+/g, " ").slice(0, 700);
    const support = evidence(pageText, pageUrl, FUNDING_SIGNAL, ["title", "description"]);
    const eligibilityEvidence = evidence(pageText, pageUrl, ELIGIBILITY_SIGNAL, ["eligible_units", "eligibility_requirements"]);
    const monetaryEvidence = money.funding_amount === null ? null : evidence(pageText, pageUrl, /(?:USD\s*)?\$\s?[\d,]+|[\d,]+\s*USD/i, ["funding_amount", "currency"]);
    results.push({
      title, description, funding_organization: source.funding_organization,
      eligible_units: eligibleUnits, collaboration_units: [], ...money, application_opens_on: opening,
      application_deadline: deadline, eligibility_requirements: eligibilityMatch?.[1]?.trim() ?? null,
      official_announcement_url: pageUrl, official_application_url: applicationUrl,
      status: statusFor(candidate.text, opening, deadline), unique_identifier: identifier,
      is_recurring_program: recurring, program_identifier: recurring ? programIdentifier : null,
      cycle_identifier: cycle, source_evidence: [support, eligibilityEvidence, monetaryEvidence].filter((item) => item !== null),
      raw_metadata: { extractor: "conservative-html-v1", page_title: pageHeading, verification: "source_evidence" },
    });
  }
  return [...new Map(results.map((item) => [item.unique_identifier, item])).values()];
}

export function extractRssItems(source: FundingSource, feedUrl: string, xml: string) {
  const items = [...xml.matchAll(/<(?:item|entry)\b[^>]*>([\s\S]*?)<\/(?:item|entry)>/gi)];
  return items.flatMap(([, item]) => {
    const title = item.match(/<title\b[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i)?.[1] ?? "";
    const link = item.match(/<link\b[^>]*href=["']([^"']+)/i)?.[1] ?? item.match(/<link\b[^>]*>([^<]+)/i)?.[1] ?? feedUrl;
    const description = item.match(/<(?:description|summary|content)\b[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/(?:description|summary|content)>/i)?.[1] ?? "";
    return extractHtmlOpportunities(source, new URL(link.trim(), feedUrl).href, `<h1>${title}</h1>${description}`);
  });
}
