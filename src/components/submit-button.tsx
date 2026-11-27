"use client";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui";
import { useActionFormPending } from "@/components/action-form";
import type { ComponentProps } from "react";

export function SubmitButton({ children, pendingText, ...p }: ComponentProps<typeof Button> & { pendingText?: string }) {
  const { pending: formPending } = useFormStatus();
  const ctxPending = useActionFormPending();
  const pending = formPending || ctxPending;
  return (
    <Button type="submit" disabled={pending} {...p}>
      {pending ? (pendingText ?? "Saving…") : children}
    </Button>
  );
}
