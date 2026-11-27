"use client";
import type { ComponentProps } from "react";
import { Select } from "@/components/ui";

/**
 * A <Select> for GET filter forms that applies the filter as soon as it changes (no "Filter" click needed).
 * `clears` empties other fields first, e.g. the city when the destination changes (an old city would otherwise
 * stay in the URL and filter on a city of another destination).
 */
export function FilterSelect({ clears = [], ...p }: ComponentProps<"select"> & { clears?: string[] }) {
  return (
    <Select
      {...p}
      onChange={(e) => {
        const form = e.currentTarget.form;
        if (!form) return;
        for (const name of clears) {
          const el = form.elements.namedItem(name);
          if (el instanceof HTMLSelectElement || el instanceof HTMLInputElement) el.value = "";
        }
        form.requestSubmit();
      }}
    />
  );
}
