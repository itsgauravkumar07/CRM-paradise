"use client";
import { useEffect, useRef, useState } from "react";

/**
 * Photo in the client quote. Pasted links break (moved / deleted pictures, or a web page instead of an image): instead
 * of a broken-image icon in the PDF, the photo switches to `fallback` (e.g. the bundled logo) or just disappears.
 * Also catches images that failed before React hydrated (onError missed).
 */
export function QuoteImage({ src, alt, className, fallback }: { src: string; alt: string; className?: string; fallback?: string }) {
  const ref = useRef<HTMLImageElement>(null);
  // 0 = src, 1 = fallback, 2 = nothing
  const [stage, setStage] = useState(0);
  const next = () => setStage((s) => (s === 0 && fallback ? 1 : 2));
  const shown = stage === 0 ? src : stage === 1 ? fallback : undefined;
  useEffect(() => {
    const img = ref.current;
    if (img && img.complete && img.naturalWidth === 0) next(); // image failed before hydration
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the first render's image can fail before hydration
  }, []);
  if (!shown) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- external photo links from master data
    <img key={shown} ref={ref} src={shown} alt={alt} className={className} loading="eager" referrerPolicy="no-referrer" onError={next} />
  );
}
