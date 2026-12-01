"use client";

import { useId } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";

type DateFilterProps = {
  /** Shown before the input, e.g. "من تاريخ". */
  label: string;
  /** Applied value from the URL ("yyyy-MM-dd"); undefined = no filter. */
  value: string | undefined;
  onChange: (value: string | null) => void;
  /** Marks the input invalid (the message is shown by the page, e.g. a من / إلى range check). */
  invalid?: boolean;
  /** id of the element with that message. */
  describedBy?: string;
};

/** A clearable date filter for the `ListPage` toolbar; a picked date is applied at once. */
export function DateFilter({ label, value, onChange, invalid = false, describedBy }: DateFilterProps) {
  const id = useId();
  return (
    <div className="flex w-full items-center gap-2 sm:w-auto">
      <label htmlFor={id} className="text-sm font-semibold whitespace-nowrap text-foreground">
        {label}
      </label>
      <div className="relative flex-1 sm:w-44 sm:flex-none">
        <input
          id={id}
          type="date"
          dir="ltr"
          value={value ?? ""}
          onChange={(event) => onChange(event.target.value || null)}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          className={cn(
            "h-11 w-full rounded-lg border bg-surface px-3 text-sm text-foreground shadow-sm",
            "focus:border-primary focus:ring-2 focus:ring-primary/20",
            value && "pl-9",
            invalid ? "border-danger focus:border-danger focus:ring-danger/20" : "border-border"
          )}
        />
        {value && (
          <button
            type="button"
            onClick={() => onChange(null)}
            aria-label={`مسح ${label}`}
            title="مسح"
            className="absolute top-1/2 left-2 -translate-y-1/2 rounded-md p-1.5 text-muted-foreground hover:bg-surface-muted hover:text-foreground"
          >
            <X size={16} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
