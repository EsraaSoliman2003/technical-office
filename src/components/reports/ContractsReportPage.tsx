"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { skipToken } from "@reduxjs/toolkit/query";
import { Banknote, CircleDollarSign, FileSignature, HandCoins, Hammer, Hourglass, ReceiptText, Wallet } from "lucide-react";
import { useContractLists } from "@/components/contracts/useContractLists";
import { contractLabel, LAST_STAGE_VALUE_LABEL } from "@/components/contracts/labels";
import { SummarySection } from "@/components/daily-summary/SummarySection";
import { AmountText, LtrText, NotesCell, PercentText } from "@/components/list/cells";
import { DateFilter } from "@/components/list/DateFilter";
import { ListSuspense } from "@/components/list/ListPage";
import { OptionFilter } from "@/components/list/OptionFilter";
import { SelectFilter } from "@/components/list/SelectFilter";
import { useListState, type ListStateOptions } from "@/components/list/useListState";
import { waitingForOptions, type OptionList } from "@/components/options/useOptionList";
import PrintView, { activeFilters, type PrintJob } from "@/components/print/PrintView";
import { Badge } from "@/components/ui";
import { formatAmount, formatDateOnly, percentOf } from "@/lib/numbers";
import { useContractReportQuery } from "@/rtk/endpoints/reportApi";
import type { ContractReportGroup, ContractReportItem } from "@/types/report";
import { BarList, type BarRow } from "./BarList";
import { PercentBar, PercentNote } from "./Meter";
import { ReportDetails, ReportLayout, type AttentionItem } from "./ReportLayout";
import { clearReportFilters, isRangeInvalid, listHref } from "./reportState";
import { DEFAULT_SORT, printTable, ReportTable, sortRows, type ReportColumn, type ReportPrintRow } from "./ReportTable";
import { StatCard } from "./StatCard";

const VIEWS = [
  { value: "financial", label: "الموقف المالي" },
  { value: "statements", label: "المستخلصات والسلف" },
  { value: "projects", label: "حسب المشروع" },
  { value: "companies", label: "حسب الشركة" },
] as const;
type View = (typeof VIEWS)[number]["value"];
const VIEW_VALUES = VIEWS.map((view) => view.value);

/** متابعة: keep only the contracts that need attention (a filter of the two contract tables). */
const ATTENTION = {
  overValue: { label: "تخطت قيمة العقد", matches: (row: ContractReportItem) => row.isOverValue },
  unpaid: { label: "مستخلصات لم تُصرف", matches: (row: ContractReportItem) => row.unpaidStatementCount > 0 },
  noValue: { label: "بدون قيمة", matches: (row: ContractReportItem) => row.contractValue === null },
};
type Attention = keyof typeof ATTENTION;
const ATTENTION_VALUES = Object.keys(ATTENTION) as Attention[];

/** Sent to the server (everything on the page follows them). */
const FILTER_KEYS = [
  "projectId",
  "companyId",
  "documentType",
  "stage",
  "status",
  "boqSubmissionDateFrom",
  "boqSubmissionDateTo",
] as const;

const SORT_COLUMNS = [
  "number", "name", "project", "company", "stage", "status", "value", "executed", "executedPercent", "spent",
  "spentPercent", "unpaid", "remaining", "statementCount", "statementsTotal", "unpaidCount", "advance", "advanceStatus",
  "count",
];
const TEXT_COLUMNS = ["number", "name", "project", "company", "stage", "status", "advanceStatus"];

const TOP_COMPANIES = 6;
const nowrap = "whitespace-nowrap text-foreground";
const sum = <T,>(rows: readonly T[], of: (row: T) => number | null) =>
  rows.reduce((total, row) => total + (of(row) ?? 0), 0);

/** The two tables of contracts: one row per contract, totals of `rows`. */
function contractColumns(
  view: "financial" | "statements",
  rows: ContractReportItem[],
  stages: OptionList,
  statuses: OptionList,
  advanceStatuses: OptionList
): ReportColumn<ContractReportItem>[] {
  const stageOf = (row: ContractReportItem) => (row.stage ? (stages.nameOf(row.stage) ?? row.stage) : "—");
  const statusOf = (row: ContractReportItem) => statuses.nameOf(row.status) ?? row.status;
  const advanceOf = (row: ContractReportItem) => advanceStatuses.nameOf(row.advanceStatus) ?? row.advanceStatus;
  const valued = rows.filter((row) => row.contractValue !== null);
  const value = sum(valued, (row) => row.contractValue);

  const identity: ReportColumn<ContractReportItem>[] = [
    {
      key: "number",
      header: "رقم العقد",
      value: (row) => row.contractNumber,
      className: "whitespace-nowrap font-semibold",
      cell: (row) => (
        <Link
          href={listHref("/contracts/", { contractNumber: row.contractNumber })}
          className="text-primary-text hover:underline"
          title="عرض العقد في صفحة العقود"
        >
          <LtrText value={row.contractNumber} />
        </Link>
      ),
      print: (row) => <LtrText value={row.contractNumber} />,
      total: "الإجمالي",
    },
    {
      key: "name",
      header: "اسم العقد",
      value: (row) => row.name,
      className: "text-foreground",
      cell: (row) => <NotesCell value={row.name} />,
      print: (row) => row.name,
    },
    {
      key: "project",
      header: "اسم المشروع",
      value: (row) => row.projectName,
      className: "text-foreground",
      cell: (row) => row.projectName,
    },
    {
      key: "company",
      header: "اسم الشركة",
      value: (row) => row.companyName,
      className: "text-foreground",
      cell: (row) => row.companyName,
    },
  ];
  const amount = (
    key: string,
    header: string,
    of: (row: ContractReportItem) => number | null,
    total = sum(rows, of)
  ): ReportColumn<ContractReportItem> => ({
    key,
    header,
    value: of,
    className: nowrap,
    cell: (row) => <AmountText value={of(row)} />,
    total: <AmountText value={total} />,
  });

  if (view === "statements") {
    return [
      ...identity,
      amount("value", LAST_STAGE_VALUE_LABEL, (row) => row.contractValue),
      {
        key: "statementCount",
        header: "عدد المستخلصات",
        value: (row) => row.statementCount,
        className: "tabular-nums text-foreground",
        cell: (row) => row.statementCount,
        total: sum(rows, (row) => row.statementCount),
      },
      amount("statementsTotal", "إجمالي المستخلصات", (row) => row.statementsTotal),
      amount("spent", "تم صرفه", (row) => row.spentTotal),
      {
        key: "unpaidCount",
        header: "عدد ما لم يُصرف",
        value: (row) => row.unpaidStatementCount,
        className: "tabular-nums text-foreground",
        cell: (row) => row.unpaidStatementCount,
        total: sum(rows, (row) => row.unpaidStatementCount),
      },
      amount("unpaid", "قيمة ما لم يُصرف", (row) => row.unpaidTotal),
      amount("advance", "قيمة السلفة", (row) => row.advanceValue),
      {
        key: "advanceStatus",
        header: "موقف السلفة",
        value: advanceOf,
        className: "whitespace-nowrap",
        cell: (row) => <Badge variant={row.advanceStatus === "Paid" ? "success" : "neutral"}>{advanceOf(row)}</Badge>,
        print: advanceOf,
      },
    ];
  }

  return [
    ...identity,
    {
      key: "stage",
      header: "مرحلة العقد",
      value: stageOf,
      className: "whitespace-nowrap text-muted-foreground",
      cell: stageOf,
    },
    {
      key: "status",
      header: "موقف العقد",
      value: statusOf,
      className: "whitespace-nowrap",
      cell: (row) => <Badge variant="primary">{statusOf(row)}</Badge>,
      print: statusOf,
    },
    amount("value", LAST_STAGE_VALUE_LABEL, (row) => row.contractValue),
    amount("executed", "المنفذ على الطبيعة", (row) => row.executedValue),
    {
      key: "executedPercent",
      header: "نسبة المنفذ",
      value: (row) => row.executedPercent,
      cell: (row) => <PercentBar value={row.executedPercent} />,
      print: (row) => <PercentText value={row.executedPercent} />,
      total: <PercentText value={percentOf(sum(valued, (row) => row.executedValue), value)} />,
    },
    amount("spent", "المنصرف", (row) => row.spentTotal),
    {
      key: "spentPercent",
      header: "نسبة المنصرف",
      value: (row) => row.spentPercent,
      cell: (row) => <PercentBar value={row.spentPercent} />,
      print: (row) => <PercentText value={row.spentPercent} />,
      total: <PercentText value={percentOf(sum(valued, (row) => row.spentTotal), value)} />,
    },
    {
      ...amount("remaining", "المتبقي للصرف", (row) => row.remainingValue),
      cell: (row) => (
        <span className={row.remainingValue !== null && row.remainingValue < 0 ? "font-semibold text-danger" : undefined}>
          <AmountText value={row.remainingValue} />
        </span>
      ),
      print: (row) => <AmountText value={row.remainingValue} />,
    },
  ];
}

/** حسب المشروع / حسب الشركة: one row per group (a click filters the report by it). */
function groupColumns(
  header: string,
  totals: ContractReportGroup["totals"] | undefined,
  onChoose: (group: ContractReportGroup) => void
): ReportColumn<ContractReportGroup>[] {
  const amount = (
    key: string,
    label: string,
    of: (group: ContractReportGroup["totals"]) => number
  ): ReportColumn<ContractReportGroup> => ({
    key,
    header: label,
    value: (row) => of(row.totals),
    className: nowrap,
    cell: (row) => <AmountText value={of(row.totals)} />,
    total: totals && <AmountText value={of(totals)} />,
  });
  const percent = (
    key: string,
    label: string,
    of: (group: ContractReportGroup["totals"]) => number | null
  ): ReportColumn<ContractReportGroup> => ({
    key,
    header: label,
    value: (row) => of(row.totals),
    cell: (row) => <PercentBar value={of(row.totals)} />,
    print: (row) => <PercentText value={of(row.totals)} />,
    total: totals && <PercentText value={of(totals)} />,
  });
  return [
    {
      key: "name",
      header,
      value: (row) => row.name,
      className: "font-semibold",
      cell: (row) => (
        <button
          type="button"
          onClick={() => onChoose(row)}
          title="عرض عقودها"
          className="text-start text-primary-text hover:underline"
        >
          {row.name}
        </button>
      ),
      print: (row) => row.name,
      total: "الإجمالي",
    },
    {
      key: "count",
      header: "عدد العقود",
      value: (row) => row.totals.count,
      className: "tabular-nums text-foreground",
      cell: (row) => row.totals.count,
      total: totals?.count,
    },
    amount("value", "قيمة العقود", (group) => group.contractValue),
    amount("executed", "المنفذ على الطبيعة", (group) => group.executedValue),
    percent("executedPercent", "نسبة المنفذ", (group) => group.executedPercent),
    amount("spent", "المنصرف", (group) => group.spentTotal),
    percent("spentPercent", "نسبة المنصرف", (group) => group.spentPercent),
    amount("unpaid", "مستخلصات لم تُصرف", (group) => group.unpaidTotal),
    amount("remaining", "المتبقي للصرف", (group) => group.remainingValue),
  ];
}

const countOf = (count: number) => `عدد العقود: ${count}`;

function ContractsReportContent() {
  const { projects, companies, documentTypes, stages, statuses, stageStatuses, advanceStatuses } = useContractLists();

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
        documentType: documentTypes.ids,
        stage: stages.ids,
        status: statuses.ids,
        boqSubmissionDateFrom: undefined,
        boqSubmissionDateTo: undefined,
        view: VIEW_VALUES,
        attention: ATTENTION_VALUES,
      },
    }),
    [projects.ids, companies.ids, documentTypes.ids, stages.ids, statuses.ids]
  );
  const list = useListState(listOptions);
  const { projectId, companyId, documentType, stage, status, boqSubmissionDateFrom, boqSubmissionDateTo } = list.filters;
  const view = (list.filters.view ?? "financial") as View;
  const attention = list.filters.attention as Attention | undefined;

  const dateRangeInvalid = isRangeInvalid(boqSubmissionDateFrom, boqSubmissionDateTo);
  const waiting = waitingForOptions([
    [projectId, projects],
    [companyId, companies],
    [documentType, documentTypes],
    [stage, stages],
    [status, statuses],
  ]);
  const query = useContractReportQuery(
    waiting || dateRangeInvalid
      ? skipToken
      : {
          search: list.params.search,
          projectId,
          companyId,
          documentType,
          stage,
          status,
          boqSubmissionDateFrom,
          boqSubmissionDateTo,
        },
    { refetchOnMountOrArgChange: true }
  );
  const report = query.data;
  const totals = report?.summary.totals;

  // The chosen stage's own statuses only (an older status stays while it is the filter).
  const offered = stage ? stageStatuses?.find((entry) => entry.stage === stage)?.statuses : undefined;
  const statusList = offered
    ? { ...statuses, options: statuses.options.filter(({ value }) => offered.includes(value) || value === status) }
    : statuses;

  // ---- The chosen table ----
  const setView = (next: string) =>
    list.setFilters({
      view: next === "financial" ? null : next,
      sortBy: null,
      sortDir: null,
      ...(next === "projects" || next === "companies" ? { attention: null } : {}),
    });
  const setAttention = (next: string | null) =>
    list.setFilters({
      attention: next,
      ...(view === "projects" || view === "companies" ? { view: null, sortBy: null, sortDir: null } : {}),
    });
  const setStage = (next: string | null) => list.setFilters({ stage: next, status: null });
  const chooseGroup = (key: "projectId" | "companyId") => (group: ContractReportGroup) =>
    list.setFilters({ [key]: group.id, view: null, sortBy: null, sortDir: null });

  const descending = list.sortDir === "desc";
  const byGroup = view === "projects" || view === "companies";
  const items = report?.items.filter((row) => !attention || ATTENTION[attention].matches(row));
  const itemColumns = contractColumns(
    view === "statements" ? "statements" : "financial",
    items ?? [],
    stages,
    statuses,
    advanceStatuses
  );
  const itemRows = items && sortRows(items, itemColumns, list.sortBy, descending);
  const groups = view === "companies" ? report?.companies : report?.projects;
  const groupCols = groupColumns(
    view === "companies" ? "اسم الشركة" : "اسم المشروع",
    totals,
    chooseGroup(view === "companies" ? "companyId" : "projectId")
  );
  const groupRows = groups && sortRows(groups, groupCols, list.sortBy, descending);

  const attentionCounts: Record<Attention, number | undefined> = {
    overValue: report?.summary.overValueCount,
    unpaid: report?.summary.withUnpaidCount,
    noValue: report?.summary.withoutValueCount,
  };
  const attentionItems: AttentionItem[] = ATTENTION_VALUES.map((value) => ({
    value,
    label: ATTENTION[value].label,
    count: attentionCounts[value],
  }));

  // ---- Bars ----
  const stageBars: BarRow[] | undefined = report?.stages.map((entry) => ({
    key: entry.stage ?? "none",
    label: entry.stage ? (stages.nameOf(entry.stage) ?? entry.stage) : "بدون مرحلة",
    note: countOf(entry.totals.count),
    value: entry.totals.contractValue,
    text: formatAmount(entry.totals.contractValue),
    onClick: entry.stage ? () => setStage(entry.stage === stage ? null : entry.stage) : undefined,
    active: entry.stage !== null && entry.stage === stage,
  }));
  const companyBars: BarRow[] | undefined = report?.companies.slice(0, TOP_COMPANIES).map((entry) => ({
    key: entry.id,
    label: entry.name,
    note: countOf(entry.totals.count),
    value: entry.totals.contractValue,
    text: formatAmount(entry.totals.contractValue),
    onClick: () => list.setFilter("companyId", entry.id === companyId ? null : entry.id),
    active: entry.id === companyId,
  }));

  // ---- طباعة / PDF: the chosen table, all its rows ----
  const [printJob, setPrintJob] = useState<PrintJob<ReportPrintRow> | null>(null);
  const viewLabel = VIEWS.find((entry) => entry.value === view)?.label ?? "";
  const print = () => {
    if (!totals || !report) return;
    const shown = byGroup ? undefined : items;
    const amountLine = (label: string, value: number) => ({ label, value: formatAmount(value) });
    const base = {
      title: `تقرير العقود — ${viewLabel}`,
      filters: activeFilters([
        ["المشروع", projects.nameOf(projectId)],
        ["الشركة", companies.nameOf(companyId)],
        ["نوع المستند", documentTypes.nameOf(documentType)],
        ["مرحلة العقد", stages.nameOf(stage)],
        ["موقف العقد", statuses.nameOf(status)],
        ["تاريخ التسليم من", boqSubmissionDateFrom && formatDateOnly(boqSubmissionDateFrom)],
        ["تاريخ التسليم إلى", boqSubmissionDateTo && formatDateOnly(boqSubmissionDateTo)],
        ["متابعة", attention && ATTENTION[attention].label],
        ["البحث", list.search ? `"${list.search}"` : undefined],
      ]),
      total: [
        amountLine("إجمالي قيمة العقود", shown ? sum(shown, (row) => row.contractValue) : totals.contractValue),
        amountLine("إجمالي المنصرف", shown ? sum(shown, (row) => row.spentTotal) : totals.spentTotal),
        amountLine("مستخلصات لم تُصرف", shown ? sum(shown, (row) => row.unpaidTotal) : totals.unpaidTotal),
        amountLine("المتبقي للصرف", shown ? sum(shown, (row) => row.remainingValue) : totals.remainingValue),
      ],
      printedAt: new Date().toISOString(),
    };
    setPrintJob({ ...base, ...(byGroup ? printTable(groupCols, groupRows) : printTable(itemColumns, itemRows)) });
  };

  const hasFilters = Boolean(list.search || attention || FILTER_KEYS.some((key) => list.filters[key]));
  const money = (value: number | undefined) => (value === undefined ? undefined : formatAmount(value));

  return (
    <ReportLayout
      title="تقارير العقود"
      list={list}
      searchPlaceholder="بحث برقم أو اسم العقد"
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
          <SelectFilter label="مرحلة العقد" allLabel="كل المراحل" list={stages} value={stage} onChange={setStage} />
          <SelectFilter
            label="موقف العقد"
            allLabel="كل المواقف"
            list={statusList}
            value={status}
            onChange={(value) => list.setFilter("status", value)}
          />
          <SelectFilter
            label="نوع المستند"
            allLabel="كل الأنواع"
            list={documentTypes}
            value={documentType}
            onChange={(value) => list.setFilter("documentType", value)}
          />
          <DateFilter
            label="تاريخ التسليم من"
            value={boqSubmissionDateFrom}
            onChange={(value) => list.setFilter("boqSubmissionDateFrom", value)}
            invalid={dateRangeInvalid}
          />
          <DateFilter
            label="إلى"
            value={boqSubmissionDateTo}
            onChange={(value) => list.setFilter("boqSubmissionDateTo", value)}
            invalid={dateRangeInvalid}
          />
        </>
      }
      dateRangeInvalid={dateRangeInvalid}
      hasFilters={hasFilters}
      onClearFilters={() => clearReportFilters(list, [...FILTER_KEYS, "attention"])}
      onPrint={print}
      canPrint={Boolean((byGroup ? groupRows : itemRows)?.length) && !query.isFetching}
      query={query}
      hasData={report !== undefined}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="عدد العقود"
          icon={FileSignature}
          value={totals && String(totals.count)}
          note={report && `${report.projects.length} مشروع · ${report.companies.length} شركة`}
        />
        <StatCard label="إجمالي قيمة العقود" icon={Banknote} value={money(totals?.contractValue)} note={LAST_STAGE_VALUE_LABEL} />
        <StatCard
          label="المنفذ على الطبيعة"
          icon={Hammer}
          value={money(totals?.executedValue)}
          percent={totals?.executedPercent}
          note={<PercentNote value={totals?.executedPercent} of="من قيمة العقود" />}
        />
        <StatCard
          label="إجمالي المنصرف"
          icon={CircleDollarSign}
          value={money(totals?.spentTotal)}
          percent={totals?.spentPercent}
          note={<PercentNote value={totals?.spentPercent} of="من قيمة العقود" />}
        />
        <StatCard
          label="المتبقي للصرف"
          icon={Wallet}
          value={money(totals?.remainingValue)}
          note="قيمة العقود − المنصرف"
        />
        <StatCard
          label="إجمالي المستخلصات"
          icon={ReceiptText}
          value={money(totals?.statementsTotal)}
          note={report && `عدد المستخلصات: ${report.summary.statementCount}`}
        />
        <StatCard
          label="مستخلصات لم تُصرف"
          icon={Hourglass}
          value={money(totals?.unpaidTotal)}
          note={report && `عدد المستخلصات: ${report.summary.unpaidStatementCount}`}
        />
        <StatCard
          label="إجمالي السلف"
          icon={HandCoins}
          value={money(report?.summary.advanceTotal)}
          note={
            report && (
              <>
                تم صرف <span dir="ltr">{formatAmount(report.summary.advancePaidTotal)}</span> · عدد العقود:{" "}
                {report.summary.advanceCount}
              </>
            )
          }
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <SummarySection title="قيمة العقود حسب المرحلة">
          <BarList rows={stageBars} />
        </SummarySection>
        <SummarySection title="أعلى الشركات من حيث قيمة العقود">
          <BarList rows={companyBars} />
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
        {byGroup ? (
          <ReportTable
            rows={groupRows}
            columns={groupCols}
            list={list}
            itemLabel={(row) => row.name}
            refreshing={query.isFetching}
            minWidthClassName="min-w-[1250px]"
          />
        ) : (
          <ReportTable
            rows={itemRows}
            columns={itemColumns}
            list={list}
            itemLabel={contractLabel}
            refreshing={query.isFetching}
            minWidthClassName="min-w-[1700px]"
          />
        )}
      </ReportDetails>
      {printJob && <PrintView key={printJob.printedAt} job={printJob} onDone={() => setPrintJob(null)} />}
    </ReportLayout>
  );
}

/** تقارير العقود (/data/contract-report/): totals, by stage and company, and the contracts' financial tables. */
export default function ContractsReportPage() {
  return (
    <ListSuspense>
      <ContractsReportContent />
    </ListSuspense>
  );
}
