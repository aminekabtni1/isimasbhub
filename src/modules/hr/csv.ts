export type CsvMemberRecord = {
  fullName: string;
  ieeeId: string;
  line: number;
};

export type CsvValidationIssue = {
  line: number;
  message: string;
};

export type MemberCsvPreview = {
  issues: CsvValidationIssue[];
  records: CsvMemberRecord[];
};

function parseCsvRows(input: string) {
  const rows: string[][] = [];
  let field = "";
  let row: string[] = [];
  let quoted = false;

  for (let index = 0; index < input.length; index += 1) {
    const character = input[index];

    if (quoted) {
      if (character === '"' && input[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
      continue;
    }

    if (character === '"' && field.length === 0) {
      quoted = true;
    } else if (character === ",") {
      row.push(field);
      field = "";
    } else if (character === "\n") {
      row.push(field.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += character;
    }
  }

  if (quoted) {
    throw new Error("CSV contains an unclosed quoted value.");
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.replace(/\r$/, ""));
    rows.push(row);
  }

  return rows;
}

export function parseMemberCsv(input: string): MemberCsvPreview {
  const issues: CsvValidationIssue[] = [];
  let rows: string[][];

  try {
    rows = parseCsvRows(input.replace(/^\uFEFF/, ""));
  } catch (error) {
    return {
      issues: [{ line: 1, message: error instanceof Error ? error.message : "Invalid CSV." }],
      records: [],
    };
  }

  const header = rows[0]?.map((value) => value.trim().toLowerCase());

  if (!header || header.length !== 2 || header[0] !== "full_name" || header[1] !== "ieee_id") {
    return {
      issues: [{ line: 1, message: "Header must be exactly full_name,ieee_id." }],
      records: [],
    };
  }

  const records: CsvMemberRecord[] = [];
  const seenIeeeIds = new Set<string>();

  rows.slice(1).forEach((columns, rowIndex) => {
    const line = rowIndex + 2;

    if (columns.every((value) => value.trim() === "")) {
      return;
    }

    if (columns.length !== 2) {
      issues.push({ line, message: "Record must contain exactly two columns." });
      return;
    }

    const fullName = columns[0].trim();
    const ieeeId = columns[1].trim();

    if (!fullName || !ieeeId) {
      issues.push({ line, message: "Full name and IEEE ID are required." });
      return;
    }

    if (seenIeeeIds.has(ieeeId)) {
      issues.push({ line, message: `IEEE ID ${ieeeId} is duplicated in this file.` });
      return;
    }

    seenIeeeIds.add(ieeeId);
    records.push({ fullName, ieeeId, line });
  });

  return { issues, records };
}

function escapeCsvValue(value: string) {
  return `"${value.replaceAll('"', '""')}"`;
}

export function serializeMemberCsv(
  members: Array<{ fullName: string; ieeeId: string }>,
) {
  const rows = members.map(
    (member) => `${escapeCsvValue(member.fullName)},${escapeCsvValue(member.ieeeId)}`,
  );

  return ["full_name,ieee_id", ...rows].join("\r\n");
}

export function normalizeMemberName(value: string) {
  return value.trim().replace(/\s+/g, " ").toLocaleLowerCase();
}
