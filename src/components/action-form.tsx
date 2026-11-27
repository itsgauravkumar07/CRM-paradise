"use client";
import { createContext, useContext, useEffect, useRef, useTransition, type ComponentProps } from "react";
import type { FormState } from "@/lib/form";

const PendingContext = createContext(false);
export const useActionFormPending = () => useContext(PendingContext);

/**
 * A <form> for useActionState actions that does NOT clear what the user typed when the
 * action returns an error (React's `<form action>` resets fields after every submit).
 * Pass `resetOnSuccess` on "add" forms to clear them after a successful save.
 */
export function ActionForm({
  action,
  state,
  resetOnSuccess,
  children,
  ...rest
}: Omit<ComponentProps<"form">, "action" | "onSubmit"> & {
  action: (fd: FormData) => void;
  state?: FormState;
  resetOnSuccess?: boolean;
}) {
  const ref = useRef<HTMLFormElement>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    if (resetOnSuccess && state?.ok) ref.current?.reset();
  }, [state, resetOnSuccess]);

  return (
    <PendingContext value={pending}>
      <form
        ref={ref}
        {...rest}
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          start(() => action(fd));
        }}
      >
        {children}
      </form>
    </PendingContext>
  );
}
