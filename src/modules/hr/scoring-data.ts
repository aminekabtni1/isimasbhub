import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { PointTransaction, RankingRow, ScoreMember, ScoringRule } from "@/modules/hr/scoring-types";

function one<T>(value: T | T[] | null): T | null { return Array.isArray(value) ? (value[0] ?? null) : value; }

export async function getScoringRules(mandateId: string): Promise<ScoringRule[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("scoring_rules").select("id, name, default_points, is_active").eq("mandate_id", mandateId).order("name");
  return (data ?? []).map((rule) => ({ id: rule.id, name: rule.name, defaultPoints: rule.default_points, isActive: rule.is_active }));
}

export async function getScoreMembers(mandateId: string): Promise<ScoreMember[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("mandate_members").select("member:members!inner(id, full_name, ieee_id)").eq("mandate_id", mandateId);
  return (data ?? []).flatMap((row) => { const member = one(row.member); return member ? [{ id: member.id, fullName: member.full_name, ieeeId: member.ieee_id }] : []; }).sort((a, b) => a.fullName.localeCompare(b.fullName));
}

export async function getPointTransactions(mandateId: string, memberId?: string): Promise<PointTransaction[]> {
  const supabase = await createClient();
  let query = supabase.from("point_transactions").select("id, member_id, category_name, points, contribution_date, source, reason, created_at, member:members!inner(full_name, ieee_id), event:events(name)").eq("mandate_id", mandateId).order("contribution_date", { ascending: false }).order("created_at", { ascending: false });
  if (memberId) query = query.eq("member_id", memberId);
  const { data } = await query;
  return (data ?? []).flatMap((row) => { const member = one(row.member); const event = one(row.event); return member ? [{ id: row.id, memberId: row.member_id, memberName: member.full_name, ieeeId: member.ieee_id, categoryName: row.category_name, points: row.points, contributionDate: row.contribution_date, source: row.source, reason: row.reason, eventName: event?.name ?? null, createdAt: row.created_at }] : []; });
}

export function getPeriodBounds(period: string, year: number) {
  if (period === "annual") return { from: "0001-01-01", to: "9999-12-31", label: "Selected mandate annual" };
  const month = /^month-(\d{1,2})$/.exec(period)?.[1];
  if (month) { const m = Number(month); const last = new Date(Date.UTC(year, m, 0)).getUTCDate(); return { from: `${year}-${String(m).padStart(2, "0")}-01`, to: `${year}-${String(m).padStart(2, "0")}-${last}`, label: new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(year, m - 1, 1))) }; }
  const quarter = /^q([1-4])$/.exec(period)?.[1]; const q = Number(quarter || 1); const start = (q - 1) * 3 + 1; const end = start + 2; const last = new Date(Date.UTC(year, end, 0)).getUTCDate();
  return { from: `${year}-${String(start).padStart(2, "0")}-01`, to: `${year}-${String(end).padStart(2, "0")}-${last}`, label: `Calendar Q${q} ${year}` };
}

export async function getRankings(mandateId: string, from: string, to: string, search = ""): Promise<RankingRow[]> {
  const [members, transactions] = await Promise.all([getScoreMembers(mandateId), getPointTransactions(mandateId)]);
  const totals = new Map<string, number>();
  transactions.filter((item) => item.contributionDate >= from && item.contributionDate <= to).forEach((item) => totals.set(item.memberId, (totals.get(item.memberId) ?? 0) + item.points));
  const needle = search.trim().toLocaleLowerCase(); let rank = 0; let previous: number | null = null;
  return members.filter((member) => !needle || member.fullName.toLocaleLowerCase().includes(needle) || member.ieeeId.toLocaleLowerCase().includes(needle)).map((member) => ({ ...member, rank: 0, totalPoints: totals.get(member.id) ?? 0 })).sort((a, b) => b.totalPoints - a.totalPoints || a.fullName.localeCompare(b.fullName)).map((row, index) => { if (previous !== row.totalPoints) rank = index + 1; previous = row.totalPoints; return { ...row, rank }; });
}
