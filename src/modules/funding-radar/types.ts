export const FUNDING_UNITS = ["SB", "CS", "CIS", "RAS", "WIE"] as const;
export type FundingUnit = (typeof FUNDING_UNITS)[number];
export type OpportunityStatus = "upcoming" | "open" | "closed" | "unverified";

export interface FundingSource {
  id: string;
  name: string;
  official_url: string;
  funding_organization: string;
  relevant_units: FundingUnit[];
  source_type: "website" | "rss" | "announcement_platform";
  monitoring_mode: "automated" | "manual";
  crawler_config: { adapter?: "html" | "rss"; max_pages?: number; follow_patterns?: string[] };
}

export interface SourceEvidence {
  url: string;
  excerpt: string;
  fields: string[];
}

export interface ExtractedOpportunity {
  title: string;
  description: string;
  funding_organization: string;
  eligible_units: FundingUnit[];
  collaboration_units: FundingUnit[];
  funding_amount: number | null;
  currency: string | null;
  application_opens_on: string | null;
  application_deadline: string | null;
  eligibility_requirements: string | null;
  official_announcement_url: string;
  official_application_url: string | null;
  status: OpportunityStatus;
  unique_identifier: string;
  is_recurring_program: boolean;
  program_identifier: string | null;
  cycle_identifier: string | null;
  source_evidence: SourceEvidence[];
  raw_metadata: Record<string, unknown>;
}

export interface CrawlReport {
  mode: "dry-run" | "persist";
  sourcesChecked: number;
  sourcesSucceeded: number;
  sourcesFailed: number;
  sourcesBlocked: number;
  budgetExceeded: boolean;
  opportunitiesCreated: number;
  opportunitiesUpdated: number;
  duplicateOpportunitiesSkipped: number;
  opportunities: ExtractedOpportunity[];
  failures: Array<{ source: string; reason: string }>;
}

export type PersistenceOutcome = "created" | "updated" | "duplicate";
