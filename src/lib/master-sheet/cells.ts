// Reading Excel cell values (exceljs) into clean values. Each reader returns undefined for a blank cell and throws
// CellError with a plain message for a bad one; import.ts turns that into "Sheet, row N: message".

export class CellError extends Error {}

/** exceljs value → plain value: formulas give their result, rich text / hyperlinks their text. */
function raw(v: unknown): unknown {
  if (v === null || v === undefined) return undefined;
  if (typeof v === "object" && !(v instanceof Date)) {
    const o = v as Record<string, unknown>;
    if ("result" in o) return raw(o.result);
    if ("richText" in o && Array.isArray(o.richText)) return (o.richText as { text: string }[]).map((t) => t.text).join("");
    if ("text" in o) return raw(o.text);
    if ("error" in o) throw new CellError(`has an Excel error (${String(o.error)})`);
    return undefined;
  }
  return v;
}

export function text(v: unknown, max = 500): string | undefined {
  const r = raw(v);
  if (r === undefined) return undefined;
  const s = (r instanceof Date ? r.toISOString().slice(0, 10) : String(r)).replace(/\r\n?/g, "\n").trim();
  if (!s) return undefined;
  if (s.length > max) throw new CellError(`is too long (max ${max} characters)`);
  return s;
}

/** Comma / new-line separated list → unique trimmed items. */
export function list(v: unknown): string[] | undefined {
  const s = text(v, 4000);
  return s === undefined ? undefined : [...new Set(s.split(/[\n,]/).map((x) => x.trim()).filter(Boolean))];
}

export function num(v: unknown, opts: { min?: number; max?: number; int?: boolean } = {}): number | undefined {
  const r = raw(v);
  if (r === undefined || (typeof r === "string" && !r.trim())) return undefined;
  const n = typeof r === "number" ? r : Number(String(r).replace(/[,₹\s]/g, "").replace(/^(INR|Rs\.?)/i, ""));
  if (!Number.isFinite(n)) throw new CellError(`"${String(r)}" is not a number`);
  if (opts.int && !Number.isInteger(n)) throw new CellError("must be a whole number");
  if (opts.min !== undefined && n < opts.min) throw new CellError(`must be at least ${opts.min}`);
  if (opts.max !== undefined && n > opts.max) throw new CellError(`must be at most ${opts.max}`);
  return Math.round(n * 100) / 100;
}

export function yesNo(v: unknown): boolean | undefined {
  const r = raw(v);
  if (r === undefined) return undefined;
  if (typeof r === "boolean") return r;
  const s = String(r).trim().toLowerCase();
  if (!s) return undefined;
  if (["yes", "y", "true", "1", "active"].includes(s)) return true;
  if (["no", "n", "false", "0", "inactive"].includes(s)) return false;
  throw new CellError(`"${String(r)}" should be Yes or No`);
}

/** Case-insensitive pick from allowed values; also accepts "MAP: breakfast + dinner" style labels by their first word. */
export function pick<T extends string>(v: unknown, allowed: readonly T[], what: string): T | undefined {
  const s = text(v);
  if (s === undefined) return undefined;
  const hit = allowed.find((a) => a.toLowerCase() === s.toLowerCase()) ?? allowed.find((a) => a.toLowerCase() === s.split(/[\s:]/)[0].toLowerCase());
  if (!hit) throw new CellError(`"${s}" is not a ${what} (use ${allowed.join(", ")})`);
  return hit;
}

/** "12:00", "9:30", "12 pm", "11:30 AM", or an Excel time → "HH:MM". */
export function time(v: unknown): string | undefined {
  const r = raw(v);
  if (r === undefined) return undefined;
  const two = (n: number) => String(n).padStart(2, "0");
  if (r instanceof Date) return `${two(r.getUTCHours())}:${two(r.getUTCMinutes())}`;
  if (typeof r === "number" && r >= 0 && r < 1) {
    const mins = Math.round(r * 24 * 60);
    return `${two(Math.floor(mins / 60) % 24)}:${two(mins % 60)}`;
  }
  const s = String(r).trim().toLowerCase();
  if (!s) return undefined;
  const m = s.match(/^(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?$/);
  if (!m) throw new CellError(`"${String(r)}" is not a time (use e.g. 12:00)`);
  let h = +m[1];
  const min = m[2] ? +m[2] : 0;
  if (m[3] === "pm" && h < 12) h += 12;
  if (m[3] === "am" && h === 12) h = 0;
  if (h > 23 || min > 59) throw new CellError(`"${String(r)}" is not a time (use e.g. 12:00)`);
  return `${two(h)}:${two(min)}`;
}
