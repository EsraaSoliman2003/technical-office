"use client";

import type { ReactNode } from "react";
import { AlertTriangle, FilterX, Printer, RefreshCw, Search, X } from "lucide-react";
import PageContainer from "@/components/PageContainer";
import { SegmentedFilter } from "@/components/list/SegmentedFilter";
import type { ListState } from "@/components/list/useListState";
import { Button, EmptyState, Input } from "@/components/ui";
import { cn } from "@/lib/cn";
import { getFailureMessage, isApiFailure } from "@/utils/apiFailure";

export const DATE_RANGE_ERROR = "تاريخ البداية يجب ألا يكون بعد تاريخ النهاية";

type ReportLayoutProps = {
  title: string;
  list: ListState<string>;
  searchPlaceholder: string;
  /** The filter controls after the search box. */
  filters: ReactNode;
  /** The من / إلى dates are the wrong way round: nothing is requested until fixed. */
  dateRangeInvalid: boolean;
  hasFilters: boolean;
  onClearFilters: () => void;
  onPrint: () => void;
  canPrint: boolean;
  query: { isFetching: boolean; isError: boolean; error?: unknown; refetch: () => unknown };
  hasData: boolean;
  children: ReactNode;
};

/** A report page: title and print, one row of filters for everything below, then the report (or the load error). */
export function ReportLayout({
  title,
  list,
  searchPlaceholder,
  filters,
  dateRangeInvalid,
  hasFilters,
  onClearFilters,
  onPrint,
  canPrint,
  query,
  hasData,
  children,
}: ReportLayoutProps) {
  return (
    <PageContainer>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-3 text-2xl font-bold text-foreground">
          <span className="h-7 w-1.5 rounded-full bg-primary" aria-hidden="true" />
          {title}
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="ghost"
            onClick={() => query.refetch()}
            disabled={!hasData || query.isFetching}
            loading={hasData && query.isFetching}
            aria-label="تحديث الأرقام"
            title="تحديث"
          >
            {!(hasData && query.isFetching) && <RefreshCw size={18} aria-hidden="true" />}
          </Button>
          <Button variant="secondary" onClick={onPrint} disabled={!canPrint}>
            <Printer size={18} aria-hidden="true" />
            طباعة / PDF
          </Button>
        </div>
      </div>

      <section
        aria-label="فلاتر التقرير"
        className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-surface p-4 shadow-sm"
      >
        <div className="relative w-full sm:w-64">
          <Search
            size={18}
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            aria-label={`بحث في ${title}`}
            placeholder={searchPlaceholder}
            value={list.searchText}
            onChange={(event) => list.setSearchText(event.target.value)}
            className="ps-10 pe-10 [&::-webkit-search-cancel-button]:hidden"
          />
          {list.searchText && (
            <button
              type="button"
              onClick={list.clearSearch}
              aria-label="مسح البحث"
              title="مسح البحث"
              className="absolute top-1/2 left-2 -translate-y-1/2 rounded-md p-1.5 text-muted-foreground hover:bg-surface-muted hover:text-foreground"
            >
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </div>
        {filters}
        {hasFilters && (
          <Button variant="ghost" onClick={onClearFilters} className="text-primary-text">
            <FilterX size={18} aria-hidden="true" />
            مسح كل التصفيات
          </Button>
        )}
        {dateRangeInvalid && (
          <p role="alert" className="w-full text-sm text-danger">
            {DATE_RANGE_ERROR}
          </p>
        )}
      </section>

      {!hasData && query.isError && !query.isFetching ? (
        <EmptyState
          icon={AlertTriangle}
          title="تعذر تحميل التقرير"
          description={getFailureMessage(isApiFailure(query.error) ? query.error : undefined)}
          action={
            <Button variant="secondary" onClick={() => query.refetch()}>
              إعادة المحاولة
            </Button>
          }
        />
      ) : (
        <div className={cn("space-y-5 transition-opacity", hasData && query.isFetching && "opacity-60")} aria-busy={query.isFetching}>
          {children}
        </div>
      )}
    </PageContainer>
  );
}

export type AttentionItem = { value: string; label: string; count: number | undefined };

/** The report's detail card: which table (views), and the متابعة toggles that keep only the rows needing attention. */
export function ReportDetails({
  views,
  view,
  onViewChange,
  attention,
  activeAttention,
  onAttentionChange,
  children,
}: {
  views: { value: string; label: string }[];
  view: string;
  onViewChange: (value: string) => void;
  attention: AttentionItem[];
  activeAttention: string | undefined;
  onAttentionChange: (value: string | null) => void;
  children: ReactNode;
}) {
  return (
    <section aria-label="تفاصيل التقرير" className="overflow-hidden rounded-2xl border border-border bg-surface shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4">
        <SegmentedFilter
          label="نوع التقرير"
          items={views}
          value={view}
          onChange={(value) => value && onViewChange(value)}
        />
        <div role="group" aria-label="متابعة" className="flex flex-wrap items-center gap-2">
          {attention.map((item) => {
            const active = item.value === activeAttention;
            const waiting = (item.count ?? 0) > 0;
            return (
              <button
                key={item.value}
                type="button"
                aria-pressed={active}
                onClick={() => onAttentionChange(active ? null : item.value)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold",
                  waiting
                    ? "border-accent/40 bg-accent-soft text-accent-text hover:border-accent/70"
                    : "border-border bg-surface text-muted-foreground hover:bg-surface-muted",
                  active && "ring-2 ring-primary/40"
                )}
              >
                {item.label}
                <span className="tabular-nums">({item.count ?? "…"})</span>
                {active && <X size={13} aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </div>
      {children}
    </section>
  );
}
