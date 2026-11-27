"use client";
import { useActionState, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { Alert, Badge, Button, Card, Field, Input, Select, cx } from "@/components/ui";
import { dayString, fmtDay, fmtMoney, todayUTC } from "@/lib/master";
import type { FormState } from "@/lib/form";
import { PAYMENT_MODES, PAYMENT_TYPES, paymentStatus, type PaymentType } from "@/lib/payments";
import { addClientPayment } from "./client-payment-actions";
import { PaymentItem, type PaymentRow } from "./payments-panel";
import { ProofInput } from "./proof-input";

const inr = (v: number) => fmtMoney(v, "INR");

/**
 * Money received from the client for a confirmed trip, against its sale value.
 * dueBy = YYYY-MM-DD the balance is due (latest advance's date, else the travel date); dueFromAdvance tells which.
 */
export function ClientPaymentsPanel({ itineraryId, clientName, total, payments, canAdd, dueBy, dueFromAdvance }: {
  itineraryId: string; clientName: string; total: number; payments: PaymentRow[]; canAdd: boolean; dueBy: string; dueFromAdvance: boolean;
}) {
  const [open, setOpen] = useState(false);
  const received = Math.round(payments.reduce((t, p) => t + p.amount, 0) * 100) / 100;
  const left = Math.max(Math.round((total - received) * 100) / 100, 0);
  const status = paymentStatus(total, received);
  const today = dayString(todayUTC());
  const pct = total > 0 ? Math.min(100, Math.round((received / total) * 100)) : 0;
  const late = left > 1 && dueBy && dueBy < today;

  return (
    <Card>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border px-5 py-3">
        <h2 className="mr-auto font-semibold">Client payments</h2>
        <Badge tone={status === "paid" ? "green" : status === "part" ? "teal" : status === "over" ? "red" : "amber"}>
          {status === "paid" ? "Fully paid" : status === "part" ? "Advance received" : status === "over" ? "Overpaid" : "Nothing received"}
        </Badge>
      </div>
      <div className="grid gap-4 px-5 py-4 sm:grid-cols-3">
        <Figure label="Trip price (incl. taxes)" value={inr(total)} />
        <Figure label="Received" value={inr(received)} tone="green" />
        <div>
          <Figure label="Balance due" value={left > 1 ? inr(left) : "—"} tone={left > 1 ? (late ? "red" : "amber") : undefined} />
          {left > 1 && dueBy && (
            <p className={cx("text-xs", late ? "font-medium text-red-700" : "text-muted")}>
              {late ? "Overdue since " : "Due by "}{fmtDay(dueBy)}{dueFromAdvance ? "" : " (travel date)"}
            </p>
          )}
        </div>
      </div>
      <div className="px-5 pb-4">
        <div className="h-2 overflow-hidden rounded-full bg-background" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Share of the trip price received">
          <div className="h-full rounded-full bg-emerald-600" style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-1 text-xs text-muted">{pct}% received</p>
      </div>

      {canAdd && left > 1 && (
        <div className="border-t border-border px-5 py-3">
          {open ? (
            <ClientPayForm itineraryId={itineraryId} clientName={clientName} left={left} receivedBefore={received} onDone={() => setOpen(false)} />
          ) : (
            <Button type="button" variant="secondary" onClick={() => setOpen(true)}>Record client payment</Button>
          )}
        </div>
      )}

      {payments.length > 0 && (
        <div className="border-t border-border">
          <h3 className="px-5 pt-3 text-xs font-semibold uppercase tracking-wide text-muted">Received</h3>
          <ul className="divide-y divide-border">
            {payments.map((p) => <PaymentItem key={p.id} p={p} kind="client" />)}
          </ul>
        </div>
      )}
    </Card>
  );
}

function ClientPayForm({ itineraryId, clientName, left, receivedBefore, onDone }: {
  itineraryId: string; clientName: string; left: number; receivedBefore: number; onDone: () => void;
}) {
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const [type, setType] = useState<PaymentType>(receivedBefore > 0 ? "balance" : "advance");
  const [amount, setAmount] = useState(receivedBefore > 0 ? String(left) : "");
  const choose = (t: PaymentType) => {
    setType(t);
    setAmount(t === "advance" ? "" : String(left));
  };
  const types = PAYMENT_TYPES.filter((t) => (receivedBefore > 0 ? t.key !== "full" : t.key !== "balance"));
  const [state, act] = useActionState(async (prev: FormState, fd: FormData) => {
    const r = await addClientPayment(itineraryId, prev, fd);
    if (r?.ok) {
      onDone();
      router.refresh();
    }
    return r;
  }, undefined);
  const today = dayString(todayUTC());

  return (
    <div ref={box}>
      <ActionForm action={act} state={state} className="space-y-2">
        <input type="hidden" name="type" value={type} />
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm font-medium">Received from {clientName || "the client"}</p>
          <div className="flex rounded-md border border-border bg-surface p-0.5 text-xs" role="radiogroup" aria-label="Payment type">
            {types.map((t) => (
              <button
                key={t.key}
                type="button"
                role="radio"
                aria-checked={type === t.key}
                onClick={() => choose(t.key)}
                className={cx("rounded px-3 py-1", type === t.key ? "bg-brand-soft font-medium text-brand" : "text-muted hover:text-foreground")}
              >
                {t.label}
              </button>
            ))}
          </div>
          <span className="text-xs text-muted">Still owed {inr(left)}</span>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <Field label="Amount (₹)">
            <Input name="amount" type="number" step="0.01" min="0.01" max={left + 1} required value={amount} onChange={(e) => setAmount(e.target.value)} className="w-32" />
          </Field>
          {type === "advance" && (
            <span className="flex gap-2 self-center pt-5 text-xs">
              {[25, 30, 50].map((pc) => (
                <button key={pc} type="button" className="text-brand hover:underline" onClick={() => setAmount(String(Math.round((left * pc) / 100)))}>{pc}%</button>
              ))}
            </span>
          )}
          <Field label="Received on">
            <Input name="receivedOn" type="date" max={today} defaultValue={today} required className="w-40" />
          </Field>
          <Field label="How">
            <Select name="mode" defaultValue="UPI" className="w-36">
              {PAYMENT_MODES.map((m) => <option key={m}>{m}</option>)}
            </Select>
          </Field>
          {type === "advance" && (
            <Field label="Balance due by (optional)">
              <Input name="balanceDueOn" type="date" min={today} className="w-40" />
            </Field>
          )}
          <Field label="Reference">
            <Input name="reference" maxLength={150} placeholder="UTR / txn id / cheque no." className="w-44" />
          </Field>
          <Field label="Note">
            <Input name="note" maxLength={500} className="w-44" />
          </Field>
        </div>
        <Field label="Payment screenshot (optional)">
          <ProofInput pasteTarget={box} />
        </Field>
        <div className="flex gap-2">
          <SubmitButton>Save payment</SubmitButton>
          <Button type="button" variant="ghost" onClick={onDone}>Cancel</Button>
        </div>
        {state?.error && <Alert>{state.error}</Alert>}
      </ActionForm>
    </div>
  );
}

function Figure({ label, value, tone }: { label: string; value: string; tone?: "green" | "amber" | "red" }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-muted">{label}</p>
      <p className={cx("mt-0.5 text-xl font-semibold tabular-nums", tone === "green" && "text-emerald-700", tone === "amber" && "text-amber-700", tone === "red" && "text-red-700")}>{value}</p>
    </div>
  );
}
