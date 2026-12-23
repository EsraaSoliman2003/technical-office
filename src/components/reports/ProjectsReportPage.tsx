"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { skipToken } from "@reduxjs/toolkit/query";
import { Banknote, CircleDollarSign, ClockAlert, FileSignature, FolderKanban, Gauge, Hammer, PiggyBank } from "lucide-react";
import { SummarySection } from "@/components/daily-summary/SummarySection";
import { AmountText, DateOnlyText, PercentText, QuantityText } from "@/components/list/cells";
import { DateFilter } from "@/components/list/DateFilter";
import { ListSuspense } from "@/components/list/ListPage";
import { OptionFilter } from "@/components/list/OptionFilter";
import { SelectFilter } from "@/components/list/SelectFilter";
import { useListState, type ListStateOptions } from "@/components/list/useListState";
import { useLabeledList, useOptionList, waitingForOptions } from "@/components/options/useOptionList";
import PrintView, { activeFilters, type PrintJob } from "@/components/print/PrintView";
import { Badge } from "@/components/ui";
import { formatAmount, formatDateOnly, percentOf } from "@/lib/numbers";
import { PROJECT_STATUS_BADGES, PROJECT_STATUS_LABELS, PROJECT_STATUSES } from "@/lib/projectStatus";
import { useCompanyOptionsQuery } from "@/rtk/endpoints/companyApi";
import { useProjectOptionsQuery } from "@/rtk/endpoints/projectApi";
import { useProjectReportQuery } from "@/rtk/endpoints/reportApi";
import type { ProjectReportItem, ProjectReportMaterial } from "@/types/report";
import { BarList, type BarRow } from "./BarList";
import { PercentBar, PercentNote } from "./Meter";
import { ReportDetails, ReportLayout, type AttentionItem } from "./ReportLayout";
import { clearReportFilters, isRangeInvalid, listHref } from "./reportState";
import { DEFAULT_SORT, printTable, ReportTable, sortRows, type ReportColumn, type ReportPrintRow } from "./ReportTable";
import { StatCard } from "./StatCard";

const VIEWS = [
  { value: "financial", label: "الموقف المالي" },
  { value: "schedule", label: "الموقف الزمني" },
  { value: "materials", label: "موقف الخامات" },
] as const;
type View = (typeof VIEWS)[number]["value"];
const VIEW_VALUES = VIEWS.map((view) => view.value);

/** متابعة: keep only the projects that need attention. */
const PROJECT_ATTENTION = {
  late: { label: "مشاريع متأخرة", matches: (row: ProjectReportItem) => row.isLate },
  overAllocated: { label: "تعاقدات تخطت المخصص", matches: (row: ProjectReportItem) => row.isOverAllocated },
  noContracts: { label: "بدون عقود", matches: (row: ProjectReportItem) => row.contractCount === 0 },
};
type ProjectAttention = keyof typeof PROJECT_ATTENTION;
/** The materials table's own one. */
const OVER_MATERIALS = "overMaterials";
const ATTENTION_LABELS: Record<string, string> = {
  ...Object.fromEntries(Object.entries(PROJECT_ATTENTION).map(([key, entry]) => [key, entry.label])),
  [OVER_MATERIALS]: "خامات تخطت التصديق",
};
const ATTENTION_VALUES = Object.keys(ATTENTION_LABELS);

const FILTER_KEYS = ["projectId", "companyId", "status", "completionDateFrom", "completionDateTo"] as const;

const SORT_COLUMNS = [
  "name", "company", "status", "allocated", "contractCount", "contracted", "contractedPercent", "remaining", "executed",
  "spent", "spentPercent", "start", "completion", "progress", "elapsed", "daysLeft", "material", "approved", "dispensed",
];
const TEXT_COLUMNS = ["name", "company", "status", "material", "start", "completion", "daysLeft"];
const STATUS_ITEMS = PROJECT_STATUSES.map((value) => ({ value, label: PROJECT_STATUS_LABELS[value] }));

const nowrap = "whitespace-nowrap text-foreground";
const sum = <T,>(rows: readonly T[], of: (row: T) => number | null) =>
  rows.reduce((total, row) => total + (of(row) ?? 0), 0);

function ProjectLink({ name }: { name: string }) {
  return (
    <Link
      href={listHref("/data/projects/", { name })}
      className="text-primary-text hover:underline"
      title="عرض المشروع في صفحة المشاريع"
    >
      {name}
    </Link>
  );
}

/** "متأخر 10 يوم" / "متبقي 25 يوم" / "ينتهي اليوم"; completed or without a date: "—". */
function daysText(row: ProjectReportItem) {
  if (row.daysLeft === null) return "—";
  if (row.daysLeft === 0) return "ينتهي اليوم";
  return row.daysLeft < 0 ? `متأخر ${-row.daysLeft} يوم` : `متبقي ${row.daysLeft} يوم`;
}

function projectColumns(view: "financial" | "schedule", rows: ProjectReportItem[]): ReportColumn<ProjectReportItem>[] {
  const identity: ReportColumn<ProjectReportItem>[] = [
    {
      key: "name",
      header: "اسم المشروع",
      value: (row) => row.name,
      className: "font-semibold",
      cell: (row) => <ProjectLink name={row.name} />,
      print: (row) => row.name,
      total: "الإجمالي",
    },
    {
      key: "company",
      header: "اسم الشركة",
      value: (row) => row.companyName,
      className: "text-foreground",
      cell: (row) => row.companyName ?? "—",
    },
    {
      key: "status",
      header: "موقف المشروع",
      value: (row) => PROJECT_STATUS_LABELS[row.status],
      className: "whitespace-nowrap",
      cell: (row) => <Badge variant={PROJECT_STATUS_BADGES[row.status]}>{PROJECT_STATUS_LABELS[row.status]}</Badge>,
      print: (row) => PROJECT_STATUS_LABELS[row.status],
    },
  ];
  const amount = (
    key: string,
    header: string,
    of: (row: ProjectReportItem) => number | null
  ): ReportColumn<ProjectReportItem> => ({
    key,
    header,
    value: of,
    className: nowrap,
    cell: (row) => <AmountText value={of(row)} />,
    total: <AmountText value={sum(rows, of)} />,
  });

  if (view === "schedule") {
    return [
      { ...identity[0], total: undefined }, // nothing to add up here
      ...identity.slice(1),
      {
        key: "start",
        header: "تاريخ البداية",
        value: (row) => row.startDate,
        className: "whitespace-nowrap text-muted-foreground",
        cell: (row) => <DateOnlyText value={row.startDate} />,
      },
      {
        key: "completion",
        header: "تاريخ النهو",
        value: (row) => row.completionDate,
        className: "whitespace-nowrap text-muted-foreground",
        cell: (row) => <DateOnlyText value={row.completionDate} />,
      },
      {
        key: "elapsed",
        header: "المدة المنقضية",
        value: (row) => row.elapsedPercent,
        cell: (row) => <PercentBar value={row.elapsedPercent} />,
        print: (row) => <PercentText value={row.elapsedPercent} />,
      },
      {
        key: "progress",
        header: "نسبة التنفيذ",
        value: (row) => row.progressPercent,
        cell: (row) => <PercentBar value={row.progressPercent} />,
        print: (row) => <PercentText value={row.progressPercent} />,
      },
      {
        key: "daysLeft",
        header: "المتبقي / التأخير",
        value: (row) => row.daysLeft,
        className: "whitespace-nowrap",
        cell: (row) =>
          row.daysLeft === null ? "—" : <Badge variant={row.isLate ? "danger" : "neutral"}>{daysText(row)}</Badge>,
        print: daysText,
      },
    ];
  }

  const allocated = rows.filter((row) => row.allocatedAmount > 0);
  return [
    ...identity,
    amount("allocated", "المخصص", (row) => row.allocatedAmount),
    {
      key: "contractCount",
      header: "عدد العقود",
      value: (row) => row.contractCount,
      className: "tabular-nums text-foreground",
      cell: (row) => row.contractCount,
      total: sum(rows, (row) => row.contractCount),
    },
    amount("contracted", "قيمة التعاقدات", (row) => row.contractValue),
    {
      key: "contractedPercent",
      header: "نسبة التعاقد من المخصص",
      value: (row) => row.contractedPercent,
      cell: (row) => <PercentBar value={row.contractedPercent} />,
      print: (row) => <PercentText value={row.contractedPercent} />,
      total: (
        <PercentText
          value={percentOf(sum(allocated, (row) => row.contractValue), sum(allocated, (row) => row.allocatedAmount))}
        />
      ),
    },
    {
      ...amount("remaining", "المتبقي من المخصص", (row) => row.remainingAllocated),
      cell: (row) => (
        <span className={row.isOverAllocated ? "font-semibold text-danger" : undefined}>
          <AmountText value={row.remainingAllocated} />
        </span>
      ),
      print: (row) => <AmountText value={row.remainingAllocated} />,
    },
    amount("executed", "المنفذ على الطبيعة", (row) => row.executedValue),
    amount("spent", "المنصرف", (row) => row.spentTotal),
    {
      key: "spentPercent",
      header: "نسبة المنصرف من التعاقدات",
      value: (row) => row.spentPercent,
      cell: (row) => <PercentBar value={row.spentPercent} />,
      print: (row) => <PercentText value={row.spentPercent} />,
    },
  ];
}

type MaterialRow = ProjectReportMaterial & { id: string };

/** Units differ per material, so there is no totals row. */
const MATERIAL_COLUMNS: ReportColumn<MaterialRow>[] = [
  {
    key: "name",
    header: "اسم المشروع",
    value: (row) => row.projectName,
    className: "font-semibold",
    cell: (row) => <ProjectLink name={row.projectName} />,
    print: (row) => row.projectName,
  },
  {
    key: "material",
    header: "الخامة",
    value: (row) => row.materialName,
    className: "text-foreground",
    cell: (row) => row.materialName,
  },
  {
    key: "approved",
    header: "إجمالي التصديق",
    value: (row) => row.approved,
    className: nowrap,
    cell: (row) => (row.approved === null ? "غير مدرجة بالمشروع" : <QuantityText value={row.approved} />),
  },
  {
    key: "dispensed",
    header: "إجمالي المنصرف",
    value: (row) => row.dispensed,
    className: nowrap,
    cell: (row) => <QuantityText value={row.dispensed} />,
  },
  {
    key: "remaining",
    header: "المتبقي",
    value: (row) => row.remaining,
    className: nowrap,
    cell: (row) =>
      row.remaining === null ? (
        "—"
      ) : (
        <span className={row.isOver ? "font-semibold text-danger" : undefined}>
          <QuantityText value={row.remaining} />
        </span>
      ),
  },
  {
    key: "spentPercent",
    header: "نسبة المنصرف",
    value: (row) => row.dispensedPercent,
    cell: (row) => <PercentBar value={row.dispensedPercent} />,
    print: (row) => <PercentText value={row.dispensedPercent} />,
  },
];

function ProjectsReportContent() {
  const projects = useOptionList(useProjectOptionsQuery());
  const companies = useOptionList(useCompanyOptionsQuery());
  const statuses = useLabeledList(STATUS_ITEMS, false, false);

  const listOptions = useMemo<ListStateOptions<string>>(
    () => ({
      pageSize: 25,
      sortColumns: SORT_COLUMNS,
      defaultSortBy: DEFAULT_SORT,
      defaultSortDir: "asc",
      ascendingFirst: TEXT_COLUMNS,
      filterValues: {
        projectId: projects.ids,
        companyId: companies.ids,
        status: PROJECT_STATUSES,
        completionDateFrom: undefined,
        completionDateTo: undefined,
        view: VIEW_VALUES,
        attention: ATTENTION_VALUES,
      },
    }),
    [projects.ids, companies.ids]
  );
  const list = useListState(listOptions);
  const { projectId, companyId, status, completionDateFrom, completionDateTo, attention } = list.filters;
  const view = (list.filters.view ?? "financial") as View;

  const dateRangeInvalid = isRangeInvalid(completionDateFrom, completionDateTo);
  const waiting = waitingForOptions([
    [projectId, projects],
    [companyId, companies],
  ]);
  const query = useProjectReportQuery(
    waiting || dateRangeInvalid
      ? skipToken
      : { search: list.params.search, projectId, companyId, status, completionDateFrom, completionDateTo },
    { refetchOnMountOrArgChange: true }
  );
  const report = query.data;
  const totals = report?.summary.totals;

  // ---- The chosen table (the materials one has its own متابعة) ----
  const setView = (next: string) =>
    list.setFilters({
      view: next === "financial" ? null : next,
      sortBy: null,
      sortDir: null,
      ...((next === "materials") !== (attention === OVER_MATERIALS) ? { attention: null } : {}),
    });
  const setAttention = (next: string | null) => {
    const materialsNext = next === OVER_MATERIALS;
    const changesTable = next !== null && materialsNext !== (view === "materials");
    list.setFilters({
      attention: next,
      ...(changesTable ? { view: materialsNext ? "materials" : null, sortBy: null, sortDir: null } : {}),
    });
  };

  const descending = list.sortDir === "desc";
  const rule = attention && attention in PROJECT_ATTENTION ? PROJECT_ATTENTION[attention as ProjectAttention] : undefined;
  const items = report?.items.filter((row) => !rule || rule.matches(row));
  const itemColumns = projectColumns(view === "schedule" ? "schedule" : "financial", items ?? []);
  const itemRows = items && sortRows(items, itemColumns, list.sortBy, descending);
  const materialRows =
    report &&
    sortRows<MaterialRow>(
      report.materials
        .filter((row) => attention !== OVER_MATERIALS || row.isOver)
        .map((row) => ({ ...row, id: `${row.projectId}:${row.materialId}` })),
      MATERIAL_COLUMNS,
      list.sortBy,
      descending
    );

  const attentionCounts: Record<string, number | undefined> = {
    late: report?.summary.lateCount,
    overAllocated: report?.summary.overAllocatedCount,
    noContracts: report?.summary.withoutContractsCount,
    [OVER_MATERIALS]: report?.summary.overDispensedMaterialCount,
  };
  const attentionItems: AttentionItem[] = ATTENTION_VALUES.map((value) => ({
    value,
    label: ATTENTION_LABELS[value],
    count: attentionCounts[value],
  }));

  // ---- Bars ----
  const statusBars: BarRow[] | undefined = report?.statuses
    .filter((entry) => !status || entry.status === status)
    .map((entry) => ({
      key: entry.status,
      label: PROJECT_STATUS_LABELS[entry.status],
      note: entry.totals.count > 0 ? `متوسط التنفيذ ${formatAmount(entry.totals.averageProgress ?? 0)}%` : undefined,
      value: entry.totals.count,
      text: String(entry.totals.count),
      onClick: () => list.setFilter("status", entry.status === status ? null : entry.status),
      active: entry.status === status,
    }));
  const moneyBar = (key: string, label: string, value: number): BarRow => ({ key, label, value, text: formatAmount(value) });
  const moneyBars: BarRow[] | undefined = totals && [
    moneyBar("allocated", "المخصص", totals.allocatedAmount),
    moneyBar("contracted", "قيمة التعاقدات", totals.contractValue),
    moneyBar("executed", "المنفذ على الطبيعة", totals.executedValue),
    moneyBar("spent", "المنصرف", totals.spentTotal),
  ];

  // ---- طباعة / PDF: the chosen table, all its rows ----
  const [printJob, setPrintJob] = useState<PrintJob<ReportPrintRow> | null>(null);
  const viewLabel = VIEWS.find((entry) => entry.value === view)?.label ?? "";
  const print = () => {
    if (!report || !items) return;
    const base = {
      title: `تقرير المشاريع — ${viewLabel}`,
      filters: activeFilters([
        ["المشروع", projects.nameOf(projectId)],
        ["الشركة", companies.nameOf(companyId)],
        ["موقف المشروع", statuses.nameOf(status)],
        ["تاريخ النهو من", completionDateFrom && formatDateOnly(completionDateFrom)],
        ["تاريخ النهو إلى", completionDateTo && formatDateOnly(completionDateTo)],
        ["متابعة", attention && ATTENTION_LABELS[attention]],
        ["البحث", list.search ? `"${list.search}"` : undefined],
      ]),
      printedAt: new Date().toISOString(),
    };
    const amountLine = (label: string, of: (row: ProjectReportItem) => number | null) => ({
      label,
      value: formatAmount(sum(items, of)),
    });
    setPrintJob({
      ...base,
      ...(view === "materials" ? printTable(MATERIAL_COLUMNS, materialRows) : printTable(itemColumns, itemRows)),
      total:
        view === "financial"
          ? [
              amountLine("إجمالي المخصص", (row) => row.allocatedAmount),
              amountLine("إجمالي قيمة التعاقدات", (row) => row.contractValue),
              amountLine("إجمالي المنصرف", (row) => row.spentTotal),
            ]
          : undefined,
    });
  };

  const hasFilters = Boolean(list.search || attention || FILTER_KEYS.some((key) => list.filters[key]));
  const money = (value: number | undefined) => (value === undefined ? undefined : formatAmount(value));

  return (
    <ReportLayout
      title="تقارير المشاريع"
      list={list}
      searchPlaceholder="اسم المشروع أو الشركة"
      filters={
        <>
          <OptionFilter
            label="اسم المشروع"
            allLabel="كل المشاريع"
            list={projects}
            value={projectId}
            onChange={(value) => list.setFilter("projectId", value)}
          />
          <OptionFilter
            label="اسم الشركة"
            allLabel="كل الشركات"
            list={companies}
            value={companyId}
            onChange={(value) => list.setFilter("companyId", value)}
          />
          <SelectFilter
            label="موقف المشروع"
            allLabel="كل المواقف"
            list={statuses}
            value={status}
            onChange={(value) => list.setFilter("status", value)}
          />
          <DateFilter
            label="تاريخ النهو من"
            value={completionDateFrom}
            onChange={(value) => list.setFilter("completionDateFrom", value)}
            invalid={dateRangeInvalid}
          />
          <DateFilter
            label="إلى"
            value={completionDateTo}
            onChange={(value) => list.setFilter("completionDateTo", value)}
            invalid={dateRangeInvalid}
          />
        </>
      }
      dateRangeInvalid={dateRangeInvalid}
      hasFilters={hasFilters}
      onClearFilters={() => clearReportFilters(list, [...FILTER_KEYS, "attention"])}
      onPrint={print}
      canPrint={Boolean((view === "materials" ? materialRows : itemRows)?.length) && !query.isFetching}
      query={query}
      hasData={report !== undefined}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="عدد المشاريع"
          icon={FolderKanban}
          value={totals && String(totals.count)}
          note={report && report.statuses.map((entry) => `${PROJECT_STATUS_LABELS[entry.status]}: ${entry.totals.count}`).join(" · ")}
        />
        <StatCard label="إجمالي المخصص" icon={PiggyBank} value={money(totals?.allocatedAmount)} />
        <StatCard
          label="قيمة التعاقدات"
          icon={Banknote}
          value={money(totals?.contractValue)}
          percent={totals?.contractedPercent}
          note={<PercentNote value={totals?.contractedPercent} of="من المخصص" />}
        />
        <StatCard
          label="إجمالي المنصرف"
          icon={CircleDollarSign}
          value={money(totals?.spentTotal)}
          percent={totals?.spentPercent}
          note={<PercentNote value={totals?.spentPercent} of="من قيمة التعاقدات" />}
        />
        <StatCard
          label="متوسط نسبة التنفيذ"
          icon={Gauge}
          value={totals && (totals.averageProgress === null ? "—" : `${formatAmount(totals.averageProgress)}%`)}
          percent={totals?.averageProgress}
        />
        <StatCard label="المنفذ على الطبيعة" icon={Hammer} value={money(totals?.executedValue)} note="من العقود" />
        <StatCard
          label="عدد العقود"
          icon={FileSignature}
          value={report && String(report.summary.contractCount)}
          note={report && `مشاريع بدون عقود: ${report.summary.withoutContractsCount}`}
        />
        <StatCard
          label="مشاريع متأخرة"
          icon={ClockAlert}
          value={report && String(report.summary.lateCount)}
          note={
            report && (
              <>
                تخطت تاريخ النهو ولم تنتهِ حتى <span dir="ltr">{formatDateOnly(report.today)}</span>
              </>
            )
          }
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <SummarySection title="المشاريع حسب الموقف">
          <BarList rows={statusBars} />
        </SummarySection>
        <SummarySection title="المخصص مقابل التعاقد والصرف">
          <BarList rows={moneyBars} />
        </SummarySection>
      </div>

      <ReportDetails
        views={[...VIEWS]}
        view={view}
        onViewChange={setView}
        attention={attentionItems}
        activeAttention={attention}
        onAttentionChange={setAttention}
      >
        {view === "materials" ? (
          <ReportTable
            rows={materialRows}
            columns={MATERIAL_COLUMNS}
            list={list}
            itemLabel={(row) => `${row.materialName} - ${row.projectName}`}
            refreshing={query.isFetching}
            minWidthClassName="min-w-[950px]"
          />
        ) : (
          <ReportTable
            rows={itemRows}
            columns={itemColumns}
            list={list}
            itemLabel={(row) => row.name}
            refreshing={query.isFetching}
            minWidthClassName={view === "schedule" ? "min-w-[1100px]" : "min-w-[1700px]"}
          />
        )}
      </ReportDetails>
      {printJob && <PrintView key={printJob.printedAt} job={printJob} onDone={() => setPrintJob(null)} />}
    </ReportLayout>
  );
}

/** تقارير المشاريع (/data/projects-reports/): totals, by status, and the financial, schedule and materials tables. */
export default function ProjectsReportPage() {
  return (
    <ListSuspense>
      <ProjectsReportContent />
    </ListSuspense>
  );
}
