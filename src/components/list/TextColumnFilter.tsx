"use client";

import { useState } from "react";
import { toLatinDigits } from "@/lib/numbers";
import ColumnFilterButton from "./ColumnFilterButton";
import FilterPopover from "./FilterPopover";

/** The API's limit for a text filter. */
export const MAX_TEXT_FILTER_LENGTH = 200;

type TextColumnFilterProps = {
  label: string;
  /** Applied value (from the URL); undefined = no filter. */
  value: string | undefined;
  onChange: (value: string | null) => void;
  /** "يساوي" for the number columns the API matches exactly (e.g. رقم العقد); default "يحتوي على". */
  exact?: boolean;
  /** Numbers / codes: typed left-to-right. */
  ltr?: boolean;
};

/** A column header's text filter: typed, then applied with "تطبيق" or Enter (Arabic-Indic digits → Latin). */
export default function TextColumnFilter({
  label,
  value,
  onChange,
  exact = false,
  ltr = false,
}: TextColumnFilterProps) {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const [text, setText] = useState(value ?? "");
  const tooLong = text.trim().length > MAX_TEXT_FILTER_LENGTH;

  const open = (button: HTMLButtonElement) => {
    setText(value ?? ""); // start from the applied value
    setAnchor(button);
  };
  const close = () => setAnchor(null);
  const apply = () => {
    if (tooLong) return;
    onChange(toLatinDigits(text).trim() || null);
    close();
  };

  return (
    <>
      <ColumnFilterButton
        label={label}
        active={Boolean(value)}
        expanded={anchor !== null}
        onClick={(button) => (anchor ? close() : open(button))}
      />
      {anchor && (
        <FilterPopover
          anchor={anchor}
          ariaLabel={`تصفية ${label}`}
          className="w-72 rounded-xl border border-border bg-surface p-3 text-foreground shadow-lg"
          onClose={close}
        >
          <form
            onSubmit={(event) => {
              event.preventDefault();
              apply();
            }}
            className="space-y-2"
          >
            <label className="block text-xs font-semibold">
              {label} {exact ? "يساوي" : "يحتوي على"}
              <input
                type="search"
                autoFocus
                dir={ltr ? "ltr" : undefined}
                value={text}
                aria-invalid={tooLong || undefined}
                className="filter-search-input mt-1 h-9 w-full rounded-lg border border-border bg-surface px-2 text-xs font-normal text-foreground"
                onChange={(event) => setText(event.target.value)}
              />
            </label>
            {tooLong && <p className="text-xs text-danger">يجب ألا يزيد النص عن {MAX_TEXT_FILTER_LENGTH} حرف</p>}
            <div className="flex justify-end gap-2 border-t border-border pt-2">
              {value && (
                <button
                  type="button"
                  className="rounded-md px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-surface-muted"
                  onClick={() => {
                    onChange(null);
                    close();
                  }}
                >
                  مسح
                </button>
              )}
              <button
                type="submit"
                disabled={tooLong}
                className="rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50"
              >
                تطبيق
              </button>
            </div>
          </form>
        </FilterPopover>
      )}
    </>
  );
}
