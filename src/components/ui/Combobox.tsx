"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type Ref } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, X } from "lucide-react";
import { normalizeArabic } from "@/lib/arabicText";
import { cn } from "@/lib/cn";

export type ComboboxOption = { value: string; label: string; disabled?: boolean };

type ComboboxProps = {
  options: ComboboxOption[];
  /** Selected value; "" = nothing selected. */
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  label?: string;
  /** Accessible name when there is no visible label. */
  "aria-label"?: string;
  placeholder?: string;
  error?: string;
  disabled?: boolean;
  /** Shown in the list while options are loading. */
  loading?: boolean;
  /** Shown when no option matches the typed text. */
  emptyText?: string;
  /** Shows a "مسح" button while something is selected (e.g. an optional filter). */
  clearable?: boolean;
  /** Marks the label with a red star (validation stays in the form). */
  required?: boolean;
  inputRef?: Ref<HTMLInputElement>;
  /** Places the list outside a dialog’s scrollable body. */
  portalList?: boolean;
  className?: string;
};

/** Arabic-friendly matching (shared with the column filters). */
const normalize = normalizeArabic;

function filterOptions(options: ComboboxOption[], query: string | null) {
  const needle = query ? normalize(query) : "";
  return needle ? options.filter((option) => normalize(option.label).includes(needle)) : options;
}

/** First enabled option from `from` in direction `step`, or -1. */
function findEnabled(list: ComboboxOption[], from: number, step: 1 | -1) {
  for (let index = from; index >= 0 && index < list.length; index += step) {
    if (!list[index].disabled) return index;
  }
  return -1;
}

/**
 * Text input with a filtered option list (ARIA combobox). Type to filter, ↑/↓ to move,
 * Enter to choose, Esc to close (without closing the dialog). Leaving the field with text that
 * matches no option restores the selected one; leaving it empty clears the selection.
 */
export function Combobox({
  options,
  value,
  onChange,
  onBlur,
  label,
  "aria-label": ariaLabel,
  placeholder,
  error,
  disabled = false,
  loading = false,
  emptyText = "لا توجد نتائج",
  clearable = false,
  required = false,
  inputRef,
  portalList = false,
  className,
}: ComboboxProps) {
  const id = useId();
  const inputId = `${id}-input`;
  const listId = `${id}-list`;
  const messageId = `${id}-message`;

  const [open, setOpen] = useState(false);
  /** Text being typed; null = show the selected option's label. */
  const [query, setQuery] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(-1);
  const anchorRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [portalHost, setPortalHost] = useState<HTMLElement | null>(null);
  const setAnchor = useCallback((anchor: HTMLDivElement | null) => {
    anchorRef.current = anchor;
    if (portalList && anchor) {
      setPortalHost(anchor.closest<HTMLElement>('[role="dialog"]') ?? document.body);
    }
  }, [portalList]);

  useLayoutEffect(() => {
    if (!portalList || !open || !portalHost) return;
    const anchor = anchorRef.current;
    const list = listRef.current;
    if (!anchor || !list) return;

    const viewport = window.visualViewport;
    const gap = 4;
    const viewportPadding = 8;
    const maxListHeight = 224;

    const positionList = () => {
      const rect = anchor.getBoundingClientRect();
      const viewportTop = viewport?.offsetTop ?? 0;
      const viewportBottom = viewportTop + (viewport?.height ?? window.innerHeight);
      const below = viewportBottom - rect.bottom - gap - viewportPadding;
      const above = rect.top - viewportTop - gap - viewportPadding;
      const placeAbove = below < Math.min(list.scrollHeight, maxListHeight) && above > below;
      Object.assign(list.style, {
        left: rect.left + "px",
        width: rect.width + "px",
        maxHeight: Math.max(0, Math.min(placeAbove ? above : below, maxListHeight)) + "px",
        top: placeAbove ? "auto" : rect.bottom + gap + "px",
        bottom: placeAbove ? window.innerHeight - rect.top + gap + "px" : "auto",
      });
    };

    positionList();
    window.addEventListener("resize", positionList);
    window.addEventListener("scroll", positionList, true);
    viewport?.addEventListener("resize", positionList);
    viewport?.addEventListener("scroll", positionList);
    return () => {
      window.removeEventListener("resize", positionList);
      window.removeEventListener("scroll", positionList, true);
      viewport?.removeEventListener("resize", positionList);
      viewport?.removeEventListener("scroll", positionList);
    };
  }, [portalList, portalHost, open, loading, options.length, query]);

  const selected = options.find((option) => option.value === value);
  const filtered = useMemo(() => filterOptions(options, query), [options, query]);
  const firstEnabled = (from: number, step: 1 | -1) => findEnabled(filtered, from, step);
  const optionId = (index: number) => `${id}-option-${index}`;

  // Keep the highlighted option visible while moving with the arrow keys.
  useEffect(() => {
    if (open && activeIndex >= 0) {
      const option = document.getElementById(id + "-option-" + activeIndex);
      const list = listRef.current;
      if (portalList && list && option) {
        const top = option.offsetTop;
        const bottom = top + option.offsetHeight;
        if (top < list.scrollTop) list.scrollTop = top;
        else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
      } else {
        option?.scrollIntoView({ block: "nearest" });
      }
    }
  }, [id, open, activeIndex, portalList]);

  const openList = () => {
    if (disabled) return;
    setOpen(true);
    const selectedIndex = filtered.findIndex((option) => option.value === value);
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : firstEnabled(0, 1));
  };

  const close = () => {
    setOpen(false);
    setActiveIndex(-1);
  };

  const choose = (option: ComboboxOption) => {
    if (option.disabled) return;
    onChange(option.value);
    setQuery(null);
    close();
  };

  const commitTyped = () => {
    if (query !== null) {
      const typed = normalize(query);
      if (!typed) onChange("");
      else {
        const exact = options.find((option) => !option.disabled && normalize(option.label) === typed);
        if (exact) onChange(exact.value);
      }
      setQuery(null);
    }
    close();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    switch (event.key) {
      case "ArrowDown":
      case "ArrowUp": {
        event.preventDefault();
        if (!open) {
          openList();
          break;
        }
        const step = event.key === "ArrowDown" ? 1 : -1;
        const next = firstEnabled(activeIndex + step, step);
        if (next !== -1) setActiveIndex(next);
        break;
      }
      case "Enter": {
        // While the list is open, Enter belongs to the list: never submit the form.
        if (open) {
          event.preventDefault();
          if (activeIndex >= 0 && filtered[activeIndex]) choose(filtered[activeIndex]);
        }
        break;
      }
      case "Escape": {
        if (open || query !== null) {
          event.preventDefault();
          // Keep the surrounding dialog open (its Esc listener is on the document).
          event.nativeEvent.stopImmediatePropagation();
          setQuery(null);
          close();
        }
        break;
      }
    }
  };

  const activeId = open && activeIndex >= 0 ? optionId(activeIndex) : undefined;
  const message = error;
  const showClear = clearable && !disabled && value !== "";

  const list = open && (
    <ul
      ref={listRef}
      id={listId}
      role="listbox"
      aria-label={label ?? ariaLabel}
      // preventDefault on mousedown keeps focus in the input (option clicks and the scrollbar).
      onMouseDown={(event) => event.preventDefault()}
      className={cn(
        "z-20 max-h-56 overflow-y-auto rounded-lg border border-border bg-surface py-1 shadow-lg",
        portalList ? "fixed overscroll-contain" : "absolute inset-x-0 top-full mt-1"
      )}
    >
      {loading ? (
        <li className="px-3 py-2 text-sm text-muted-foreground">جاري التحميل…</li>
      ) : filtered.length === 0 ? (
        <li className="px-3 py-2 text-sm text-muted-foreground">{emptyText}</li>
      ) : (
        filtered.map((option, index) => (
          <li
            key={option.value}
            id={optionId(index)}
            role="option"
            aria-selected={option.value === value}
            aria-disabled={option.disabled || undefined}
            onClick={() => choose(option)}
            onMouseEnter={() => !option.disabled && setActiveIndex(index)}
            className={cn(
              "cursor-pointer px-3 py-2 text-sm",
              index === activeIndex && "bg-primary-soft text-primary-text",
              option.value === value && "font-semibold",
              option.disabled && "cursor-not-allowed opacity-50"
            )}
          >
            {option.label}
          </li>
        ))
      )}
    </ul>
  );

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      {label && (
        <label htmlFor={inputId} className="text-sm font-semibold text-foreground">
          {label}
          {required && (
            <span className="ms-1 text-danger" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}
      <div ref={setAnchor} className="relative">
        <input
          ref={inputRef}
          id={inputId}
          type="text"
          role="combobox"
          autoComplete="off"
          aria-label={label ? undefined : ariaLabel}
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-autocomplete="list"
          aria-activedescendant={activeId}
          aria-invalid={error ? true : undefined}
          aria-describedby={message ? messageId : undefined}
          placeholder={placeholder}
          disabled={disabled}
          value={query ?? selected?.label ?? ""}
          onChange={(event) => {
            const text = event.target.value;
            setQuery(text);
            setOpen(true);
            setActiveIndex(findEnabled(filterOptions(options, text), 0, 1));
          }}
          onClick={() => (open ? close() : openList())}
          onKeyDown={handleKeyDown}
          onBlur={() => {
            commitTyped();
            onBlur?.();
          }}
          aria-required={required || undefined}
          className={cn(
            "h-11 w-full rounded-lg border bg-surface ps-3 text-sm text-foreground shadow-sm",
            showClear ? "pe-16" : "pe-9",
            "focus:border-primary focus:ring-2 focus:ring-primary/20",
            "disabled:cursor-not-allowed disabled:opacity-60",
            error ? "border-danger focus:border-danger focus:ring-danger/20" : "border-border"
          )}
        />
        <ChevronDown
          size={16}
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
        />
        {showClear && (
          <button
            type="button"
            onClick={() => {
              onChange("");
              setQuery(null);
              close();
              // The button disappears: keep focus in the field.
              document.getElementById(inputId)?.focus();
            }}
            aria-label={`مسح ${label ?? ariaLabel ?? "الاختيار"}`}
            title="مسح"
            className="absolute top-1/2 left-8 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:bg-surface-muted hover:text-foreground"
          >
            <X size={14} aria-hidden="true" />
          </button>
        )}

        {list && (portalList ? (portalHost && createPortal(list, portalHost)) : list)}
      </div>
      {message && (
        <p id={messageId} className="text-xs text-danger">
          {message}
        </p>
      )}
    </div>
  );
}

export default Combobox;
