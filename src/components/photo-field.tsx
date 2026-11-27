"use client";
import { useRef, useState, type ClipboardEvent, type DragEvent } from "react";
import { uploadPhoto } from "@/app/(app)/photo-actions";
import { MAX_PHOTO_BYTES, PHOTO_MAX_SIDE, isPhotoSrc } from "@/lib/photos";
import { cx } from "@/components/ui";

/**
 * Photos for a master-data record: upload (button, drag and drop, or Ctrl+V), or paste an https link. Submits as a
 * hidden field `name` holding the links one per line, so the existing actions (photoLinks / isPhotoLink) read it
 * unchanged. The first photo is the main one (used first in the PDF). `max={1}` = a single photo (cover / vehicle).
 * Photos are shrunk in the browser to PHOTO_MAX_SIDE (JPEG) before upload.
 */
export function PhotoField({ label, hint, ...p }: Props & { label: string; hint?: string }) {
  // Not <Field>: that is a <label>, and a click anywhere inside a label would open the file picker.
  return (
    <div className="space-y-1.5">
      <span className="block font-medium">{label}</span>
      <PhotoBox {...p} />
      {hint && <span className="block text-xs text-muted">{hint}</span>}
    </div>
  );
}

type Props = {
  name: string; defaultValue: string[]; max?: number; disabled?: boolean; compact?: boolean;
  /** Upload the file as it is (no shrinking / JPEG): for logos, which need their transparent background. */
  original?: boolean;
};

/** The photo box alone (for inline forms, e.g. vehicles). */
export function PhotoBox({ name, defaultValue, max = 20, disabled, compact, original }: Props) {
  const [urls, setUrls] = useState(() => defaultValue.filter(Boolean).slice(0, max));
  const [busy, setBusy] = useState(0);
  const [error, setError] = useState("");
  const [link, setLink] = useState("");
  const [over, setOver] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const single = max === 1;
  const full = urls.length >= max;

  const add = (u: string) => setUrls((xs) => (single ? [u] : xs.includes(u) ? xs : [...xs, u].slice(0, max)));

  async function upload(files: File[]) {
    setError("");
    const room = single ? 1 : max - urls.length;
    const list = files.filter((f) => f.type.startsWith("image/") || !f.type).slice(0, Math.max(room, 0));
    if (!list.length) {
      setError(room <= 0 ? `At most ${max} photos.` : "Choose a photo (JPEG, PNG or WebP).");
      return;
    }
    for (const f of list) {
      setBusy((n) => n + 1);
      try {
        const fd = new FormData();
        fd.append("photo", original ? f : await shrink(f));
        const r = await uploadPhoto(fd);
        if ("error" in r) setError(r.error);
        else add(r.url);
      } catch {
        setError("The upload failed. Check your connection and try again.");
      } finally {
        setBusy((n) => n - 1);
      }
    }
  }

  function addLink() {
    const u = link.trim();
    if (!u) return;
    if (!isPhotoSrc(u)) return setError("Photo links must start with https://");
    if (full && !single) return setError(`At most ${max} photos.`);
    setError("");
    add(u);
    setLink("");
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    if (!disabled) upload([...e.dataTransfer.files]);
  };
  const onPaste = (e: ClipboardEvent) => {
    const files = [...e.clipboardData.files].filter((f) => f.type.startsWith("image/"));
    if (!files.length || disabled) return;
    e.preventDefault();
    upload(files);
  };

  return (
    <div
      className={cx("rounded-lg border border-dashed p-2.5 transition-colors", over ? "border-brand bg-brand/5" : "border-border")}
      onDragOver={(e) => { e.preventDefault(); if (!disabled) setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
      onPaste={onPaste}
    >
      <input type="hidden" name={name} value={urls.join("\n")} />
      {urls.length > 0 && (
        <ul className={cx("mb-2 grid gap-2", compact ? "grid-cols-[repeat(auto-fill,72px)]" : "grid-cols-[repeat(auto-fill,minmax(104px,1fr))]")}>
          {urls.map((u, i) => (
            <li key={u} className="group relative overflow-hidden rounded-md border border-border bg-background">
              {/* eslint-disable-next-line @next/next/no-img-element -- uploaded / external photo links */}
              <img src={u} alt="" className={cx("w-full object-cover", compact ? "h-12" : "h-20")} referrerPolicy="no-referrer" />
              {i === 0 && !single && <span className="absolute left-1 top-1 rounded bg-black/60 px-1 text-[10px] font-medium text-white">Main</span>}
              {!disabled && (
                <div className="absolute inset-x-0 bottom-0 flex justify-end gap-1 bg-linear-to-t from-black/60 to-transparent p-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                  {i > 0 && (
                    <button type="button" title="Make main photo" onClick={() => setUrls((xs) => [u, ...xs.filter((x) => x !== u)])}
                      className="rounded bg-white/90 px-1 text-[10px] font-medium text-gray-900">Main</button>
                  )}
                  <button type="button" title="Remove photo" aria-label="Remove photo" onClick={() => setUrls((xs) => xs.filter((x) => x !== u))}
                    className="rounded bg-white/90 px-1.5 text-[11px] font-bold text-red-700">×</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {!disabled && (
        <div className="flex flex-wrap items-center gap-2">
          {(!full || single) && (
            <button type="button" onClick={() => fileRef.current?.click()} disabled={busy > 0}
              className="h-8 rounded-md border border-border bg-surface px-3 text-sm font-medium hover:bg-background disabled:opacity-60">
              {busy > 0 ? "Uploading…" : single && urls.length ? "Replace photo" : single ? "Upload photo" : "Upload photos"}
            </button>
          )}
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple={!single} className="hidden"
            onChange={(e) => { upload([...(e.target.files ?? [])]); e.target.value = ""; }} />
          <input
            value={link}
            onChange={(e) => setLink(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addLink(); } }}
            placeholder="or paste a https:// link"
            aria-label="Photo link"
            className="h-8 min-w-0 flex-1 rounded-md border border-border bg-surface px-2 text-sm outline-none focus:border-brand"
          />
          {link.trim() && <button type="button" onClick={addLink} className="h-8 rounded-md px-2 text-sm font-medium text-brand hover:underline">Add</button>}
        </div>
      )}
      {!disabled && !compact && <p className="mt-1.5 text-xs text-muted">{single ? "Drag a photo here or press Ctrl+V to paste one." : "Drag photos here or press Ctrl+V to paste one. The first photo is the main one."}</p>}
      {disabled && !urls.length && <p className="text-xs text-muted">No photos.</p>}
      {error && <p className="mt-1.5 text-xs text-red-600" role="alert">{error}</p>}
    </div>
  );
}

/** Downscale to PHOTO_MAX_SIDE and re-encode as JPEG (white behind transparency). Keeps the original if that fails. */
async function shrink(f: File): Promise<File> {
  try {
    const bmp = await createImageBitmap(f);
    const scale = Math.min(1, PHOTO_MAX_SIDE / Math.max(bmp.width, bmp.height));
    if (scale === 1 && f.type === "image/jpeg" && f.size < 600 * 1024) return f;
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    const g = c.getContext("2d")!;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close();
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.85));
    if (!blob || (blob.size > f.size && f.size <= MAX_PHOTO_BYTES)) return f;
    return new File([blob], f.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return f;
  }
}
