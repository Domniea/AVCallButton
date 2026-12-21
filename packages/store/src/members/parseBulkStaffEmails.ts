/** Soft cap so one paste doesn't hammer SES / lookups. */
export const BULK_STAFF_EMAIL_CAP = 40;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeStaffEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function isPlausibleStaffEmail(value: string): boolean {
  return EMAIL_RE.test(normalizeStaffEmail(value));
}

function stripCellQuotes(value: string): string {
  return value.trim().replace(/^["']|["']$/g, "");
}

/**
 * Split paste/CSV into candidate tokens.
 * Handles newlines, commas, semicolons, spaces, and a leading CSV header of `email`.
 * For CSV-ish rows, keeps every email-looking cell (or the first cell when none match).
 */
export function tokenizeBulkStaffInput(raw: string): string[] {
  const text = raw.replace(/^\uFEFF/, "").trim();
  if (!text) return [];

  const lines = text.split(/\r?\n/);
  const tokens: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]?.trim() ?? "";
    if (!line) continue;

    // Drop a single header row: email,Email Address, etc.
    if (i === 0 && /^email(\s|$|,|;)/i.test(line) && !line.includes("@")) {
      continue;
    }

    const cells = line
      .split(/[,;\s]+/)
      .map(stripCellQuotes)
      .filter(Boolean);
    if (cells.length === 0) continue;

    const emailCells = cells.filter((c) => isPlausibleStaffEmail(c));
    if (emailCells.length > 0) {
      tokens.push(...emailCells);
      continue;
    }

    // Preserve invalid tokens for preview (first cell of the row).
    tokens.push(cells[0]!);
  }

  return tokens;
}

export type ParsedBulkStaffEmails = {
  emails: string[];
  invalid: string[];
  duplicatesRemoved: number;
  truncated: boolean;
};

/** Parse paste/CSV into unique normalized emails (capped). */
export function parseBulkStaffEmails(raw: string): ParsedBulkStaffEmails {
  const seen = new Set<string>();
  const emails: string[] = [];
  const invalid: string[] = [];
  let duplicatesRemoved = 0;

  for (const token of tokenizeBulkStaffInput(raw)) {
    const trimmed = token.trim();
    if (!trimmed) continue;
    const email = normalizeStaffEmail(trimmed);
    if (!isPlausibleStaffEmail(email)) {
      invalid.push(trimmed);
      continue;
    }
    if (seen.has(email)) {
      duplicatesRemoved += 1;
      continue;
    }
    seen.add(email);
    emails.push(email);
  }

  const truncated = emails.length > BULK_STAFF_EMAIL_CAP;
  return {
    emails: truncated ? emails.slice(0, BULK_STAFF_EMAIL_CAP) : emails,
    invalid,
    duplicatesRemoved,
    truncated,
  };
}
