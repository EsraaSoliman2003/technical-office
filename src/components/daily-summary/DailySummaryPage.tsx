"use client";

import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { skipToken } from "@reduxjs/toolkit/query";
import { AlertTriangle, Printer, RefreshCw } from "lucide-react";
import { ADVANCE_COUNTER_STATUSES } from "@/components/contracts/labels";
import { ListSuspense } from "@/components/list/ListPage";
import { OptionFilter } from "@/components/list/OptionFilter";
import { useListState, type ListStateOptions } from "@/components/list/useListState";
import { useLabeledList, useOptionList, waitingForOptions } from "@/components/options/useOptionList";
import PrintView, { activeFilters, type PrintColumn, type PrintJob } from "@/components/print/PrintView";
import { isStatementCounterStatus } from "@/components/statements/labels";
import { Button, EmptyState } from "@/components/ui";
import { formatAmount } from "@/lib/numbers";
import { useContractMetaQuery, useListContractsQuery } from "@/rtk/endpoints/contractApi";
import { useListLettersQuery } from "@/rtk/endpoints/letterApi";
import { useProjectOptionsQuery } from "@/rtk/endpoints/projectApi";
import { useStatementMetaQuery } from "@/rtk/endpoints/statementApi";
import type { CounterEntry } from "@/types/contract";
import { getFailureMessage, isApiFailure } from "@/utils/apiFailure";
import { SkeletonTiles, SummaryTile, type SummaryTileData } from "./SummaryTile";

/** Only `?projectId=` is used; the list options are what `useListState` needs for it. */
const LIST_BASE: Omit<ListStateOptions<"createdAt">, "filterValues"> = {
  pageSize: 1,
  sortColumns: ["createdAt"],
  defaultSortBy: "createdAt",
  defaultSortDir: "desc",
};

/** `withValue`: the contract sections, whose tiles also show the money value and whose header shows the totals. */
type Section = { title: string; tiles: SummaryTileData[] | undefined; skeletons: number; withValue?: boolean };
type SectionTotal = { count: number; value: number };
type PrintRow = { id: string; label: string; count: string; value: string };

const PRINT_COLUMNS: PrintColumn<PrintRow>[] = [
  { header: "البند", cell: (row) => row.label },
  { header: "العدد", cell: (row) => <span dir="ltr">{row.count}</span> },
  { header: "القيمة", cell: (row) => <span dir="ltr">{row.value}</span> },
];

/**
 * التجميعة المالية of a section: its الكل tile when it has one (موقف العقد, موقف المستخلص), else the sum of its tiles
 * (موقف السلفة). undefined while any tile is loading.
 */
function totalOf(section: Section): SectionTotal | undefined {
  const tiles = section.tiles;
  if (!tiles || tiles.some((tile) => tile.count === undefined || tile.value === undefined)) return undefined;
  const all = tiles.find((tile) => tile.key === "all");
  if (all) return { count: all.count ?? 0, value: all.value ?? 0 };
  return tiles.reduce(
    (sum, tile) => ({ count: sum.count + (tile.count ?? 0), value: sum.value + (tile.value ?? 0) }),
    { count: 0, value: 0 }
  );
}

/** `/contracts/?…` keeping the project (and `/statements/` for all statements). */
function href(path: string, params: Record<string, string | undefined>) {
  const query = new URLSearchParams(
    Object.entries(params).flatMap(([key, value]) => (value ? [[key, value] as [string, string]] : []))
  ).toString();
  return query ? `${path}?${query}` : path;
}

/** Count and value per status (missing → 0). */
function countersOf(entries: CounterEntry[] | undefined) {
  if (!entries) return undefined;
  const byStatus = new Map(entries.map((entry) => [entry.status, entry]));
  return (status: string) => byStatus.get(status) ?? { status, count: 0, value: 0 };
}

const pad = (value: number) => String(value).padStart(2, "0");
const timeOf = (timestamp: number) => {
  const date = new Date(timestamp);
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

function SummarySection({
  title,
  withValue,
  total,
  children,
}: {
  title: string;
  withValue?: boolean;
  total: SectionTotal | undefined;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="rounded-2xl border border-border bg-surface p-4 shadow-sm md:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id={id} className="flex items-center gap-2 text-base font-bold text-foreground">
          <span className="h-2 w-2 rotate-45 bg-accent" aria-hidden="true" />
          {title}
        </h2>
        {withValue && (
          <div className="flex flex-wrap items-center gap-2 text-sm" aria-live="polite">
            <span className="rounded-lg bg-surface-muted px-3 py-1 text-muted-foreground">
              إجمالي العدد:{" "}
              <span dir="ltr" className="font-bold text-foreground tabular-nums">
                {total ? total.count : "…"}
              </span>
            </span>
            <span className="rounded-lg bg-surface-muted px-3 py-1 text-muted-foreground">
              إجمالي القيمة:{" "}
              <span dir="ltr" className="font-bold text-foreground tabular-nums">
                {total ? formatAmount(total.value) : "…"}
              </span>
            </span>
          </div>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-8">{children}</div>
    </section>
  );
}

function DailySummaryContent() {
  const projects = useOptionList(useProjectOptionsQuery());
  const contractMeta = useContractMetaQuery();
  const statementMeta = useStatementMetaQuery();
  const statuses = useLabeledList(contractMeta.currentData?.statuses, contractMeta.isLoading, contractMeta.isError);
  const advanceStatuses = useLabeledList(
    contractMeta.currentData?.advanceStatuses,
    contractMeta.isLoading,
    contractMeta.isError
  );
  const statementStatuses = useLabeledList(
    statementMeta.currentData?.statuses,
    statementMeta.isLoading,
    statementMeta.isError
  );

  // ?projectId= synced like the other pages (an unknown id is dropped once the options load).
  const listOptions = useMemo<ListStateOptions<"createdAt">>(
    () => ({ ...LIST_BASE, filterValues: { projectId: projects.ids } }),
    [projects.ids]
  );
  const list = useListState(listOptions);
  const projectId = list.filters.projectId;
  const waiting = waitingForOptions([[projectId, projects]]);

  // One request feeds the contract sections: the contracts list's counters for the project (one row only).
  const query = useListContractsQuery(
    waiting ? skipToken : { page: 1, pageSize: 1, sortBy: "createdAt", sortDir: "desc", projectId }
  );
  const { refetch } = query;
  const page = query.currentData;
  // موقف الجوابات: the letters list's counters for the same project (one row only).
  const lettersQuery = useListLettersQuery(
    waiting ? skipToken : { page: 1, pageSize: 1, sortBy: "date", sortDir: "desc", projectId }
  );
  const { refetch: refetchLetters } = lettersQuery;
  const letterCounts = lettersQuery.currentData?.counts;
  const fetching = query.isFetching || lettersQuery.isFetching;
  const refreshAll = () => {
    void refetch();
    void refetchLetters();
  };

  // Refetch when coming back to the window (the counters change during the day).
  useEffect(() => {
    if (waiting) return;
    const onFocus = () => {
      void refetch();
      void refetchLetters();
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [waiting, refetch, refetchLetters]);

  // ---- Sections ----
  const statusCount = countersOf(page?.statusCounts.statuses);
  const advanceCount = countersOf(page?.advanceCounts.statuses);
  const statementCount = countersOf(page?.statementCounts.statuses);
  const statementEntries = page?.statementCounts.statuses;
  const keep = { projectId };

  const sections: Section[] = [
    {
      title: "موقف العقد",
      skeletons: 8,
      withValue: true,
      tiles: statuses.ids && [
        {
          key: "all",
          label: "الكل",
          count: page?.statusCounts.all,
          value: page?.statusCounts.allValue,
          withValue: true,
          href: href("/contracts/", keep),
          neutral: true,
        },
        // Every status from meta, in its order (new ones appear automatically).
        ...statuses.options.map((option) => ({
          key: option.value,
          label: option.label,
          count: statusCount?.(option.value).count,
          value: statusCount?.(option.value).value,
          withValue: true,
          href: href("/contracts/", { status: option.value, ...keep }),
        })),
      ],
    },
    {
      title: "موقف السلفة",
      skeletons: 5,
      withValue: true,
      tiles: advanceStatuses.ids && [
        ...advanceStatuses.options
          .filter((option) => ADVANCE_COUNTER_STATUSES.includes(option.value))
          .map((option) => ({
            key: option.value,
            label: option.label,
            count: advanceCount?.(option.value).count,
            value: advanceCount?.(option.value).value,
            withValue: true,
            href: href("/contracts/", { advanceStatus: option.value, ...keep }),
          })),
      ],
    },
    {
      title: "موقف المستخلص",
      skeletons: 7,
      withValue: true,
      tiles: statementStatuses.ids && [
        {
          key: "all",
          label: "الكل",
          // Every statement (incl. معلق and تم الصرف).
          count: statementEntries?.reduce((sum, entry) => sum + entry.count, 0),
          value: statementEntries?.reduce((sum, entry) => sum + entry.value, 0),
          withValue: true,
          href: "/statements/",
          neutral: true,
        },
        ...statementStatuses.options
          .filter(isStatementCounterStatus)
          .map((option) => ({
            key: option.value,
            label: option.label,
            count: statementCount?.(option.value).count,
            value: statementCount?.(option.value).value,
            withValue: true,
            href: href("/contracts/", { statementStatus: option.value, ...keep }),
          })),
      ],
    },
    {
      title: "موقف الجوابات",
      skeletons: 3,
      tiles: [
        { key: "all", label: "الكل", count: letterCounts?.all, href: href("/letters/", keep), neutral: true },
        {
          key: "followUp",
          label: "متابعة",
          count: letterCounts?.followUp,
          href: href("/letters/", { ...keep, followUp: "true" }),
        },
        {
          key: "noFollowUp",
          label: "بدون متابعة",
          count: letterCounts?.noFollowUp,
          href: href("/letters/", { ...keep, followUp: "false" }),
        },
      ],
    },
  ];

  // ---- طباعة / PDF: the four sections as tables ----
  const [printJob, setPrintJob] = useState<PrintJob<PrintRow> | null>(null);
  const printable = Boolean(page) && Boolean(letterCounts) && sections.every((section) => section.tiles);
  const print = () => {
    const groups = sections.map((section) => {
      const total = section.withValue ? totalOf(section) : undefined;
      return {
        title: total
          ? `${section.title} — إجمالي العدد: ${total.count} · إجمالي القيمة: ${formatAmount(total.value)}`
          : section.title,
        rows: (section.tiles ?? []).map((tile) => ({
          id: `${section.title}-${tile.key}`,
          label: tile.label,
          count: String(tile.count ?? "—"),
          value: tile.withValue && tile.value !== undefined ? formatAmount(tile.value) : "—",
        })),
      };
    });
    setPrintJob({
      title: "التمام اليومي",
      filters: activeFilters([["المشروع", projectId ? (projects.nameOf(projectId) ?? projectId) : undefined]]),
      columns: PRINT_COLUMNS,
      rows: [],
      groups,
      printedAt: new Date().toISOString(),
    });
  };

  const metaFailed = contractMeta.isError || statementMeta.isError;
  const lettersFailed = lettersQuery.isError && !letterCounts;
  const failed = (query.isError && !page) || lettersFailed || metaFailed;
  const failedError = query.isError && !page ? query.error : lettersQuery.error;
  const failure = isApiFailure(failedError) ? failedError : undefined;
  const retry = () => {
    if (!waiting) refreshAll();
    if (contractMeta.isError) void contractMeta.refetch();
    if (statementMeta.isError) void statementMeta.refetch();
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 md:px-6 md:py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="flex items-center gap-3 text-2xl font-bold text-foreground">
          <span className="h-7 w-1.5 rounded-full bg-primary" aria-hidden="true" />
          التمام اليومي
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <OptionFilter
            label="اسم المشروع"
            allLabel="كل المشاريع"
            list={projects}
            value={projectId}
            onChange={(value) => list.setFilter("projectId", value)}
          />
          <Button variant="secondary" onClick={print} disabled={!printable}>
            <Printer size={18} aria-hidden="true" />
            طباعة / PDF
          </Button>
        </div>
      </div>

      <div className="mb-4 flex items-center gap-2 text-sm text-muted-foreground" aria-live="polite">
        {query.fulfilledTimeStamp && (
          <span>
            آخر تحديث: <span dir="ltr">{timeOf(query.fulfilledTimeStamp)}</span>
          </span>
        )}
        <Button
          variant="ghost"
          size="sm"
          onClick={refreshAll}
          disabled={waiting}
          loading={fetching}
          aria-label="تحديث الأرقام"
          title="تحديث"
        >
          {!fetching && <RefreshCw size={16} aria-hidden="true" />}
        </Button>
      </div>

      {failed ? (
        <EmptyState
          icon={AlertTriangle}
          title="تعذر تحميل التمام اليومي"
          description={metaFailed ? "تعذر تحميل الحالات" : getFailureMessage(failure)}
          action={
            <Button variant="secondary" onClick={retry}>
              إعادة المحاولة
            </Button>
          }
        />
      ) : (
        <div className="space-y-5" aria-busy={fetching}>
          {sections.map((section) => (
            <SummarySection
              key={section.title}
              title={section.title}
              withValue={section.withValue}
              total={section.withValue ? totalOf(section) : undefined}
            >
              {section.tiles ? (
                section.tiles.map((tile) => <SummaryTile key={tile.key} tile={tile} />)
              ) : (
                <SkeletonTiles count={section.skeletons} withValue={section.withValue} />
              )}
            </SummarySection>
          ))}
        </div>
      )}

      {printJob && <PrintView key={printJob.printedAt} job={printJob} onDone={() => setPrintJob(null)} />}
    </div>
  );
}

/** التمام اليومي (the home page, /): the contracts' and letters' counters per section, for all projects or one. */
export default function DailySummaryPage() {
  return (
    <ListSuspense>
      <DailySummaryContent />
    </ListSuspense>
  );
}
