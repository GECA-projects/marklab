import * as XLSX from "xlsx";

export interface ParsedRosterRow {
  rollNo: string;
  name: string;
  email: string;
  batchName: string;
}

function normalizeHeader(header: string): string {
  return header.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function pickField(
  row: Record<string, unknown>,
  candidates: readonly string[],
): string {
  for (const [key, value] of Object.entries(row)) {
    if (candidates.includes(normalizeHeader(key))) {
      return String(value ?? "").trim();
    }
  }
  return "";
}

export function parseRosterSpreadsheet(buffer: ArrayBuffer): {
  rows: ParsedRosterRow[];
  errors: string[];
} {
  const workbook = XLSX.read(buffer, { type: "array" });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    return { rows: [], errors: ["Spreadsheet contains no sheets."] };
  }

  const sheet = workbook.Sheets[firstSheetName]!;
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: "",
  });

  if (rawRows.length === 0) {
    return { rows: [], errors: ["Spreadsheet has no data rows."] };
  }

  const rows: ParsedRosterRow[] = [];
  const errors: string[] = [];

  rawRows.forEach((raw, idx) => {
    const lineNo = idx + 2; // 1-indexed header + row offset
    const rollNo = pickField(raw, ["rollno", "rollnumber", "roll", "id"]);
    const name = pickField(raw, ["name", "studentname", "fullname"]);
    const email = pickField(raw, [
      "email",
      "collegeemail",
      "emailid",
      "studentemail",
    ]).toLowerCase();
    const batchName = pickField(raw, ["batch", "batchname", "labbatch"]);

    if (!rollNo && !name && !email && !batchName) {
      return; // ignore blank trailing lines
    }

    if (!rollNo || !name || !email || !batchName) {
      errors.push(
        `Row ${lineNo}: missing required column (needs Roll No, Name, Email, Batch).`,
      );
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.push(`Row ${lineNo}: invalid email "${email}".`);
      return;
    }

    rows.push({ rollNo, name, email, batchName });
  });

  return { rows, errors };
}

export function buildSampleRosterCsv(): string {
  return [
    "Roll No,Name,Email,Batch",
    "bt25f06f001,Aarav Patil,bt25f06f001@geca.ac.in,Batch A",
    "bt25f06f002,Sneha Joshi,bt25f06f002@geca.ac.in,Batch B",
    "bt25f06f003,Rohan Kulkarni,bt25f06f003@geca.ac.in,Batch C",
  ].join("\n");
}
