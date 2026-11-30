import type { MemberIdentity } from "@/modules/hr/types";

export const NAME_SIMILARITY_THRESHOLD = 0.85;
export const ID_SIMILARITY_THRESHOLD = 0.75;

export function normalizePersonName(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function normalizeIeeeId(value: string) {
  return value.trim().toLocaleLowerCase().replace(/[^a-z0-9]/g, "");
}

export function similarity(leftValue: string, rightValue: string) {
  if (leftValue === rightValue) return 1;
  if (!leftValue || !rightValue) return 0;

  const previous = Array.from({ length: rightValue.length + 1 }, (_, index) => index);

  for (let leftIndex = 1; leftIndex <= leftValue.length; leftIndex += 1) {
    const current = [leftIndex];

    for (let rightIndex = 1; rightIndex <= rightValue.length; rightIndex += 1) {
      const substitutionCost =
        leftValue[leftIndex - 1] === rightValue[rightIndex - 1] ? 0 : 1;
      current[rightIndex] = Math.min(
        current[rightIndex - 1] + 1,
        previous[rightIndex] + 1,
        previous[rightIndex - 1] + substitutionCost,
      );
    }

    previous.splice(0, previous.length, ...current);
  }

  return 1 - previous[rightValue.length] / Math.max(leftValue.length, rightValue.length);
}

export type MatchDecision = {
  idSimilarity: number | null;
  matchedMemberId: string | null;
  nameSimilarity: number | null;
  reason: string;
  status: "auto_confirmed" | "pending" | "unmatched";
};

export function matchAttendanceIdentity(
  input: { fullName: string; ieeeId: string },
  members: MemberIdentity[],
): MatchDecision {
  const normalizedName = normalizePersonName(input.fullName);
  const normalizedId = normalizeIeeeId(input.ieeeId);
  const scores = members
    .map((member) => ({
      id: similarity(normalizedId, normalizeIeeeId(member.ieeeId)),
      member,
      name: similarity(normalizedName, normalizePersonName(member.fullName)),
    }))
    .sort((left, right) => right.name + right.id - (left.name + left.id));
  const exactId = scores.find((candidate) => candidate.id === 1);

  if (exactId && exactId.name >= NAME_SIMILARITY_THRESHOLD) {
    return {
      idSimilarity: exactId.id,
      matchedMemberId: exactId.member.id,
      nameSimilarity: exactId.name,
      reason: "Exact IEEE ID and high name similarity.",
      status: "auto_confirmed",
    };
  }

  if (exactId) {
    return {
      idSimilarity: exactId.id,
      matchedMemberId: exactId.member.id,
      nameSimilarity: exactId.name,
      reason: "Exact IEEE ID conflicts with the submitted name.",
      status: "pending",
    };
  }

  const plausible = scores.filter(
    (candidate) =>
      candidate.name >= NAME_SIMILARITY_THRESHOLD ||
      candidate.id >= ID_SIMILARITY_THRESHOLD,
  );
  const best = plausible[0];

  if (!best) {
    return {
      idSimilarity: null,
      matchedMemberId: null,
      nameSimilarity: null,
      reason: "No sufficiently similar member identity was found.",
      status: "unmatched",
    };
  }

  const ambiguous = plausible.filter(
    (candidate) =>
      Math.abs(candidate.name + candidate.id - (best.name + best.id)) < 0.08,
  ).length > 1;

  return {
    idSimilarity: best.id,
    matchedMemberId: ambiguous ? null : best.member.id,
    nameSimilarity: best.name,
    reason:
      best.name >= NAME_SIMILARITY_THRESHOLD && best.id >= ID_SIMILARITY_THRESHOLD
        ? "Similar IEEE ID and high name similarity require HR verification."
        : ambiguous
          ? "Multiple member identities are similarly plausible."
          : "The submitted name or IEEE ID conflicts with the closest member identity.",
    status: "pending",
  };
}
