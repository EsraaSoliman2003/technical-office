"use client";

import { useMemo, useState } from "react";
import { skipToken } from "@reduxjs/toolkit/query";
import { CategoryAttachmentButtons } from "@/components/attachments/categories";
import { AmountText, DateOnlyText, LtrText, NotesCell } from "@/components/list/cells";
import {
  columnFilterOptions,
  columnFilters,
  singleChoiceOf,
  type ColumnFilterSpec,
} from "@/components/list/columnFilters";
import { auditColumns } from "@/components/list/columns";
import { useCanWrite } from "@/components/list/formHelpers";
import ListPage, { ListSuspense } from "@/components/list/ListPage";
import type { ListColumn } from "@/components/list/ListTable";
import { SegmentedFilter } from "@/components/list/SegmentedFilter";
import { useListState, type ListStateOptions } from "@/components/list/useListState";
import { waitingForOptions, type OptionList } from "@/components/options/useOptionList";
import { activeFilters, type PrintColumn } from "@/components/print/PrintView";
import { usePrintExport } from "@/components/print/usePrintExport";
import { isStatementCounterStatus } from "@/components/statements/labels";
import { useStatementLists } from "@/components/statements/useStatementLists";
import { Badge } from "@/components/ui";
import { formatAmount, formatDateOnly } from "@/lib/numbers";
import { contractApi, useListContractsQuery, useRemoveContractMutation } from "@/rtk/endpoints/contractApi";
import { useAppDispatch } from "@/rtk/hooks";
import type { ContractAttachmentCategory, ContractItem, ContractSortBy } from "@/types/contract";
import ContractAttachmentsDialog from "./ContractAttachmentsDialog";
import ContractFormDialog from "./ContractFormDialog";
import {
  ADVANCE_COUNTER_STATUSES,
  CONTRACT_ATTACHMENT_CATEGORIES,
  CONTRACT_ATTACHMENT_LABELS,
  contractLabel,
  LAST_STAGE_VALUE_LABEL,
} from "./labels";
import { useContractLists } from "./useContractLists";

const SORT_COLUMNS: readonly ContractSortBy[] = [
  "contractNumber",
  "name",
  "projectName",
  "companyName",
  "contractValue",
  "enteredValue",
  "status",
  "boqSubmissionDate",
  "advanceStatus",
  "advanceValue",
  "createdAt",
  "updatedAt",
];

/** The pre-filled dropdowns of a new contract (from a header filter with exactly one value). */
const PREFILL_KEYS = ["projectId", "companyId"] as const;

type DialogState = { mode: "create" } | { mode: "edit"; contract: ContractItem } | null;
type ViewingState = { contract: ContractItem; category: ContractAttachmentCategory } | null;

/** The business columns for طباعة / PDF (no attachments / audit / actions). */
function printColumns(
  stages: OptionList,
  statuses: OptionList,
  advanceStatuses: OptionList
): PrintColumn<ContractItem>[] {
  return [
    { header: "رقم العقد", cell: (row) => <LtrText value={row.contractNumber} /> },
    { header: "اسم العقد", cell: (row) => row.name, multiline: true },
    { header: "اسم المشروع", cell: (row) => row.projectName },
    { header: "اسم الشركة", cell: (row) => row.companyName },
    {
      header: "قيمة العقد",
      cell: (row) => (row.enteredValue === null ? "—" : <span dir="ltr">{formatAmount(row.enteredValue)}</span>),
    },
    {
      header: LAST_STAGE_VALUE_LABEL,
      cell: (row) => (row.contractValue === null ? "—" : <span dir="ltr">{formatAmount(row.contractValue)}</span>),
    },
    { header: "موقف العقد", cell: (row) => statuses.nameOf(row.status) ?? row.status },
    { header: "مرحلة العقد", cell: (row) => (row.stage ? (stages.nameOf(row.stage) ?? row.stage) : "—") },
    { header: "تاريخ التسليم", cell: (row) => <span dir="ltr">{formatDateOnly(row.boqSubmissionDate)}</span> },
    { header: "موقف السلفة", cell: (row) => advanceStatuses.nameOf(row.advanceStatus) ?? row.advanceStatus },
    {
      header: "قيمة السلفة",
      cell: (row) => (row.advanceValue === null ? "—" : <span dir="ltr">{formatAmount(row.advanceValue)}</span>),
    },
    { header: "الأوراق", cell: (row) => <span className="tabular-nums">{row.paperCount}</span> },
    { header: "ملاحظات", cell: (row) => row.notes || "—", multiline: true },
  ];
}

/** الأوراق: the paper count, with "2 معلقة" when some are received and not sent out yet. */
function PaperCount({ item }: { item: ContractItem }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="tabular-nums">{item.paperCount}</span>
      {item.pendingPaperCount > 0 && (
        <Badge variant="accent">
          <span className="tabular-nums">{item.pendingPaperCount}</span> معلقة
        </Badge>
      )}
    </div>
  );
}

/** المستخلصات: how many, and the sum of their amounts ("2 · 1,000.00"). */
function StatementTotals({ item }: { item: ContractItem }) {
  if (item.statementCount === 0) return <span className="text-muted-foreground tabular-nums">0</span>;
  return (
    <div className="flex items-center gap-1.5">
      <span className="tabular-nums">{item.statementCount}</span>
      <span aria-hidden="true" className="text-muted-foreground">
        ·
      </span>
      <AmountText value={item.statementsTotal} />
    </div>
  );
}

function ContractsPageContent() {
  const canWrite = useCanWrite();
  const dispatch = useAppDispatch();
  const { projects, companies, stages, statuses, advanceStatuses } = useContractLists();
  const { statuses: statementStatuses } = useStatementLists(undefined, { contracts: false });
  // ?statementStatus= accepts only the statuses that have a counter button (undefined while meta loads).
  const statementCounterIds = useMemo(
    () =>
      statementStatuses.ids &&
      statementStatuses.options.filter((option) => isStatementCounterStatus(option)).map((option) => option.value),
    [statementStatuses.ids, statementStatuses.options]
  );

  // The column-header filters (sent to the server, so they cover every page, the counters, totals and print).
  const filterSpecs = useMemo<ColumnFilterSpec[]>(
    () => [
      { kind: "text", key: "contractNumber", label: "رقم العقد", exact: true, ltr: true },
      { kind: "text", key: "name", label: "اسم العقد" },
      { kind: "values", key: "projectId", label: "اسم المشروع", list: projects },
      { kind: "values", key: "companyId", label: "اسم الشركة", list: companies },
      {
        kind: "range",
        key: "enteredValue",
        label: "قيمة العقد",
        range: "amount",
        minKey: "enteredValueMin",
        maxKey: "enteredValueMax",
      },
      {
        kind: "range",
        key: "contractValue",
        label: LAST_STAGE_VALUE_LABEL,
        range: "amount",
        minKey: "contractValueMin",
        maxKey: "contractValueMax",
      },
      { kind: "values", key: "status", label: "موقف العقد", list: statuses },
      { kind: "values", key: "stage", label: "مرحلة العقد", list: stages },
      {
        kind: "range",
        key: "boqSubmissionDate",
        label: "تاريخ التسليم",
        range: "date",
        minKey: "boqSubmissionDateFrom",
        maxKey: "boqSubmissionDateTo",
      },
      { kind: "values", key: "advanceStatus", label: "موقف السلفة", list: advanceStatuses },
      {
        kind: "range",
        key: "advanceValue",
        label: "قيمة السلفة",
        range: "amount",
        minKey: "advanceValueMin",
        maxKey: "advanceValueMax",
      },
    ],
    [projects, companies, statuses, stages, advanceStatuses]
  );

  // Unknown ids / statuses / stages are dropped from the URL once their lists load.
  const listOptions = useMemo<ListStateOptions<ContractSortBy>>(() => {
    const headerFilters = columnFilterOptions(filterSpecs);
    return {
      pageSize: 20,
      sortColumns: SORT_COLUMNS,
      defaultSortBy: "createdAt",
      defaultSortDir: "desc",
      ascendingFirst: ["contractNumber", "name", "projectName", "companyName"],
      multiValueFilters: headerFilters.multiValueFilters,
      filterValues: {
        ...headerFilters.filterValues,
        statementStatus: statementCounterIds,
      },
    };
  }, [filterSpecs, statementCounterIds]);
  const list = useListState(listOptions);
  const filters = columnFilters(list, filterSpecs);
  const counterFilters = {
    statementStatus: list.filters.statementStatus,
  };
  const waiting = waitingForOptions([...filters.waiting, [counterFilters.statementStatus, statementStatuses]]);
  const listQuery = useListContractsQuery(
    waiting ? skipToken : { ...list.params, ...filters.params, ...counterFilters }
  );
  // Show the loading skeleton while waiting.
  const query = { ...listQuery, isFetching: listQuery.isFetching || waiting };
  const [removeContract] = useRemoveContractMutation();
  const [dialog, setDialog] = useState<DialogState>(null);
  const [viewing, setViewing] = useState<ViewingState>(null);
  const { header } = filters;

  // Not memoized by hand: the React Compiler does it (the header controls change with the URL).
  const columns: ListColumn<ContractItem, ContractSortBy>[] = [
    {
      key: "contractNumber",
      header: "رقم العقد",
      headerControl: header("contractNumber"),
      sortKey: "contractNumber",
      className: "whitespace-nowrap font-semibold text-foreground",
      cell: (item) => <LtrText value={item.contractNumber} />,
    },
    {
      key: "name",
      header: "اسم العقد",
      headerControl: header("name"),
      sortKey: "name",
      className: "text-foreground",
      cell: (item) => <NotesCell value={item.name} />,
    },
    {
      key: "projectName",
      header: "اسم المشروع",
      headerControl: header("projectId"),
      sortKey: "projectName",
      className: "text-foreground",
      cell: (item) => item.projectName,
    },
    {
      key: "companyName",
      header: "اسم الشركة",
      headerControl: header("companyId"),
      sortKey: "companyName",
      className: "text-foreground",
      cell: (item) => item.companyName,
    },
    {
      key: "enteredValue",
      header: "قيمة العقد",
      headerControl: header("enteredValue"),
      sortKey: "enteredValue",
      className: "whitespace-nowrap text-foreground",
      cell: (item) => <AmountText value={item.enteredValue} />,
    },
    {
      key: "contractValue",
      header: LAST_STAGE_VALUE_LABEL,
      headerControl: header("contractValue"),
      sortKey: "contractValue",
      className: "whitespace-nowrap text-foreground",
      cell: (item) => <AmountText value={item.contractValue} />,
    },
    {
      key: "status",
      header: "موقف العقد",
      headerControl: header("status"),
      sortKey: "status", // the server sorts in journey order (كتيبة → … → ايقاف)
      className: "whitespace-nowrap",
      cell: (item) => <Badge variant="primary">{statuses.nameOf(item.status) ?? item.status}</Badge>,
    },
    {
      key: "stage",
      header: "مرحلة العقد",
      headerControl: header("stage"),
      className: "whitespace-nowrap text-muted-foreground",
      cell: (item) => (item.stage ? (stages.nameOf(item.stage) ?? item.stage) : "—"),
    },
    {
      key: "boqSubmissionDate",
      header: "تاريخ التسليم",
      headerControl: header("boqSubmissionDate"),
      sortKey: "boqSubmissionDate",
      className: "whitespace-nowrap text-muted-foreground",
      cell: (item) => <DateOnlyText value={item.boqSubmissionDate} />,
    },
    {
      key: "advanceStatus",
      header: "موقف السلفة",
      headerControl: header("advanceStatus"),
      sortKey: "advanceStatus", // journey order (لا توجد سلفة → … → تم الصرف)
      className: "whitespace-nowrap",
      cell: (item) => (
        <Badge variant="primary">{advanceStatuses.nameOf(item.advanceStatus) ?? item.advanceStatus}</Badge>
      ),
    },
    {
      key: "advanceValue",
      header: "قيمة السلفة",
      headerControl: header("advanceValue"),
      sortKey: "advanceValue",
      className: "whitespace-nowrap text-foreground",
      cell: (item) => <AmountText value={item.advanceValue} />,
    },
    {
      key: "attachments",
      header: "المرفقات",
      className: "py-1.5 whitespace-nowrap",
      cell: (item) => (
        <CategoryAttachmentButtons
          categories={CONTRACT_ATTACHMENT_CATEGORIES}
          labels={CONTRACT_ATTACHMENT_LABELS}
          counts={item.attachmentCounts}
          itemName={contractLabel(item)}
          onOpen={(category) => setViewing({ contract: item, category })}
        />
      ),
    },
    {
      key: "papers",
      header: "الأوراق",
      className: "whitespace-nowrap text-foreground",
      cell: (item) => <PaperCount item={item} />,
    },
    {
      key: "statements",
      header: "المستخلصات",
      className: "whitespace-nowrap text-foreground",
      cell: (item) => <StatementTotals item={item} />,
    },
    {
      key: "notes",
      header: "ملاحظات",
      className: "text-muted-foreground",
      cell: (item) => <NotesCell value={item.notes} />,
    },
    ...auditColumns<ContractItem, ContractSortBy>({ createdAt: "createdAt", updatedAt: "updatedAt" }),
  ];

  // ---- Status counters (the old row of buttons): counts follow the other filters ----
  // The last loaded counts stay while the next page loads (no flicker when switching status).
  // The same ?status= as the column header: a click chooses one status; several chosen there → none highlighted.
  const statusCounts = listQuery.data?.statusCounts;
  const counts = useMemo(() => {
    if (!statusCounts) return undefined;
    const byStatus = new Map(statusCounts.statuses.map((entry) => [entry.status, entry.count]));
    return { of: (status: string) => byStatus.get(status) ?? 0 };
  }, [statusCounts]);
  const visibleStatusTotal = counts
    ? statuses.options.reduce((total, option) => total + counts.of(option.value), 0)
    : undefined;
  const counterItems = [
    { value: null, label: "الكل", count: visibleStatusTotal },
    ...statuses.options.map((option) => ({
      value: option.value,
      label: option.label,
      count: counts?.of(option.value),
    })),
  ];

  // ---- السلفة counters ----
  const advanceCounts = listQuery.data?.advanceCounts;
  const advanceCountOf = useMemo(() => {
    if (!advanceCounts) return undefined;
    const byStatus = new Map(advanceCounts.statuses.map((entry) => [entry.status, entry.count]));
    return (status: string) => byStatus.get(status) ?? 0;
  }, [advanceCounts]);
  const visibleAdvanceStatuses = advanceStatuses.options.filter((option) =>
    ADVANCE_COUNTER_STATUSES.includes(option.value)
  );
  const visibleAdvanceTotal = advanceCountOf
    ? visibleAdvanceStatuses.reduce((total, option) => total + advanceCountOf(option.value), 0)
    : undefined;
  const advanceItems = [
    { value: null, label: "الكل", count: visibleAdvanceTotal },
    ...visibleAdvanceStatuses.map((option) => ({
      value: option.value,
      label: option.label,
      count: advanceCountOf?.(option.value),
    })),
  ];
  const advanceChoice = singleChoiceOf(list, "advanceStatus");
  const chooseAdvance = (value: string | null) =>
    list.setFilter("advanceStatus", value === advanceChoice ? null : value);

  // ---- موقف المستخلص counters (third row): كتيبة · لواء · ادارة · هيئة · مركزية · استيفاء ----
  // ?statementStatus= (click again → clear); counts from the page, the last ones kept while loading.
  const statementCounts = listQuery.data?.statementCounts;
  const statementCountOf = useMemo(() => {
    if (!statementCounts) return undefined;
    const byStatus = new Map(statementCounts.statuses.map((entry) => [entry.status, entry.count]));
    return (status: string) => byStatus.get(status) ?? 0;
  }, [statementCounts]);
  const visibleStatementStatuses = statementStatuses.options.filter(isStatementCounterStatus);
  const visibleStatementTotal = statementCountOf
    ? visibleStatementStatuses.reduce((total, option) => total + statementCountOf(option.value), 0)
    : undefined;
  const statementItems = [
    { value: null, label: "الكل", count: visibleStatementTotal },
    ...visibleStatementStatuses.map((option) => ({
      value: option.value,
      label: option.label,
      count: statementCountOf?.(option.value),
    })),
  ];
  const chooseStatementStatus = (value: string | null) =>
    list.setFilter("statementStatus", value === counterFilters.statementStatus ? null : value);

  // ---- طباعة / PDF: all rows for the current filters and sort → print view ----
  const printer = usePrintExport<ContractItem>();
  const print = () =>
    printer.print(
      // One-off, unsubscribed fetch: the rows are not kept in the store.
      () =>
        dispatch(
          contractApi.endpoints.exportContracts.initiate(
            {
              search: list.params.search,
              sortBy: list.sortBy,
              sortDir: list.sortDir,
              ...filters.params,
              ...counterFilters,
            },
            { subscribe: false, forceRefetch: true }
          )
        ),
      (rows, printedAt) => ({
        title: "العقود",
        filters: activeFilters([
          ...filters.printFilters,
          [
            "موقف المستخلص",
            counterFilters.statementStatus
              ? (statementStatuses.nameOf(counterFilters.statementStatus) ?? counterFilters.statementStatus)
              : undefined,
          ],
          ["البحث", list.search ? `"${list.search}"` : undefined],
        ]),
        columns: printColumns(stages, statuses, advanceStatuses),
        rows,
        total: {
          label: "إجمالي قيمة العقود",
          value: formatAmount(rows.reduce((sum, row) => sum + (row.contractValue ?? 0), 0)),
        },
        printedAt,
      })
    );

  const totalValue = query.currentData?.totalValue;
  const totalAdvanceValue = query.currentData?.totalAdvanceValue;

  return (
    <ListPage
      title="العقود"
      list={list}
      query={query}
      columns={columns}
      itemLabel={contractLabel}
      minWidthClassName="min-w-[2400px]"
      canWrite={canWrite}
      onAdd={() => setDialog({ mode: "create" })}
      onEdit={(contract) => setDialog({ mode: "edit", contract })}
      onDelete={(contract) => removeContract(contract.id)}
      searchPlaceholder="بحث شامل"
      headerActions={printer.button(print)}
      topBar={
        statuses.loadError ? (
          <p className="text-sm text-danger">تعذر تحميل حالات العقود</p>
        ) : (
          <div className="flex flex-col items-start gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-foreground">موقف العقد</span>
              <SegmentedFilter
                label="تصفية حسب موقف العقد"
                items={counterItems}
                value={singleChoiceOf(list, "status")}
                onChange={(value) => list.setFilter("status", value)}
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-foreground">السلفة</span>
              <SegmentedFilter
                label="تصفية حسب السلفة"
                items={advanceItems}
                value={advanceChoice}
                onChange={chooseAdvance}
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-foreground">موقف المستخلص</span>
              {statementStatuses.loadError ? (
                <p className="text-sm text-danger">تعذر تحميل حالات المستخلصات</p>
              ) : (
                <SegmentedFilter
                  label="تصفية حسب موقف المستخلص"
                  items={statementItems}
                  value={counterFilters.statementStatus}
                  onChange={chooseStatementStatus}
                />
              )}
            </div>
          </div>
        )
      }
      countLabel="عدد العقود"
      summary={
        totalValue !== undefined && (
          <div className="flex flex-wrap gap-x-6 gap-y-1">
            <p className="text-sm text-muted-foreground">
              إجمالي قيمة العقود:{" "}
              <span className="font-semibold text-foreground">
                <AmountText value={totalValue} />
              </span>
            </p>
            <p className="text-sm text-muted-foreground">
              إجمالي السلف:{" "}
              <span className="font-semibold text-foreground">
                <AmountText value={totalAdvanceValue} />
              </span>
            </p>
          </div>
        )
      }
    >
      {dialog && (
        <ContractFormDialog
          key={dialog.mode === "edit" ? dialog.contract.id : "create"}
          contract={dialog.mode === "edit" ? dialog.contract : undefined}
          prefill={
            dialog.mode === "create"
              ? { projectId: list.filters.projectId, companyId: list.filters.companyId }
              : undefined
          }
          onClose={() => setDialog(null)}
          // Keep المشروع / الشركة when one each (they pre-fill the next add); the new contract may not match the others.
          onCreated={() => list.showNewest({ keepFilters: PREFILL_KEYS.filter((key) => list.filters[key]) })}
        />
      )}
      {viewing && (
        <ContractAttachmentsDialog
          contract={viewing.contract}
          category={viewing.category}
          canWrite={canWrite}
          onClose={() => setViewing(null)}
        />
      )}
      {printer.view}
    </ListPage>
  );
}

/** العقود (/contracts): status / السلفة / المستخلص counters, column filters, totals, print, add/edit. */
export default function ContractsPage() {
  return (
    <ListSuspense>
      <ContractsPageContent />
    </ListSuspense>
  );
}
