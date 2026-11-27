import type { ReactNode } from "react";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex size-11 items-center justify-center rounded-xl bg-brand text-lg font-bold text-white">PY</div>
          <p className="text-base font-semibold">Paradise Yatra CRM</p>
        </div>
        {children}
      </div>
    </main>
  );
}
