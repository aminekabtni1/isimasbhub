export type ScoringRule = { id: string; name: string; defaultPoints: number; isActive: boolean };
export type ScoreMember = { id: string; fullName: string; ieeeId: string };
export type PointTransaction = {
  id: string; memberId: string; memberName: string; ieeeId: string; categoryName: string;
  points: number; contributionDate: string; source: string; reason: string | null;
  eventName: string | null; createdAt: string;
};
export type RankingRow = ScoreMember & { rank: number; totalPoints: number };
export type ScoringActionState = { status: "idle" | "success" | "error"; message?: string };

