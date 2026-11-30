export type ContributionCsvRecord = {
  line: number; fullName: string; ieeeId: string; category: string;
  points: number | null; contributionDate: string; reason: string; externalId: string;
};

function rows(input: string) {
  const result: string[][] = []; let row: string[] = []; let field = ""; let quoted = false;
  for (let i = 0; i < input.length; i += 1) {
    const c = input[i];
    if (quoted) {
      if (c === '"' && input[i + 1] === '"') { field += '"'; i += 1; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"' && field === "") quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n") { row.push(field.replace(/\r$/, "")); result.push(row); row = []; field = ""; }
    else field += c;
  }
  if (quoted) throw new Error("CSV contains an unclosed quoted value.");
  if (field || row.length) { row.push(field.replace(/\r$/, "")); result.push(row); }
  return result;
}

export function parseContributionCsv(input: string) {
  const issues: Array<{ line: number; message: string }> = []; let parsed: string[][];
  try { parsed = rows(input.replace(/^\uFEFF/, "")); }
  catch (error) { return { issues: [{ line: 1, message: error instanceof Error ? error.message : "Invalid CSV." }], records: [] as ContributionCsvRecord[] }; }
  const expected = ["full_name", "ieee_id", "category", "points", "contribution_date", "reason", "external_id"];
  const header = parsed[0]?.map((value) => value.trim().toLowerCase());
  if (!header || header.join(",") !== expected.join(",")) return { issues: [{ line: 1, message: `Header must be exactly ${expected.join(",")}.` }], records: [] as ContributionCsvRecord[] };
  const records: ContributionCsvRecord[] = []; const seen = new Set<string>();
  parsed.slice(1).forEach((columns, index) => {
    const line = index + 2;
    if (columns.every((value) => !value.trim())) return;
    if (columns.length !== 7) { issues.push({ line, message: "Record must contain seven columns." }); return; }
    const [fullName, ieeeId, category, pointsText, contributionDate, reason, externalId] = columns.map((value) => value.trim());
    const points = pointsText === "" ? null : Number(pointsText);
    if (!fullName || !ieeeId || !category || !/^\d{4}-\d{2}-\d{2}$/.test(contributionDate)) { issues.push({ line, message: "Name, IEEE ID, category and a YYYY-MM-DD date are required." }); return; }
    if (points !== null && (!Number.isInteger(points) || points < -32768 || points > 32767)) { issues.push({ line, message: "Points must be a whole number between -32768 and 32767." }); return; }
    const key = externalId || `${ieeeId}|${category.toLowerCase()}|${contributionDate}|${pointsText}|${reason}`;
    if (seen.has(key)) { issues.push({ line, message: "Duplicate contribution in this file." }); return; }
    seen.add(key); records.push({ line, fullName, ieeeId, category, points, contributionDate, reason, externalId });
  });
  return { issues, records };
}

function csv(value: string | number) { return `"${String(value).replaceAll('"', '""')}"`; }
export function serializeRankingsCsv(rows: Array<{ rank: number; memberName: string; ieeeId: string; totalPoints: number }>) {
  return ["rank,member_name,ieee_id,total_points", ...rows.map((row) => [row.rank, row.memberName, row.ieeeId, row.totalPoints].map(csv).join(","))].join("\r\n");
}

