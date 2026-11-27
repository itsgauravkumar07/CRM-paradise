"use server";
import { z } from "zod";
import mongoose from "mongoose";
import { revalidatePath } from "next/cache";
import { dbConnect } from "@/lib/db";
import { assertPermission, type CurrentUser } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { actionError, formObject } from "@/lib/action-utils";
import { firstIssue, type FormState } from "@/lib/form";
import { fmtMoney, parseDay, todayUTC } from "@/lib/master";
import { PAYMENT_MODES, PAYMENT_TYPE_LABEL } from "@/lib/payments";
import { readProof, storeProof } from "@/lib/payment-proofs";
import { Itinerary } from "@/models/Itinerary";
import { ClientPayment } from "@/models/ClientPayment";
import { PaymentProof } from "@/models/PaymentProof";

/**
 * Payments received from the client. Needs operations:edit only: the sale value is not a supplier cost, every role
 * that can open the trip already sees it.
 */
const isId = (v: string) => mongoose.isValidObjectId(v);
const r2 = (n: number) => Math.round(n * 100) / 100;

function refresh(itineraryId: string) {
  revalidatePath(`/itineraries/${itineraryId}`);
  revalidatePath("/operations");
  revalidatePath("/");
}

const addSchema = z.object({
  amount: z.coerce.number({ message: "Enter the amount received." }).positive("Enter the amount received.").max(100_000_000, "That amount looks too large."),
  receivedOn: z.string().refine((s) => !!parseDay(s), "Choose the date it was received."),
  mode: z.enum(PAYMENT_MODES, { message: "Choose how it was paid." }),
  type: z.enum(["advance", "balance", "full"], { message: "Choose Advance, Balance or Full payment." }),
  balanceDueOn: z.string().refine((s) => !s || !!parseDay(s), "Choose a valid balance due date."),
  reference: z.string().max(150),
  note: z.string().max(500),
});

export async function addClientPayment(itineraryId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  try {
    const me = await assertPermission("operations", "edit");
    const parsed = addSchema.safeParse({ reference: "", note: "", balanceDueOn: "", ...formObject(fd) });
    if (!parsed.success) return { error: firstIssue(parsed.error) };
    const d = parsed.data;
    const receivedOn = parseDay(d.receivedOn)!;
    if (receivedOn.getTime() > todayUTC().getTime()) return { error: "The date received can't be in the future." };
    const dueDay = d.type === "advance" && d.balanceDueOn ? parseDay(d.balanceDueOn)! : null;
    if (dueDay && dueDay.getTime() < receivedOn.getTime()) return { error: "The balance due date can't be before the date received." };
    const proof = await readProof(fd);
    if (proof && "error" in proof) return { error: proof.error };

    await dbConnect();
    const it = isId(itineraryId) ? await Itinerary.findById(itineraryId).select("number client status pricing.rounded").lean() : null;
    if (!it) return { error: "Itinerary not found." };
    if (it.status !== "confirmed") return { error: "Client payments can only be recorded for confirmed trips." };
    const total = (it.pricing as { rounded?: number } | null)?.rounded ?? 0;
    const before = (await ClientPayment.find({ itineraryId }).select("amount").lean()).reduce((t, x) => t + x.amount, 0);
    const left = r2(total - before);
    const amount = r2(d.amount);
    if (amount > left + 1) {
      return { error: left > 1 ? `That is more than the client still owes (${fmtMoney(left, "INR")}).` : "The client has already paid the full amount." };
    }
    if (d.type === "advance" && amount >= left - 1) {
      return { error: `That covers everything the client owes (${fmtMoney(left, "INR")}). Choose ${before > 0 ? "Balance" : "Full payment"} instead.` };
    }
    if (d.type === "balance" && before <= 0) return { error: "Nothing has been received from the client yet. Choose Advance or Full payment." };
    if (d.type === "full" && before > 0) return { error: `${fmtMoney(before, "INR")} was already received. Choose Balance for the rest.` };

    const doc = await ClientPayment.create({
      itineraryId, amount, receivedOn, mode: d.mode, type: d.type, balanceDueOn: dueDay,
      reference: d.reference.trim(), note: d.note.trim(), createdBy: me.id, createdByName: me.name,
    });
    if (proof) {
      const meta = await storeProof(me, { paymentId: String(doc._id), itineraryId, for: "client" }, proof);
      await ClientPayment.updateOne({ _id: doc._id }, { $set: { proof: meta } });
    }
    const label = PAYMENT_TYPE_LABEL[d.type];
    await logActivity(me, "operations", "client-payment", `Received ${fmtMoney(amount, "INR")} (${label.toLowerCase()}) from ${it.client?.name ?? "the client"} for ${it.number} (${d.mode})`, {
      entityId: itineraryId,
      after: { paymentId: String(doc._id), amount, type: d.type, receivedOn: d.receivedOn, balanceDueOn: dueDay ? d.balanceDueOn : null, mode: d.mode, reference: d.reference, screenshot: proof?.name ?? null },
    });
    refresh(itineraryId);
    return { ok: true, message: `${label} of ${fmtMoney(amount, "INR")} from the client recorded.` };
  } catch (e) {
    return actionError(e);
  }
}

/** Own entries with operations:edit; anyone's with operations:delete. */
async function ownClientPayment(me: CurrentUser, id: string) {
  const p = isId(id) ? await ClientPayment.findById(id).lean() : null;
  if (!p) return { error: "That payment no longer exists." } as const;
  if (String(p.createdBy) !== me.id && !me.role.permissions.operations?.includes("delete")) {
    return { error: "You can only change client payments you recorded." } as const;
  }
  return { p } as const;
}

export async function attachClientProof(paymentId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  try {
    const me = await assertPermission("operations", "edit");
    const proof = await readProof(fd);
    if (!proof) return { error: "Choose the screenshot to attach." };
    if ("error" in proof) return { error: proof.error };
    await dbConnect();
    const found = await ownClientPayment(me, paymentId);
    if ("error" in found) return { error: found.error };
    const { p } = found;
    const meta = await storeProof(me, { paymentId, itineraryId: String(p.itineraryId), for: "client" }, proof);
    await ClientPayment.updateOne({ _id: paymentId }, { $set: { proof: meta } });
    await logActivity(me, "operations", "client-payment-proof", `Screenshot ${p.proof ? "replaced" : "added"} for the client payment of ${fmtMoney(p.amount, "INR")}`, {
      entityId: String(p.itineraryId), after: { paymentId, screenshot: proof.name },
    });
    refresh(String(p.itineraryId));
    return { ok: true };
  } catch (e) {
    return actionError(e);
  }
}

export async function deleteClientPayment(id: string): Promise<{ ok?: boolean; error?: string }> {
  try {
    const me = await assertPermission("operations", "edit");
    await dbConnect();
    const found = await ownClientPayment(me, id);
    if ("error" in found) return { error: found.error };
    const { p } = found;
    await ClientPayment.deleteOne({ _id: id });
    await PaymentProof.deleteOne({ paymentId: id });
    const it = await Itinerary.findById(p.itineraryId).select("number").lean();
    await logActivity(me, "operations", "client-payment-delete", `Removed client payment of ${fmtMoney(p.amount, "INR")} on ${it?.number ?? "a trip"}`, {
      entityId: String(p.itineraryId), before: { ...p, _id: String(p._id) },
    });
    refresh(String(p.itineraryId));
    return { ok: true };
  } catch (e) {
    return actionError(e) ?? {};
  }
}
