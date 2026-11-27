"use server";
import { z } from "zod";
import mongoose from "mongoose";
import { revalidatePath } from "next/cache";
import { dbConnect } from "@/lib/db";
import { assertPermission, PermissionError, type CurrentUser } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { actionError, formObject } from "@/lib/action-utils";
import { firstIssue, type FormState } from "@/lib/form";
import { canSeeCosts } from "@/lib/rates";
import { fmtMoney, parseDay, todayUTC } from "@/lib/master";
import { PAYMENT_MODES, PAYMENT_TYPE_LABEL, SUPPLIER_KINDS, payeeKey, type SupplierKind } from "@/lib/payments";
import { readProof, storeProof, type ProofFile } from "@/lib/payment-proofs";
import { PaymentProof } from "@/models/PaymentProof";
import { Itinerary } from "@/models/Itinerary";
import { SupplierPayment } from "@/models/SupplierPayment";

const isId = (v: string) => mongoose.isValidObjectId(v);

/** Supplier payments: operations:edit AND full cost visibility. */
async function payer(): Promise<CurrentUser> {
  const me = await assertPermission("operations", "edit");
  if (!canSeeCosts(me)) throw new PermissionError("Only roles with supplier payment access can record payments.");
  return me;
}

async function saveProof(me: CurrentUser, paymentId: string, itineraryId: string, p: ProofFile) {
  const proof = await storeProof(me, { paymentId, itineraryId, for: "supplier" }, p);
  await SupplierPayment.updateOne({ _id: paymentId }, { $set: { proof } }, { strict: false });
}

function refresh(itineraryId: string) {
  revalidatePath(`/itineraries/${itineraryId}`);
  revalidatePath("/operations");
  revalidatePath("/");
}

const addSchema = z.object({
  payee: z.string().trim().min(2, "Who was paid? Enter the supplier's name.").max(150),
  kind: z.enum(SUPPLIER_KINDS.map((k) => k.key) as [SupplierKind, ...SupplierKind[]], { message: "Choose what the payment is for." }),
  amount: z.coerce.number({ message: "Enter the amount paid." }).positive("Enter the amount paid.").max(100_000_000, "That amount looks too large."),
  paidOn: z.string().refine((s) => !!parseDay(s), "Choose the payment date."),
  mode: z.enum(PAYMENT_MODES, { message: "Choose how it was paid." }),
  type: z.enum(["advance", "balance", "full"], { message: "Choose Advance, Balance or Full payment." }),
  balanceDueOn: z.string().refine((s) => !s || !!parseDay(s), "Choose a valid balance due date."),
  reference: z.string().max(150),
  note: z.string().max(500),
});

export async function addPayment(itineraryId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  try {
    const me = await payer();
    const parsed = addSchema.safeParse({ payee: "", kind: "other", reference: "", note: "", balanceDueOn: "", ...formObject(fd) });
    if (!parsed.success) return { error: firstIssue(parsed.error) };
    const d = parsed.data;
    const paidOn = parseDay(d.paidOn)!;
    if (paidOn.getTime() > todayUTC().getTime()) return { error: "The payment date can't be in the future. Record it once it is paid." };
    const proof = await readProof(fd);
    if (proof && "error" in proof) return { error: proof.error };
    await dbConnect();
    const it = isId(itineraryId) ? await Itinerary.findById(itineraryId).select("number status").lean() : null;
    if (!it) return { error: "Itinerary not found." };
    if (it.status !== "confirmed") return { error: "Payments can only be recorded for confirmed trips." };

    // Same supplier = same name on this trip (case and spaces ignored); the first spelling used is kept.
    const earlier = (await SupplierPayment.find({ itineraryId }).select("payee amount").lean()).filter((x) => payeeKey(x.payee) === payeeKey(d.payee));
    const payee = earlier[0]?.payee ?? d.payee.replace(/\s+/g, " ");
    const before = earlier.reduce((t, x) => t + x.amount, 0);
    const amount = Math.round(d.amount * 100) / 100;
    // Advance / balance / full must match what was already paid to this supplier (the bill itself isn't known).
    const dueDay = d.type === "advance" && d.balanceDueOn ? parseDay(d.balanceDueOn)! : null;
    if (dueDay && dueDay.getTime() < paidOn.getTime()) return { error: "The balance due date can't be before the payment date." };
    if (d.type === "balance" && before <= 0) return { error: `Nothing has been paid to ${payee} yet. Choose Advance or Full payment.` };
    if (d.type === "full" && before > 0) return { error: `${fmtMoney(before, "INR")} was already paid to ${payee}. Choose Balance for the rest.` };
    const doc = await SupplierPayment.create({
      itineraryId, kind: d.kind, payee, amount, paidOn, mode: d.mode, type: d.type, balanceDueOn: dueDay,
      reference: d.reference.trim(), note: d.note.trim(), createdBy: me.id, createdByName: me.name,
    });
    if (proof) await saveProof(me, String(doc._id), itineraryId, proof);
    const what = PAYMENT_TYPE_LABEL[d.type].toLowerCase();
    await logActivity(me, "operations", "payment", `Paid ${fmtMoney(amount, "INR")} (${what}) to ${payee} for ${it.number} (${d.mode})`, {
      entityId: itineraryId,
      after: {
        paymentId: String(doc._id), payee, amount, type: d.type, balanceDueOn: d.type === "advance" ? d.balanceDueOn || null : null,
        paidOn: d.paidOn, mode: d.mode, reference: d.reference, screenshot: proof?.name ?? null,
      },
    });
    refresh(itineraryId);
    return { ok: true, message: `${PAYMENT_TYPE_LABEL[d.type]} of ${fmtMoney(amount, "INR")} to ${payee} recorded.` };
  } catch (e) {
    return actionError(e);
  }
}

/**
 * Attaches (or replaces) the screenshot of a payment already recorded, e.g. when the receipt arrives later.
 * Same rule as removing: own payments with operations:edit, anyone's with operations:delete.
 */
export async function attachProof(paymentId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  try {
    const me = await payer();
    const proof = await readProof(fd);
    if (!proof) return { error: "Choose the screenshot to attach." };
    if ("error" in proof) return { error: proof.error };
    await dbConnect();
    const p = isId(paymentId) ? await SupplierPayment.findById(paymentId).lean() : null;
    if (!p) return { error: "That payment no longer exists." };
    if (String(p.createdBy) !== me.id && !me.role.permissions.operations?.includes("delete")) {
      return { error: "You can only add screenshots to payments you recorded." };
    }
    await saveProof(me, paymentId, String(p.itineraryId), proof);
    await logActivity(me, "operations", "payment-proof", `Screenshot ${p.proof ? "replaced" : "added"} for the payment of ${fmtMoney(p.amount, "INR")} to ${p.payee}`, {
      entityId: String(p.itineraryId), after: { paymentId, screenshot: proof.name },
    });
    refresh(String(p.itineraryId));
    return { ok: true };
  } catch (e) {
    return actionError(e);
  }
}

/** Deletes a wrong entry. Own entries with operations:edit; anyone's with operations:delete. Kept in the activity log. */
export async function deletePayment(id: string): Promise<{ ok?: boolean; error?: string }> {
  try {
    const me = await payer();
    await dbConnect();
    const p = isId(id) ? await SupplierPayment.findById(id).lean() : null;
    if (!p) return { error: "That payment was already removed." };
    const mine = String(p.createdBy) === me.id;
    if (!mine && !me.role.permissions.operations?.includes("delete")) return { error: "You can only remove payments you recorded." };
    await SupplierPayment.deleteOne({ _id: id });
    await PaymentProof.deleteOne({ paymentId: id });
    const it = await Itinerary.findById(p.itineraryId).select("number").lean();
    await logActivity(me, "operations", "payment-delete", `Removed payment of ${fmtMoney(p.amount, "INR")} to ${p.payee} on ${it?.number ?? "a trip"}`, {
      entityId: String(p.itineraryId), before: { ...p, _id: String(p._id) },
    });
    refresh(String(p.itineraryId));
    return { ok: true };
  } catch (e) {
    return actionError(e) ?? {};
  }
}
