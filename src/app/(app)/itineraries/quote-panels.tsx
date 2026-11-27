"use client";
import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { duplicateItinerary, restoreVersion, setOutcome } from "./actions";
import { addFollowUp, deleteFollowUp, setFollowUpDone } from "./follow-up-actions";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { Alert, Badge, Button, Card, Field, Input, Select, buttonClass, cx } from "@/components/ui";
import { LOST_REASONS, STATUS_LABEL, STATUS_TONE, type ItineraryStatus } from "@/lib/itinerary-shape";
import { addDays, dayString, todayUTC } from "@/lib/master";

type Msg = { tone: "error" | "success"; text: string } | null;

// ---------------------------------------------------------------- Outcome
export function OutcomePanel({ id, status, outcomeAt, lostReason, canEdit }: {
  id: string; status: ItineraryStatus; outcomeAt: string; lostReason: string; canEdit: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<Msg>(null);
  const [losing, setLosing] = useState(false);
  const [reason, setReason] = useState<string>(LOST_REASONS[0]);
  const [detail, setDetail] = useState("");
  const run = (o: "confirmed" | "lost" | "quoted", why = "") =>
    start(async () => {
      setMsg(null);
      const r = await setOutcome(id, o, why);
      if (r.error) return setMsg({ tone: "error", text: r.error });
      setLosing(false);
      router.refresh();
    });

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto font-semibold">Status</h2>
        <Badge tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Badge>
      </div>
      <p className="mt-1 text-muted">
        {status === "draft" && "Work in progress. Save it as quoted when it is ready to send."}
        {status === "quoted" && "Sent to the client. Mark it confirmed when they book, or lost if they don't."}
        {status === "confirmed" && `Booked${outcomeAt ? ` on ${outcomeAt}` : ""}. Locked: reopen it to change anything.`}
        {status === "lost" && `Lost${outcomeAt ? ` on ${outcomeAt}` : ""}${lostReason ? `: ${lostReason}` : ""}. Reopen it if the client comes back.`}
      </p>
      {canEdit && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {status === "quoted" && !losing && (
            <>
              <Button type="button" onClick={() => confirm("Mark this quote as confirmed (booked)? It will be locked.") && run("confirmed")} disabled={pending}>Mark confirmed</Button>
              <Button type="button" variant="secondary" onClick={() => setLosing(true)} disabled={pending}>Mark lost</Button>
            </>
          )}
          {(status === "confirmed" || status === "lost") && (
            <Button type="button" variant="secondary" onClick={() => confirm("Reopen this quote? It goes back to quoted and can be edited.") && run("quoted")} disabled={pending}>Reopen</Button>
          )}
        </div>
      )}
      {losing && (
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <Field label="Why was it lost?">
            <Select value={reason} onChange={(e) => setReason(e.target.value)} className="w-48">
              {LOST_REASONS.map((r) => <option key={r}>{r}</option>)}
            </Select>
          </Field>
          <Field label="Details (optional)">
            <Input value={detail} onChange={(e) => setDetail(e.target.value)} maxLength={150} className="w-56" placeholder="e.g. went with a cheaper agent" />
          </Field>
          <Button type="button" variant="danger" disabled={pending} onClick={() => run("lost", detail.trim() ? `${reason}: ${detail.trim()}` : reason)}>Mark lost</Button>
          <Button type="button" variant="ghost" onClick={() => setLosing(false)}>Cancel</Button>
        </div>
      )}
      {msg && <div className="mt-3"><Alert tone={msg.tone}>{msg.text}</Alert></div>}
    </Card>
  );
}

// ---------------------------------------------------------------- Follow-ups
export type FollowUpRow = { id: string; due: string; dueLabel: string; note: string; done: boolean; doneLabel: string; result: string };

export function FollowUpsPanel({ itineraryId, items, canEdit }: { itineraryId: string; items: FollowUpRow[]; canEdit: boolean }) {
  const [state, formAction] = useActionState(addFollowUp.bind(null, itineraryId), undefined);
  const [due, setDue] = useState(dayString(addDays(todayUTC(), 2)));
  const today = dayString(todayUTC());
  const open = items.filter((f) => !f.done);
  const done = items.filter((f) => f.done);
  const preset = (n: number, label: string) => (
    <button type="button" className="text-xs text-brand hover:underline" onClick={() => setDue(dayString(addDays(todayUTC(), n)))}>{label}</button>
  );

  return (
    <Card className="p-5">
      <h2 className="font-semibold">Follow-ups</h2>
      {open.length === 0 && <p className="mt-1 text-muted">Nothing planned.{canEdit && " Add a reminder to call or message the client."}</p>}
      <ul className="mt-2 space-y-2">
        {open.map((f) => <FollowUpItem key={f.id} f={f} today={today} canEdit={canEdit} />)}
      </ul>
      {canEdit && (
        <ActionForm action={formAction} state={state} resetOnSuccess className="mt-3 space-y-2 border-t border-border pt-3">
          <div className="flex flex-wrap items-end gap-2">
            <Field label="Date">
              <Input type="date" name="due" value={due} min={today} onChange={(e) => setDue(e.target.value)} className="w-40" />
            </Field>
            <Field label="What about">
              <Input name="note" maxLength={300} placeholder="e.g. Call to confirm hotel choice" className="w-64" />
            </Field>
            <SubmitButton variant="secondary">Add</SubmitButton>
          </div>
          <div className="flex gap-3">{preset(1, "Tomorrow")}{preset(3, "In 3 days")}{preset(7, "In a week")}</div>
          {state?.error && <Alert>{state.error}</Alert>}
        </ActionForm>
      )}
      {done.length > 0 && (
        <details className="mt-3 border-t border-border pt-3">
          <summary className="cursor-pointer text-xs text-muted">History ({done.length} done)</summary>
          <ul className="mt-2 space-y-2">
            {done.map((f) => <FollowUpItem key={f.id} f={f} today={today} canEdit={canEdit} />)}
          </ul>
        </details>
      )}
    </Card>
  );
}

function FollowUpItem({ f, today, canEdit }: { f: FollowUpRow; today: string; canEdit: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [closing, setClosing] = useState(false);
  const [result, setResult] = useState("");
  const [err, setErr] = useState("");
  const run = (fn: () => Promise<{ error?: string } | undefined>) =>
    start(async () => {
      setErr("");
      const r = await fn();
      if (r?.error) return setErr(r.error);
      setClosing(false);
      router.refresh();
    });
  const overdue = !f.done && f.due < today;
  const isToday = !f.done && f.due === today;
  return (
    <li className={cx("rounded-md border px-3 py-2", overdue ? "border-red-200 bg-red-50/50" : isToday ? "border-amber-200 bg-amber-50/50" : "border-border")}>
      <div className="flex flex-wrap items-center gap-2">
        <span className={cx("text-xs font-medium", overdue ? "text-red-700" : isToday ? "text-amber-700" : "text-muted")}>
          {overdue ? `Overdue · ${f.dueLabel}` : isToday ? "Today" : f.dueLabel}
        </span>
        <span className={cx("mr-auto", f.done && "text-muted line-through")}>{f.note}</span>
        {canEdit && !f.done && !closing && <Button type="button" variant="secondary" className="h-7 text-xs" onClick={() => setClosing(true)} disabled={pending}>Done</Button>}
        {canEdit && f.done && <Button type="button" variant="ghost" className="h-7 text-xs" onClick={() => run(() => setFollowUpDone(f.id, false))} disabled={pending}>Undo</Button>}
        {canEdit && !closing && (
          <Button type="button" variant="ghost" className="h-7 text-xs" onClick={() => confirm("Delete this follow-up?") && run(() => deleteFollowUp(f.id))} disabled={pending} aria-label="Delete follow-up">✕</Button>
        )}
      </div>
      {f.done && (f.result || f.doneLabel) && <p className="mt-0.5 text-xs text-muted">{f.doneLabel}{f.result && ` · ${f.result}`}</p>}
      {closing && (
        <div className="mt-2 flex flex-wrap gap-2">
          <Input value={result} onChange={(e) => setResult(e.target.value)} maxLength={300} placeholder="What happened? (optional)" className="min-w-48 flex-1" autoFocus />
          <Button type="button" className="h-7 text-xs" onClick={() => run(() => setFollowUpDone(f.id, true, result))} disabled={pending}>Mark done</Button>
          <Button type="button" variant="ghost" className="h-7 text-xs" onClick={() => setClosing(false)}>Cancel</Button>
        </div>
      )}
      {err && <p role="alert" className="mt-1 text-xs text-red-700">{err}</p>}
    </li>
  );
}

/** One-click "done" for the dashboard list. */
export function QuickDoneButton({ id }: { id: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState("");
  return (
    <>
      <Button
        type="button"
        variant="secondary"
        className="h-7 text-xs"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await setFollowUpDone(id, true);
            if (r?.error) return setErr(r.error);
            router.refresh();
          })
        }
      >
        {pending ? "…" : "Done"}
      </Button>
      {err && <span role="alert" className="text-xs text-red-700">{err}</span>}
    </>
  );
}

// ---------------------------------------------------------------- Versions
export type VersionRow = { n: number; savedOn: string; by: string; total: string; current: boolean };

export function VersionsPanel({ id, versions, canRestore }: { id: string; versions: VersionRow[]; canRestore: boolean }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<Msg>(null);
  if (!versions.length) return null;
  const restore = (n: number) =>
    start(async () => {
      if (!confirm(`Restore version ${n}? The quote becomes a draft with that version's days, hotels and text.`)) return;
      const r = await restoreVersion(id, n);
      if (r.error) return setMsg({ tone: "error", text: r.error });
      // The builder keeps its own copy of the quote in state: reload so it starts from the restored version.
      window.location.reload();
    });
  return (
    <Card className="p-6">
      <h2 className="font-semibold">Versions sent</h2>
      <p className="mb-3 mt-0.5 text-muted">A copy is kept every time the quote is saved as quoted.</p>
      <ul className="divide-y divide-border">
        {versions.map((v) => (
          <li key={v.n} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
            <span className="w-10 font-medium">v{v.n}</span>
            <span className="text-muted">{v.savedOn} · {v.by}</span>
            <span className="ml-auto tabular-nums">{v.total}</span>
            {v.current && <Badge tone="teal">Latest</Badge>}
            <a href={`/print/itinerary/${id}?v=${v.n}`} target="_blank" rel="noopener" className={buttonClass("ghost", "h-7 text-xs")}>PDF</a>
            {canRestore && !v.current && (
              <Button type="button" variant="ghost" className="h-7 text-xs" onClick={() => restore(v.n)} disabled={pending}>Restore</Button>
            )}
          </li>
        ))}
      </ul>
      {msg && <div className="mt-3"><Alert tone={msg.tone}>{msg.text}</Alert></div>}
    </Card>
  );
}

// ---------------------------------------------------------------- Duplicate
export function DuplicateButton({ id }: { id: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState("");
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <Button
        type="button"
        variant="secondary"
        disabled={pending}
        onClick={() =>
          confirm("Make a copy of this quote as a new draft? (e.g. the same trip for another client)") &&
          start(async () => {
            const r = await duplicateItinerary(id);
            if (r.error || !r.id) return setErr(r.error ?? "Could not copy it.");
            router.push(`/itineraries/${r.id}?copied=1`);
          })
        }
      >
        {pending ? "Copying…" : "Duplicate"}
      </Button>
      {err && <span role="alert" className="text-xs text-red-700">{err}</span>}
    </span>
  );
}
