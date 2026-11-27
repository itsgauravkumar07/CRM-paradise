"use client";
import { useState, useTransition, type ReactNode } from "react";
import { Button } from "@/components/ui";
import type { FormState } from "@/lib/form";

/** A button that runs a server action (optionally after confirm) and shows its result inline. */
export function ActionButton({
  action,
  confirmText,
  children,
  variant = "secondary",
  className,
}: {
  action: () => Promise<FormState>;
  confirmText?: string;
  children: ReactNode;
  variant?: "primary" | "secondary" | "danger" | "ghost";
  className?: string;
}) {
  const [pending, start] = useTransition();
  const [state, setState] = useState<FormState>();
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button
        type="button"
        variant={variant}
        className={className}
        disabled={pending}
        onClick={() => {
          if (confirmText && !confirm(confirmText)) return;
          start(async () => setState(await action()));
        }}
      >
        {pending ? "Working…" : children}
      </Button>
      {state?.error && <span role="alert" className="text-xs text-red-700">{state.error}</span>}
    </span>
  );
}
