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

export function parseAttendanceCsv(input: string): MemberCsvPreview {
  const issues: CsvValidationIssue[] = [];
  let rows: string[][];
  try {
    rows = parseCsvRows(input.replace(/^\uFEFF/, ""));
  } catch (error) {
    return { issues: [{ line: 1, message: error instanceof Error ? error.message : "Invalid CSV." }], records: [] };
  }
  const header = rows[0]?.map((value) => value.trim().toLowerCase());
  if (!header || header.length !== 2 || header[0] !== "full_name" || header[1] !== "ieee_id") {
    return { issues: [{ line: 1, message: "Header must be exactly full_name,ieee_id." }], records: [] };
  }
  const records: CsvMemberRecord[] = [];
  const seen = new Set<string>();
  rows.slice(1).forEach((columns, rowIndex) => {
    const line = rowIndex + 2;
    if (columns.every((value) => value.trim() === "")) return;
    if (columns.length !== 2) {
      issues.push({ line, message: "Record must contain exactly two columns." });
      return;
    }
    const fullName = columns[0].trim();
    const ieeeId = columns[1].trim();
    if (!fullName && !ieeeId) {
      issues.push({ line, message: "Provide a full name, an IEEE ID, or both." });
      return;
    }
    const key = `${normalizeMemberName(fullName)}\u0000${ieeeId}`;
    if (seen.has(key)) {
      issues.push({ line, message: "This attendee is duplicated in the file." });
      return;
    }
    seen.add(key);
    records.push({ fullName, ieeeId, line });
  });
  return { issues, records };
}

export function serializeAttendanceCsv(records: Array<{ fullName: string; ieeeId: string | null }>) {
  return ["full_name,ieee_id", ...records.map((record) =>
    `${escapeCsvValue(record.fullName)},${escapeCsvValue(record.ieeeId ?? "")}`,
  )].join("\r\n");
}

export function parseConfigurableAttendanceCsv(input: string, fields: Array<{ id: string; label: string; type?: string }>) {
  let rows: string[][];
  try { rows = parseCsvRows(input.replace(/^\uFEFF/, "")); } catch (error) { return { issues: [{ line: 1, message: error instanceof Error ? error.message : "Invalid CSV." }], records: [] }; }
  const expected = ["full_name", "ieee_id", ...fields.map((field) => field.label)];
  const header = rows[0]?.map((value) => value.trim());
  if (!header || header.length !== expected.length || header.some((value, index) => value.toLocaleLowerCase() !== expected[index].toLocaleLowerCase())) return { issues: [{ line: 1, message: `Header must be ${expected.join(",")}.` }], records: [] };
  const issues: CsvValidationIssue[] = []; const records: Array<CsvMemberRecord & { customResponses: Array<{ fieldId: string; value: string | boolean }> }> = [];
  rows.slice(1).forEach((columns, rowIndex) => { const line=rowIndex+2; if(columns.every((value)=>!value.trim())) return; if(columns.length!==expected.length){issues.push({line,message:`Record must contain ${expected.length} columns.`});return;} const fullName=columns[0].trim(),ieeeId=columns[1].trim(); if(!fullName&&!ieeeId){issues.push({line,message:"Provide a full name, an IEEE ID, or both."});return;} records.push({fullName,ieeeId,line,customResponses:fields.map((field,index)=>({fieldId:field.id,value:field.type==="checkbox"?columns[index+2].trim().toLocaleLowerCase()==="true":columns[index+2].trim()}))}); });
  return { issues, records };
}

export function serializeConfigurableAttendanceCsv(records: Array<{ fullName: string; ieeeId: string | null; responses: Array<{ fieldId: string; value: string | boolean }> }>, fields: Array<{ id: string; label: string }>) {
  return [["full_name","ieee_id",...fields.map((field)=>field.label)].map(escapeCsvValue).join(","), ...records.map((record)=>[record.fullName,record.ieeeId??"",...fields.map((field)=>{const value=record.responses.find((response)=>response.fieldId===field.id)?.value; return typeof value==="boolean"?(value?"true":"false"):value??"";})].map((value)=>escapeCsvValue(String(value))).join(","))].join("\r\n");
}

export function normalizeMemberName(value: string) {
  return value.trim().replace(/\s+/g, " ").toLocaleLowerCase();
}
