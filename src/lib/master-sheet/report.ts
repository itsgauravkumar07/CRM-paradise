// What a master-sheet check / import returns to the browser. Client-safe.

export type SheetIssue = { sheet: string; row: number; message: string };
export type SheetCount = { sheet: string; rows: number; add: number; change: number; same: number };

export type ImportReport = {
  /** Original file name, echoed back for the summary */
  file: string;
  counts: SheetCount[];
  /** Block the import until fixed */
  errors: SheetIssue[];
  /** Imported anyway, but worth a look (new city, changed in the app since the download, ignored cells…) */
  warnings: SheetIssue[];
  /** Total rows that would be added or changed */
  changes: number;
  /** Set after a real import */
  applied?: boolean;
  /** Plain message for problems with the file itself (not a row) */
  fatal?: string;
};

/** Errors / warnings beyond this are counted but not listed. */
export const MAX_LISTED_ISSUES = 300;
