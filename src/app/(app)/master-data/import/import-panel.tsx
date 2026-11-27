"use client";
import { useRef, useState, useTransition } from "react";
import { checkMasterSheet, importMasterSheet } from "./actions";
import { Alert, Badge, Button, cx } from "@/components/ui";
import type { ImportReport, SheetIssue } from "@/lib/master-sheet/report";

/** Choose file → Check (nothing saved) → review counts / errors / warnings → Import. */
export function ImportPanel() {
  const [file, setFile] = useState<File | null>(null);
  const [report, setReport] = useState<ImportReport | null>(null);
  const [pending, start] = useTransition();
  const [mode, setMode] = useState<"check" | "import">("check");
  const input = useRef<HTMLInputElement>(null);

  const send = (apply: boolean) => {
    if (!file) return;
    setMode(apply ? "import" : "check");
    start(async () => {
      const fd = new FormData();
      fd.append("file", file);
      try {
        setReport(await (apply ? importMasterSheet(fd) : checkMasterSheet(fd)));
      } catch {
        setReport({ file: file.name, counts: [], errors: [], warnings: [], changes: 0, fatal: "Something went wrong while reading the sheet. Try again; if it keeps failing, send the file to the admin." });
      }
    });
  };
  const reset = () => {
    setFile(null);
    setReport(null);
    if (input.current) input.current.value = "";
  };

  const r = report;
  const ready = r && !r.fatal && !r.applied && !r.errors.length && r.changes > 0;

  return (
    <div className="mt-3 space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={input}
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          onChange={(e) => {
            setFile(e.target.files?.[0] ?? null);
            setReport(null);
          }}
          className="max-w-full text-sm file:mr-3 file:h-9 file:rounded-md file:border file:border-border file:bg-surface file:px-3 file:font-medium hover:file:bg-background"
        />
        <Button type="button" variant="secondary" disabled={!file || pending} onClick={() => send(false)}>
          {pending && mode === "check" ? "Checking…" : "Check sheet"}
        </Button>
      </div>
      {!r && <p className="text-sm text-muted">Checking saves nothing. You&apos;ll see what will be added or changed, and any problems with their row numbers.</p>}

      {r?.fatal && <Alert>{r.fatal}</Alert>}
      {r?.applied && (
        <Alert tone="success">
          Imported {r.file}: {r.changes} row{r.changes === 1 ? "" : "s"} added or changed. The activity log has the details.
        </Alert>
      )}
      {r && !r.fatal && !r.applied && r.changes === 0 && !r.errors.length && (
        <Alert tone="success">Nothing to change: everything in {r.file} already matches the CRM.</Alert>
      )}

      {r && !r.fatal && r.counts.length > 0 && (
        <div className="overflow-x-auto rounded-md border border-border">
          <table className="w-full text-left text-sm">
            <thead className="bg-background/60 text-xs uppercase tracking-wide text-muted">
              <tr>
                <th className="px-3 py-2 font-medium">Tab</th>
                <th className="px-3 py-2 text-right font-medium">Rows</th>
                <th className="px-3 py-2 text-right font-medium">New</th>
                <th className="px-3 py-2 text-right font-medium">Changed</th>
                <th className="px-3 py-2 text-right font-medium">No change</th>
                <th className="px-3 py-2 text-right font-medium">Errors</th>
              </tr>
            </thead>
            <tbody>
              {r.counts.map((c) => {
                const errs = r.errors.filter((e) => e.sheet === c.sheet).length;
                return (
                  <tr key={c.sheet} className="border-t border-border">
                    <td className="px-3 py-2 font-medium">{c.sheet}</td>
                    <td className="px-3 py-2 text-right">{c.rows}</td>
                    <td className={cx("px-3 py-2 text-right", c.add > 0 && "font-semibold text-emerald-700")}>{c.add}</td>
                    <td className={cx("px-3 py-2 text-right", c.change > 0 && "font-semibold text-amber-700")}>{c.change}</td>
                    <td className="px-3 py-2 text-right text-muted">{c.same}</td>
                    <td className={cx("px-3 py-2 text-right", errs > 0 && "font-semibold text-red-700")}>{errs}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {r && r.errors.length > 0 && (
        <Issues title={`Fix ${r.errors.length === 1 ? "this problem" : `these ${r.errors.length} problems`} in the sheet, then check it again. Nothing has been saved.`} items={r.errors} tone="red" />
      )}
      {r && r.warnings.length > 0 && <Issues title="Worth a look (these don't stop the import)" items={r.warnings} tone="amber" />}

      <div className="flex flex-wrap gap-2">
        {ready && (
          <Button type="button" disabled={pending} onClick={() => send(true)}>
            {pending && mode === "import" ? "Importing…" : `Import ${r.changes} change${r.changes === 1 ? "" : "s"}`}
          </Button>
        )}
        {r && (
          <Button type="button" variant="secondary" disabled={pending} onClick={reset}>
            {r.applied ? "Upload another sheet" : "Choose another file"}
          </Button>
        )}
      </div>
    </div>
  );
}

function Issues({ title, items, tone }: { title: string; items: SheetIssue[]; tone: "red" | "amber" }) {
  return (
    <div className={cx("rounded-md border p-3", tone === "red" ? "border-red-200 bg-red-50/60" : "border-amber-200 bg-amber-50/60")}>
      <p className={cx("mb-2 font-medium", tone === "red" ? "text-red-800" : "text-amber-800")}>{title}</p>
      <ul className="max-h-80 space-y-1 overflow-y-auto text-sm">
        {items.map((e, i) => (
          <li key={i} className="flex gap-2">
            {e.sheet ? <Badge tone="gray">{e.sheet}{e.row > 0 ? `, row ${e.row}` : ""}</Badge> : null}
            <span>{e.message}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
