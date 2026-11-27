"use client";
import { useEffect, useRef, useState, type RefObject } from "react";
import { MAX_PROOF_BYTES, PROOF_ACCEPT, PROOF_TYPES } from "@/lib/payments";

/**
 * File field "proof" for a payment screenshot / receipt: choose a file, or paste a screenshot (Ctrl+V) anywhere in
 * the surrounding form (`pasteTarget`). Shows a preview and refuses files over 5 MB before uploading.
 * The server checks the type and size again.
 */
export function ProofInput({ pasteTarget }: { pasteTarget: RefObject<HTMLElement | null> }) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<{ url: string | null; name: string } | null>(null);
  const [err, setErr] = useState("");

  const pick = (file: File | null) => {
    setErr("");
    if (preview?.url) URL.revokeObjectURL(preview.url);
    if (!file) return setPreview(null);
    if (!(PROOF_TYPES as readonly string[]).includes(file.type)) {
      if (input.current) input.current.value = "";
      setPreview(null);
      return setErr("Use a PNG, JPEG or WebP screenshot, or a PDF receipt.");
    }
    if (file.size > MAX_PROOF_BYTES) {
      if (input.current) input.current.value = "";
      setPreview(null);
      return setErr("That file is larger than 5 MB. Crop it or save it as JPEG.");
    }
    setPreview({ url: file.type.startsWith("image/") ? URL.createObjectURL(file) : null, name: file.name || "screenshot" });
  };

  // Paste a screenshot straight from the clipboard.
  useEffect(() => {
    const el = pasteTarget.current;
    if (!el) return;
    const onPaste = (e: ClipboardEvent) => {
      const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith("image/"));
      if (!file || !input.current) return;
      e.preventDefault();
      const named = new File([file], `screenshot-${Date.now()}.${file.type.split("/")[1] ?? "png"}`, { type: file.type });
      const dt = new DataTransfer();
      dt.items.add(named);
      input.current.files = dt.files;
      pick(named);
    };
    el.addEventListener("paste", onPaste);
    return () => el.removeEventListener("paste", onPaste);
  });

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={input}
          type="file"
          name="proof"
          accept={PROOF_ACCEPT}
          onChange={(e) => pick(e.target.files?.[0] ?? null)}
          className="max-w-full text-xs file:mr-2 file:rounded-md file:border file:border-border file:bg-surface file:px-3 file:py-1.5 file:text-sm hover:file:bg-background"
        />
        <span className="text-xs text-muted">or paste a screenshot (Ctrl+V) · PNG, JPEG, WebP or PDF, max 5 MB</span>
      </div>
      {preview && (
        <div className="flex items-center gap-3">
          {preview.url ? (
            // eslint-disable-next-line @next/next/no-img-element -- local blob preview
            <img src={preview.url} alt="Screenshot preview" className="h-20 max-w-40 rounded border border-border object-cover" />
          ) : (
            <span className="rounded border border-border px-2 py-1 text-xs">PDF</span>
          )}
          <span className="truncate text-xs text-muted">{preview.name}</span>
          <button
            type="button"
            className="text-xs text-muted hover:text-red-700"
            onClick={() => {
              if (input.current) input.current.value = "";
              pick(null);
            }}
          >
            Remove
          </button>
        </div>
      )}
      {err && <p className="text-xs text-red-700">{err}</p>}
    </div>
  );
}
