"use client";

import { useState } from "react";
import ColumnFilterButton from "./ColumnFilterButton";
import FilterPopover from "./FilterPopover";

type AttachmentsColumnFilterProps = {
  label: string;
  /** `?hasAttachments=` from the URL: "true" | "false"; undefined = الكل. */
  value: string | undefined;
  onChange: (value: "true" | "false" | null) => void;
};

const CHOICES = [
  { value: null, label: "الكل" },
  { value: "true", label: "يوجد" },
  { value: "false", label: "لا يوجد" },
] as const;

/** A المرفقات column's filter: الكل · يوجد · لا يوجد (applied at once). */
export default function AttachmentsColumnFilter({ label, value, onChange }: AttachmentsColumnFilterProps) {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const close = () => setAnchor(null);

  return (
    <>
      <ColumnFilterButton
        label={label}
        active={value === "true" || value === "false"}
        expanded={anchor !== null}
        onClick={(button) => (anchor ? close() : setAnchor(button))}
      />
      {anchor && (
        <FilterPopover
          anchor={anchor}
          ariaLabel={`تصفية ${label}`}
          className="w-48 rounded-xl border border-border bg-surface p-3 text-foreground shadow-lg"
          onClose={close}
        >
          <fieldset>
            <legend className="mb-2 text-xs font-semibold">{label}</legend>
            {CHOICES.map((choice) => (
              <label
                key={choice.label}
                className="flex cursor-pointer items-center gap-2 rounded-md px-1 py-1.5 text-xs hover:bg-surface-muted"
              >
                <input
                  type="radio"
                  name={`attachments-${label}`}
                  checked={(value ?? null) === choice.value}
                  onChange={() => {
                    onChange(choice.value);
                    close();
                  }}
                />
                {choice.label}
              </label>
            ))}
          </fieldset>
        </FilterPopover>
      )}
    </>
  );
}
