"use client";

import { useState } from "react";
import { checkDecimal, cleanDecimal, formatAmount, formatQuantity, parseDecimal } from "@/lib/numbers";
import ColumnFilterButton from "./ColumnFilterButton";
import FilterPopover from "./FilterPopover";

/** What a range filters: money (2 decimals), a quantity (3), a percentage (2, ≤ 100) or a date. */
export type RangeKind = "amount" | "quantity" | "percent" | "date";

type RangeColumnFilterProps = {
  label: string;
  kind: RangeKind;
  /** Applied bounds from the URL (plain numbers "1234.5" or "yyyy-MM-dd"); undefined = open. */
  min: string | undefined;
  max: string | undefined;
  onChange: (min: string | null, max: string | null) => void;
};

const decimalsOf = (kind: RangeKind) => (kind === "quantity" ? 3 : 2);

/** A URL bound as the input's text (numbers with separators). */
function textOf(kind: RangeKind, value: string | undefined) {
  if (!value || kind === "date") return value ?? "";
  const number = Number(value);
  if (!Number.isFinite(number)) return "";
  return kind === "quantity" ? formatQuantity(number) : formatAmount(number);
}

/** The typed bound: null (empty), a plain value for the URL, or an error message. */
function parseBound(kind: RangeKind, text: string): { value: string | null } | { error: string } {
  if (!text.trim()) return { value: null };
  if (kind === "date") return /^\d{4}-\d{2}-\d{2}$/.test(text) ? { value: text } : { error: "تاريخ غير صحيح" };
  const check = checkDecimal(text, decimalsOf(kind));
  if (check === "negative") return { error: "القيمة يجب ألا تكون سالبة" };
  if (check === "decimals")
    return { error: kind === "quantity" ? "يُسمح بـ 3 أرقام عشرية فقط" : "يُسمح برقمين عشريين فقط" };
  if (check !== "ok") return { error: "أدخل رقمًا صحيحًا" };
  const number = parseDecimal(text) ?? 0;
  if (kind === "percent" && number > 100) return { error: "النسبة يجب ألا تزيد عن 100" };
  return { value: cleanDecimal(text) };
}

/** A column header's من / إلى filter (both inclusive, each optional; من ≤ إلى), applied with "تطبيق". */
export default function RangeColumnFilter({ label, kind, min, max, onChange }: RangeColumnFilterProps) {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const [fromText, setFromText] = useState("");
  const [toText, setToText] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const from = parseBound(kind, fromText);
  const to = parseBound(kind, toText);
  const fromValue = "value" in from ? from.value : null;
  const toValue = "value" in to ? to.value : null;
  const order =
    fromValue !== null &&
    toValue !== null &&
    (kind === "date" ? fromValue > toValue : Number(fromValue) > Number(toValue));
  const invalid = "error" in from || "error" in to || order;

  const open = (button: HTMLButtonElement) => {
    setFromText(textOf(kind, min));
    setToText(textOf(kind, max));
    setSubmitted(false);
    setAnchor(button);
  };
  const close = () => setAnchor(null);
  const apply = () => {
    setSubmitted(true);
    if (invalid) return;
    onChange(fromValue, toValue);
    close();
  };

  const input = (bound: "from" | "to") => {
    const text = bound === "from" ? fromText : toText;
    const parsed = bound === "from" ? from : to;
    const error = submitted && "error" in parsed ? parsed.error : undefined;
    return (
      <label className="block text-xs font-semibold">
        {bound === "from" ? "من" : "إلى"}
        <input
          type={kind === "date" ? "date" : "text"}
          inputMode={kind === "date" ? undefined : "decimal"}
          dir="ltr"
          autoFocus={bound === "from"}
          value={text}
          aria-invalid={error ? true : undefined}
          className="filter-search-input mt-1 h-9 w-full rounded-lg border border-border bg-surface px-2 text-xs font-normal text-foreground"
          onChange={(event) => (bound === "from" ? setFromText : setToText)(event.target.value)}
        />
        {error && <span className="mt-1 block font-normal text-danger">{error}</span>}
      </label>
    );
  };

  return (
    <>
      <ColumnFilterButton
        label={label}
        active={Boolean(min || max)}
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
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              apply();
            }}
            className="space-y-2"
          >
            <strong className="block text-xs font-semibold">{label}</strong>
            <div className="grid grid-cols-2 gap-2">
              {input("from")}
              {input("to")}
            </div>
            {submitted && order && <p className="text-xs text-danger">قيمة «من» يجب ألا تكون أكبر من «إلى»</p>}
            <div className="flex justify-end gap-2 border-t border-border pt-2">
              {(min || max) && (
                <button
                  type="button"
                  className="rounded-md px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-surface-muted"
                  onClick={() => {
                    onChange(null, null);
                    close();
                  }}
                >
                  مسح
                </button>
              )}
              <button
                type="submit"
                className="rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary-hover"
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
