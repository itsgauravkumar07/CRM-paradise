"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert, Badge, Button, Card, Select, Textarea } from "@/components/ui";
import { OPS_STATE_LABEL, OPS_STATE_TONE, type OpsState } from "@/lib/operations";
import { assignOps, saveOps } from "./actions";

type Msg = { tone: "error" | "success"; text: string } | null;

/** Operations work on a confirmed trip: who handles it, booking checklist, notes. Read-only without operations:edit. */
export function OpsPanel({ id, needed, checks, notes, assignedTo, users, meId, canEdit, state, updated }: {
  id: string;
  needed: { key: string; label: string }[];
  checks: string[];
  notes: string;
  assignedTo: string;
  users: { id: string; name: string }[];
  meId: string;
  canEdit: boolean;
  state: OpsState;
  updated: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<Msg>(null);
  const [ticked, setTicked] = useState(() => new Set(checks));
  const [text, setText] = useState(notes);
  const dirty = text !== notes || ticked.size !== checks.length || checks.some((c) => !ticked.has(c));
  const assigneeName = users.find((u) => u.id === assignedTo)?.name ?? (assignedTo ? "A former user" : "");

  const run = (fn: () => Promise<{ error?: string; message?: string }>) =>
    start(async () => {
      setMsg(null);
      const r = await fn();
      if (r.error) return setMsg({ tone: "error", text: r.error });
      if (r.message) setMsg({ tone: "success", text: r.message });
      router.refresh();
    });
  const toggle = (k: string) =>
    setTicked((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto font-semibold">Operations</h2>
        <Badge tone={OPS_STATE_TONE[state]}>{OPS_STATE_LABEL[state]}</Badge>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <span className="text-muted">Handled by</span>
        {canEdit ? (
          <>
            <Select value={assignedTo} onChange={(e) => run(() => assignOps(id, e.target.value))} disabled={pending} className="w-48">
              <option value="">Nobody yet</option>
              {users.map((u) => <option key={u.id} value={u.id}>{u.name}{u.id === meId ? " (me)" : ""}</option>)}
            </Select>
            {assignedTo !== meId && users.some((u) => u.id === meId) && (
              <Button type="button" variant="secondary" disabled={pending} onClick={() => run(() => assignOps(id, meId))}>Take it</Button>
            )}
          </>
        ) : (
          <span className="font-medium">{assigneeName || "Nobody yet"}</span>
        )}
      </div>

      <ul className="mt-3 space-y-1.5">
        {needed.map((c) => (
          <li key={c.key}>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={ticked.has(c.key)} disabled={!canEdit || pending} onChange={() => toggle(c.key)} className="size-4 accent-brand" />
              <span className={ticked.has(c.key) ? "text-muted line-through" : ""}>{c.label}</span>
            </label>
          </li>
        ))}
      </ul>

      {canEdit ? (
        <>
          <Textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={3}
            maxLength={3000}
            placeholder="Booking references, supplier contacts, driver details… (internal, never shown to the client)"
            className="mt-3"
          />
          <div className="mt-2 flex items-center gap-2">
            <Button type="button" disabled={pending || !dirty} onClick={() => run(() => saveOps(id, [...ticked], text))}>Save</Button>
            {dirty && <span className="text-xs text-amber-700">Unsaved changes</span>}
          </div>
        </>
      ) : (
        notes && <p className="mt-3 whitespace-pre-line rounded-md bg-background p-3">{notes}</p>
      )}
      {updated && <p className="mt-2 text-xs text-muted">{updated}</p>}
      {msg && <div className="mt-3"><Alert tone={msg.tone}>{msg.text}</Alert></div>}
    </Card>
  );
}
