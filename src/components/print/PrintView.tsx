"use client";

import { Fragment, useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { formatDateTime } from "@/lib/formatDate";

export type PrintColumn<T> = {
  header: string;
  cell: (row: T) => ReactNode;
  /** Keep line breaks (e.g. notes). */
  multiline?: boolean;
};

/** What to print: built from the exported rows. */
export type PrintJob<T> = {
  title: string;
  /** Active filters as "label: value" (empty → "الكل"). */
  filters: { label: string; value: string }[];
  columns: PrintColumn<T>[];
  rows: T[];
  /**
   * Prints the rows as titled tables instead of one table (e.g. a dashboard's sections), all with
   * `columns`; `rows` is then not printed and the header leaves out عدد السجلات.
   */
  groups?: { title: string; rows: T[] }[];
  /**
   * How `groups` print: "tables" (default: a titled table each) or "rows" (one table, each group opened by a
   * full-width header row, e.g. "اسم المشروع: … — عدد: 3"; the header then counts all the groups' rows).
   */
  groupStyle?: "tables" | "rows";
  /** Line(s) under the table, e.g. "إجمالي الكمية (حديد)" + "92.300" (several → one line each). */
  total?: { label: string; value: string } | { label: string; value: string }[];
  /** ISO time the data was exported. */
  printedAt: string;
};

type PrintViewProps<T extends { id: string }> = {
  job: PrintJob<T>;
  /** Called after the print dialog closes. */
  onDone: () => void;
};

/**
 * A print layout rendered in the app (works in the static export and in Tauri): title, active
 * filters, print date, a table and an optional total. It is hidden on screen; while mounted,
 * printing shows only this (A4 landscape, always light: `.print-view` in globals.css). Opens the
 * browser's print dialog (where the user can "Save as PDF") once mounted. Mount it with a `key`
 * per job so printing again remounts it.
 */
export default function PrintView<T extends { id: string }>({ job, onDone }: PrintViewProps<T>) {
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onDoneRef.current = onDone;
  });

  useEffect(() => {
    document.body.classList.add("printing");
    let finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      onDoneRef.current();
    };
    // Fallback if `afterprint` never fires: the first interaction after print() returned
    // (print() blocks until the dialog closes in Chromium/WebView2 and Firefox).
    const fallbackEvents = ["pointerdown", "keydown", "focus"] as const;
    window.addEventListener("afterprint", done);
    // After the print DOM is committed and painted.
    const frame = requestAnimationFrame(() => {
      window.print();
      if (!finished) for (const type of fallbackEvents) window.addEventListener(type, done, { once: true });
    });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("afterprint", done);
      for (const type of fallbackEvents) window.removeEventListener(type, done);
      document.body.classList.remove("printing");
    };
  }, []);

  const groupRows = job.groupStyle === "rows";

  return createPortal(
    <div className="print-view" dir="rtl" lang="ar">
      <h1>{job.title}</h1>
      <p className="print-meta">
        {job.filters.length > 0 ? job.filters.map((filter) => `${filter.label}: ${filter.value}`).join(" · ") : "الكل"}
        {" · "}
        تاريخ الطباعة: <span dir="ltr">{formatDateTime(job.printedAt)}</span>
        {(!job.groups || groupRows) && (
          <>
            {" · "}
            عدد السجلات:{" "}
            <span dir="ltr">
              {groupRows ? job.groups?.reduce((sum, group) => sum + group.rows.length, 0) : job.rows.length}
            </span>
          </>
        )}
      </p>

      {job.groups && groupRows ? (
        <PrintTable columns={job.columns} groups={job.groups} />
      ) : job.groups ? (
        job.groups.map((group) => (
          <section key={group.title}>
            <h2>{group.title}</h2>
            <PrintTable columns={job.columns} groups={[{ title: "", rows: group.rows }]} />
          </section>
        ))
      ) : (
        <PrintTable columns={job.columns} groups={[{ title: "", rows: job.rows }]} />
      )}

      {job.total &&
        (Array.isArray(job.total) ? job.total : [job.total]).map((total) => (
          <p key={total.label} className="print-total">
            {total.label}: <span dir="ltr">{total.value}</span>
          </p>
        ))}
    </div>,
    document.body
  );
}

/** One table; a group with a title starts with a full-width header row (untitled groups have none). */
function PrintTable<T extends { id: string }>({
  columns,
  groups,
}: {
  columns: PrintColumn<T>[];
  groups: { title: string; rows: T[] }[];
}) {
  return (
    <table>
      <thead>
        <tr>
          {columns.map((column) => (
            <th key={column.header}>{column.header}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {groups.map((group, index) => (
          <Fragment key={`${index}-${group.title}`}>
            {group.title && (
              <tr className="print-group">
                <th colSpan={columns.length}>{group.title}</th>
              </tr>
            )}
            {group.rows.map((row) => (
              <tr key={row.id}>
                {columns.map((column) => (
                  <td key={column.header} style={column.multiline ? { whiteSpace: "pre-line" } : undefined}>
                    {column.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </Fragment>
        ))}
      </tbody>
    </table>
  );
}

/** The print header's filters: `[label, value]` pairs, keeping only those with a value. */
export function activeFilters(entries: [label: string, value: string | undefined][]): PrintJob<never>["filters"] {
  return entries.flatMap(([label, value]) => (value ? [{ label, value }] : []));
}
