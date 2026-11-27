"use client";
import { useActionState, useState } from "react";
import { saveCompanySettings } from "./actions";
import { Alert, Card, Field, Input, Select, Textarea, buttonClass } from "@/components/ui";
import { QUOTE_STYLES, QUOTE_STYLE_KEYS } from "@/lib/quote-styles";
import { SubmitButton } from "@/components/submit-button";
import { ActionForm } from "@/components/action-form";
import { PhotoField } from "@/components/photo-field";
import { isPageLink } from "@/lib/photos";
import type { CompanySettings } from "@/lib/company";

export function CompanyForm({ company: c, readOnly }: { company: CompanySettings; readOnly?: boolean }) {
  // A website link saved as the logo (never an image): leave it out of the field so saving clears it.
  const pageLogo = !!c.logoUrl && isPageLink(c.logoUrl);
  const [state, action] = useActionState(saveCompanySettings, undefined);
  const [style, setStyle] = useState<string>(c.pdfStyle);
  return (
    <ActionForm action={action} state={state} className="space-y-5">
      {state?.error && <Alert>{state.error}</Alert>}
      {state?.ok && <Alert tone="success">{state.message}</Alert>}
      <fieldset disabled={readOnly} className="space-y-5">
        <Card className="p-6">
          <h2 className="font-semibold">Company</h2>
          <p className="mb-4 mt-0.5 text-muted">Header and footer of every quote PDF and share link.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Company name" required><Input name="name" defaultValue={c.name} required /></Field>
            <Field label="Tagline"><Input name="tagline" defaultValue={c.tagline} placeholder="e.g. Your journey, our care" /></Field>
            <div className="sm:col-span-2">
              {pageLogo && (
                <p className="mb-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                  The saved logo link ({c.logoUrl}) is a web page, not an image, so quotes use the bundled Paradise Yatra logo.
                  Upload your logo file below and save.
                </p>
              )}
              <PhotoField label="Logo" name="logoUrl" max={1} original defaultValue={[pageLogo ? "" : c.logoUrl]} disabled={readOnly}
                hint="Shown at the top of quotes. Empty = the bundled Paradise Yatra logo. Upload a large PNG with a transparent background (or paste an https:// link to an image file, not a web page)." />
            </div>
            <div className="sm:col-span-2"><Field label="Address"><Textarea name="address" rows={2} defaultValue={c.address} /></Field></div>
            <Field label="Phone"><Input name="phone" defaultValue={c.phone} /></Field>
            <Field label="Email"><Input name="email" type="email" defaultValue={c.email} /></Field>
            <Field label="Website"><Input name="website" defaultValue={c.website} placeholder="paradiseyatra.com" /></Field>
            <Field label="GSTIN"><Input name="gstin" defaultValue={c.gstin} /></Field>
          </div>
        </Card>

        <Card className="p-6">
          <h2 className="font-semibold">Payment details</h2>
          <p className="mb-4 mt-0.5 text-muted">Shown on quotes. Leave blank to hide.</p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Account name"><Input name="accountName" defaultValue={c.bank.accountName} /></Field>
            <Field label="Account number"><Input name="accountNumber" defaultValue={c.bank.accountNumber} /></Field>
            <Field label="IFSC"><Input name="ifsc" defaultValue={c.bank.ifsc} /></Field>
            <Field label="Bank"><Input name="bankName" defaultValue={c.bank.bankName} /></Field>
            <Field label="Branch"><Input name="branch" defaultValue={c.bank.branch} /></Field>
            <Field label="UPI ID"><Input name="upiId" defaultValue={c.upiId} placeholder="name@bank" /></Field>
            <div className="sm:col-span-2 lg:col-span-3">
              <Field label="Payment terms" hint="e.g. 30% advance to confirm, balance 15 days before travel">
                <Textarea name="paymentTerms" rows={3} defaultValue={c.paymentTerms} />
              </Field>
            </div>
          </div>
        </Card>

        <Card className="p-6">
          <h2 className="font-semibold">Terms on quotes</h2>
          <div className="mt-4 grid gap-4">
            <Field label="Quote valid for (days)" hint="Shown as 'valid until' from the day it was priced. 0 = don't show.">
              <Input name="quoteValidityDays" type="number" min={0} max={365} defaultValue={c.quoteValidityDays} className="w-32" />
            </Field>
            <Field label="Default PDF style" hint="Used for quotes that haven't picked a style. Sales can choose another style on each quote.">
              <div className="flex flex-wrap items-center gap-2">
                <Select name="pdfStyle" defaultValue={c.pdfStyle} onChange={(e) => setStyle(e.target.value)} className="w-auto max-w-full">
                  {QUOTE_STYLE_KEYS.map((k) => <option key={k} value={k}>{QUOTE_STYLES[k].label}: {QUOTE_STYLES[k].description}</option>)}
                </Select>
                <a
                  href={`/print/sample?${new URLSearchParams({ style, back: "/settings?tab=company" })}`}
                  target="_blank" rel="noopener" className={buttonClass("secondary")}
                >
                  Preview styles
                </a>
              </div>
            </Field>
            <Field label="Terms and conditions" hint="One point per line"><Textarea name="terms" rows={6} defaultValue={c.terms} /></Field>
            <Field label="Cancellation policy" hint="One point per line"><Textarea name="cancellationPolicy" rows={6} defaultValue={c.cancellationPolicy} /></Field>
          </div>
        </Card>
      </fieldset>
      {!readOnly && <SubmitButton>Save company details</SubmitButton>}
    </ActionForm>
  );
}
