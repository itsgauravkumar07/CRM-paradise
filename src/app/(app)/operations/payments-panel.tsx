"use client";
import { useActionState, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { Alert, Badge, Button, Card, Field, Input, Select, cx } from "@/components/ui";
import { dayString, fmtDay, fmtMoney, todayUTC } from "@/lib/master";
import type { FormState } from "@/lib/form";
import {
  PAYMENT_MODES, PAYMENT_TYPES, PAYMENT_TYPE_LABEL, SUPPLIER_KINDS, SUPPLIER_KIND_LABEL, payeeKey,
  type PaymentType, type SupplierKind, type SupplierSuggestion,
} from "@/lib/payments";
import { addPayment, attachProof, deletePayment } from "./payment-actions";
import { attachClientProof, deleteClientPayment } from "./client-payment-actions";
import { ProofInput } from "./proof-input";

const inr = (v: number) => fmtMoney(v, "INR");

export type PaymentRow = {
  id: string;
  /** Supplier kind (lib/payments.ts SUPPLIER_KINDS); "" for client payments. */
  kind: string;
  payee: string; amount: number; paidOn: string; mode: string; reference: string; note: string; by: string;
  type: PaymentType | null;
  /** Advance only: when the rest is due (formatted), "" = none. */
  balanceDueOn: string;
  /** Same as balanceDueOn as YYYY-MM-DD (for comparing), "" = none. */
  dueDay: string;
  /** Own payment (or operations:delete): may remove it and add / replace its screenshot. */
  canDelete: boolean;
  proof: { id: string; name: string; type: string } | null;
};

type SupplierTotal = { key: string; name: string; kind: string; paid: number; count: number; balanceDueOn: string; open: boolean };

/**
 * Supplier payments for a confirmed trip. There are no calculated costs: operations records what was paid to whom
 * (hotels, cabs… of the trip are offered as names), and sees the total paid per supplier and against the sale price.
 * payments are newest first.
 */
export function PaymentsPanel({ itineraryId, sale, suggestions, payments, canAdd }: {
  itineraryId: string; sale: number; suggestions: SupplierSuggestion[]; payments: PaymentRow[]; canAdd: boolean;
}) {
  const [form, setForm] = useState<{ payee: string; kind: SupplierKind } | null>(null);
  const paid = payments.reduce((t, p) => t + p.amount, 0);
  const today = dayString(todayUTC());
  const soon = dayString(new Date(todayUTC().getTime() + 3 * 86400000));

  // One row per supplier (same name, case ignored). "Balance due" while the latest payment is an advance with a date.
  const bySupplier = new Map<string, SupplierTotal>();
  for (const p of [...payments].reverse()) {
    const k = payeeKey(p.payee);
    const s = bySupplier.get(k) ?? { key: k, name: p.payee, kind: p.kind, paid: 0, count: 0, balanceDueOn: "", open: false };
    s.paid = Math.round((s.paid + p.amount) * 100) / 100;
    s.count++;
    s.open = p.type === "advance";
    s.balanceDueOn = p.type === "advance" ? p.dueDay : "";
    bySupplier.set(k, s);
  }
  const suppliers = [...bySupplier.values()];
  const notPaidYet = suggestions.filter((s) => !bySupplier.has(payeeKey(s.name)));
  const left = Math.round((sale - paid) * 100) / 100;

  return (
    <Card>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border px-5 py-3">
        <h2 className="mr-auto font-semibold">Supplier payments</h2>
        <span className="text-xs text-muted">
          Paid <b className="text-foreground tabular-nums">{inr(paid)}</b>
          {sale > 0 && <> · client price <span className="tabular-nums">{inr(sale)}</span> · left after payments <b className={cx("tabular-nums", left < 0 ? "text-red-700" : "text-foreground")}>{inr(left)}</b></>}
        </span>
      </div>

      {suppliers.length === 0 ? (
        <p className="px-5 py-4 text-muted">Nothing paid to suppliers yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="text-xs uppercase tracking-wide text-muted">
              <tr>
                <th className="px-5 py-2 font-medium">Supplier</th>
                <th className="px-3 py-2 text-right font-medium">Paid</th>
                <th className="px-3 py-2 font-medium">Status</th>
                {canAdd && <th className="px-5 py-2" />}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {suppliers.map((s) => (
                <tr key={s.key}>
                  <td className="px-5 py-2.5">
                    <span className="font-medium">{s.name}</span>
                    <span className="block text-xs text-muted">{SUPPLIER_KIND_LABEL[s.kind] ?? "Other"} · {s.count} payment{s.count === 1 ? "" : "s"}</span>
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{inr(s.paid)}</td>
                  <td className="px-3 py-2.5">
                    <Badge tone={s.open ? "amber" : "green"}>{s.open ? "Advance paid" : "Paid"}</Badge>
                    {s.open && s.balanceDueOn && (
                      <span className={cx("mt-0.5 block whitespace-nowrap text-xs", s.balanceDueOn < today ? "font-medium text-red-700" : s.balanceDueOn <= soon ? "text-amber-700" : "text-muted")}>
                        {s.balanceDueOn < today ? "Balance overdue since " : "Balance due "}{fmtDay(s.balanceDueOn)}
                      </span>
                    )}
                  </td>
                  {canAdd && (
                    <td className="px-5 py-2.5 text-right">
                      <Button type="button" variant={s.open ? "secondary" : "ghost"} onClick={() => setForm({ payee: s.name, kind: (s.kind in SUPPLIER_KIND_LABEL && s.kind !== "custom" ? s.kind : "other") as SupplierKind })}>
                        {s.open ? "Pay balance" : "Add"}
                      </Button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {canAdd && (
        <div className="border-t border-border px-5 py-3">
          {form ? (
            <PayForm
              key={form.payee} itineraryId={itineraryId} payee={form.payee} kind={form.kind}
              paidBefore={bySupplier.get(payeeKey(form.payee))?.paid ?? 0} suggestions={suggestions} onDone={() => setForm(null)}
            />
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="secondary" onClick={() => setForm({ payee: "", kind: "other" })}>+ Record a payment</Button>
              {notPaidYet.length > 0 && <span className="text-xs text-muted">Not paid yet:</span>}
              {notPaidYet.slice(0, 8).map((s) => (
                <button key={s.name} type="button" className="text-sm text-brand hover:underline" title={s.detail} onClick={() => setForm({ payee: s.name, kind: s.kind })}>
                  {s.name}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {payments.length > 0 && (
        <div className="border-t border-border">
          <h3 className="px-5 pt-3 text-xs font-semibold uppercase tracking-wide text-muted">Payment history</h3>
          <ul className="divide-y divide-border">
            {payments.map((p) => <PaymentItem key={p.id} p={p} />)}
          </ul>
        </div>
      )}
    </Card>
  );
}

/**
 * Records one supplier payment. Type: Full payment (nothing paid to this supplier yet) or Balance (after an advance)
 * by default; Advance can set when the rest is due. The server re-checks the type against earlier payments.
 */
function PayForm({ itineraryId, payee: initialPayee, kind: initialKind, paidBefore, suggestions, onDone }: {
  itineraryId: string; payee: string; kind: SupplierKind; paidBefore: number; suggestions: SupplierSuggestion[]; onDone: () => void;
}) {
  const [type, setType] = useState<PaymentType>(paidBefore > 0 ? "balance" : "full");
  const [kind, setKind] = useState<SupplierKind>(initialKind);
  const router = useRouter();
  const [state, act] = useActionState(async (prev: FormState, fd: FormData) => {
    const r = await addPayment(itineraryId, prev, fd);
    if (r?.ok) {
      onDone();
      router.refresh();
    }
    return r;
  }, undefined);
  const today = dayString(todayUTC());
  const box = useRef<HTMLDivElement>(null);

  return (
    <div ref={box}>
    <ActionForm action={act} state={state} className="space-y-2">
      <input type="hidden" name="type" value={type} />
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm font-medium">{initialPayee ? `Pay ${initialPayee}` : "Record a payment"}</p>
        <div className="flex rounded-md border border-border bg-surface p-0.5 text-xs" role="radiogroup" aria-label="Payment type">
          {PAYMENT_TYPES.map((t) => (
            <button
              key={t.key}
              type="button"
              role="radio"
              aria-checked={type === t.key}
              onClick={() => setType(t.key)}
              className={cx("rounded px-3 py-1", type === t.key ? "bg-brand-soft font-medium text-brand" : "text-muted hover:text-foreground")}
            >
              {t.label}
            </button>
          ))}
        </div>
        {paidBefore > 0 && <span className="text-xs text-muted">Already paid {inr(paidBefore)}</span>}
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Paid to">
          <Input
            name="payee" required maxLength={150} placeholder="Supplier name" className="w-52" defaultValue={initialPayee} list="trip-suppliers"
            onChange={(e) => {
              const s = suggestions.find((x) => payeeKey(x.name) === payeeKey(e.target.value));
              if (s) setKind(s.kind);
            }}
          />
        </Field>
        <datalist id="trip-suppliers">{suggestions.map((s) => <option key={s.name} value={s.name}>{SUPPLIER_KIND_LABEL[s.kind]}{s.detail ? ` · ${s.detail}` : ""}</option>)}</datalist>
        <Field label="For">
          <Select name="kind" value={kind} onChange={(e) => setKind(e.target.value as SupplierKind)} className="w-36">
            {SUPPLIER_KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}
          </Select>
        </Field>
        <Field label="Amount (₹)">
          <Input name="amount" type="number" step="0.01" min="0.01" required className="w-32" />
        </Field>
        <Field label="Paid on">
          <Input name="paidOn" type="date" max={today} defaultValue={today} required className="w-40" />
        </Field>
        <Field label="How">
          <Select name="mode" defaultValue="Bank transfer" className="w-36">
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
          <Input name="note" maxLength={500} placeholder="e.g. rest at check-in" className="w-44" />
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

/** One payment in a history list; kind picks the supplier or client actions. */
export function PaymentItem({ p, kind = "supplier" }: { p: PaymentRow; kind?: "supplier" | "client" }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState("");
  const [attaching, setAttaching] = useState(false);
  const url = p.proof ? `/files/payment-proof/${p.proof.id}` : "";
  return (
    <li className="px-5 py-2.5">
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span className="w-24 text-xs text-muted">{p.paidOn}</span>
      <span className="min-w-0 flex-1">
        <span className="font-medium">{p.payee}</span>
        {p.type && <span className="ml-2 align-middle"><Badge tone={p.type === "advance" ? "amber" : "gray"}>{PAYMENT_TYPE_LABEL[p.type]}</Badge></span>}
        <span className="block text-xs text-muted">
          {p.balanceDueOn && <>Balance due {p.balanceDueOn} · </>}
          {[p.mode, p.reference && `ref ${p.reference}`, p.note, p.by && `by ${p.by}`].filter(Boolean).join(" · ")}
        </span>
        {err && <span className="block text-xs text-red-700">{err}</span>}
      </span>
      {p.proof && (
        <a href={url} target="_blank" rel="noopener" title={`Open ${p.proof.name}`} className="shrink-0">
          {p.proof.type.startsWith("image/") ? (
            // eslint-disable-next-line @next/next/no-img-element -- served by our own auth-checked route
            <img src={url} alt="Payment screenshot" loading="lazy" className="h-10 w-14 rounded border border-border object-cover hover:border-brand" />
          ) : (
            <span className="inline-block rounded border border-border px-2 py-1 text-xs text-brand hover:border-brand">PDF</span>
          )}
        </a>
      )}
      {p.canDelete && !attaching && (
        <button type="button" className="text-xs text-brand hover:underline" onClick={() => setAttaching(true)}>
          {p.proof ? "Replace screenshot" : "Add screenshot"}
        </button>
      )}
      <span className="font-medium tabular-nums">{inr(p.amount)}</span>
      {p.canDelete && (
        <button
          type="button"
          disabled={pending}
          className="text-xs text-muted hover:text-red-700"
          onClick={() =>
            confirm(`Remove the ${kind === "client" ? "client payment" : `payment to ${p.payee}`} of ${inr(p.amount)}? Use this only for a wrong entry.`) &&
            start(async () => {
              setErr("");
              const r = await (kind === "client" ? deleteClientPayment : deletePayment)(p.id);
              if (r.error) return setErr(r.error);
              router.refresh();
            })
          }
        >
          Remove
        </button>
      )}
    </div>
    {attaching && <AttachForm paymentId={p.id} kind={kind} onDone={() => setAttaching(false)} />}
    </li>
  );
}

function AttachForm({ paymentId, kind, onDone }: { paymentId: string; kind: "supplier" | "client"; onDone: () => void }) {
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const [state, act] = useActionState(async (prev: FormState, fd: FormData) => {
    const r = await (kind === "client" ? attachClientProof : attachProof)(paymentId, prev, fd);
    if (r?.ok) {
      onDone();
      router.refresh();
    }
    return r;
  }, undefined);
  return (
    <div ref={box} className="mt-2 rounded-md bg-background/60 p-3">
      <ActionForm action={act} state={state} className="space-y-2">
        <ProofInput pasteTarget={box} />
        <div className="flex gap-2">
          <SubmitButton variant="secondary">Upload</SubmitButton>
          <Button type="button" variant="ghost" onClick={onDone}>Cancel</Button>
        </div>
        {state?.error && <Alert>{state.error}</Alert>}
      </ActionForm>
    </div>
  );
}
