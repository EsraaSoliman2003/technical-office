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
import { CounterFilterRow } from "@/components/list/CounterFilterRow";
import { useCanWrite } from "@/components/list/formHelpers";
import ListPage, { ListSuspense } from "@/components/list/ListPage";
import type { ListColumn } from "@/components/list/ListTable";
import { useListState, type ListStateOptions } from "@/components/list/useListState";
import { waitingForOptions, type OptionList } from "@/components/options/useOptionList";
import ExcelImportActions from "@/components/excel/ExcelImportActions";
import { activeFilters, type PrintColumn } from "@/components/print/PrintView";
import { usePrintExport } from "@/components/print/usePrintExport";
import { Badge } from "@/components/ui";
import { formatAmount, formatDateOnly } from "@/lib/numbers";
import { contractApi, contractListTag, useListContractsQuery, useRemoveContractMutation } from "@/rtk/endpoints/contractApi";
import { useAppDispatch } from "@/rtk/hooks";
import type { ContractAttachmentCategory, ContractItem, ContractSortBy } from "@/types/contract";
import ContractAttachmentsDialog from "./ContractAttachmentsDialog";
import ContractFormDialog from "./ContractFormDialog";
import {
  CONTRACT_ATTACHMENT_CATEGORIES,
  CONTRACT_ATTACHMENT_LABELS,
  CONTRACT_DATE_LABELS,
  contractLabel,
  counterStatusOptions,
  LAST_STAGE_VALUE_LABEL,
} from "./labels";
import { useContractLists } from "./useContractLists";

const SORT_COLUMNS: readonly ContractSortBy[] = [
  "contractNumber",
  "name",
  "projectName",
  "companyName",
  "contractValue",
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
  documentTypes: OptionList,
  stages: OptionList,
  statuses: OptionList,
  advanceStatuses: OptionList
): PrintColumn<ContractItem>[] {
  return [
    { header: "رقم العقد", cell: (row) => <LtrText value={row.contractNumber} /> },
    { header: "نوع المستند", cell: (row) => documentTypes.nameOf(row.documentType) ?? "—" },
    { header: "اسم العقد", cell: (row) => row.name, multiline: true },
    { header: "اسم المشروع", cell: (row) => row.projectName },
    { header: "اسم الشركة", cell: (row) => row.companyName },
    {
      header: LAST_STAGE_VALUE_LABEL,
      cell: (row) => (row.contractValue === null ? "—" : <span dir="ltr">{formatAmount(row.contractValue)}</span>),
    },
    { header: "موقف العقد", cell: (row) => statuses.nameOf(row.status) ?? row.status },
    { header: "مرحلة العقد", cell: (row) => (row.stage ? (stages.nameOf(row.stage) ?? row.stage) : "—") },
    { header: "تاريخ التسليم", cell: (row) => <span dir="ltr">{formatDateOnly(row.boqSubmissionDate)}</span> },
    {
      header: CONTRACT_DATE_LABELS.authoritySubmissionDate,
      cell: (row) => <span dir="ltr">{formatDateOnly(row.authoritySubmissionDate)}</span>,
    },
    {
      header: CONTRACT_DATE_LABELS.authorityReturnForCompletionDate,
      cell: (row) => <span dir="ltr">{formatDateOnly(row.authorityReturnForCompletionDate)}</span>,
    },
    { header: "موقف السلفة", cell: (row) => advanceStatuses.nameOf(row.advanceStatus) ?? row.advanceStatus },
    {
      header: "قيمة السلفة",
      cell: (row) => (row.advanceValue === null ? "—" : <span dir="ltr">{formatAmount(row.advanceValue)}</span>),
    },
    { header: "ملاحظات", cell: (row) => row.notes || "—", multiline: true },
  ];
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
  const { projects, companies, documentTypes, stages, statuses, stageStatuses, advanceStatuses } = useContractLists();

  // The column-header filters (sent to the server, so they cover every page, the counters, totals and print).
  const filterSpecs = useMemo<ColumnFilterSpec[]>(
    () => [
      { kind: "text", key: "contractNumber", label: "رقم العقد", exact: true, ltr: true },
      { kind: "values", key: "documentType", label: "نوع المستند", list: documentTypes },
      { kind: "text", key: "name", label: "اسم العقد" },
      { kind: "values", key: "projectId", label: "اسم المشروع", list: projects },
      { kind: "values", key: "companyId", label: "اسم الشركة", list: companies },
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
    [projects, companies, documentTypes, statuses, stages, advanceStatuses]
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
      filterValues: headerFilters.filterValues,
    };
  }, [filterSpecs]);
  const list = useListState(listOptions);
  const filters = columnFilters(list, filterSpecs);
  const waiting = waitingForOptions(filters.waiting);
  const listQuery = useListContractsQuery(waiting ? skipToken : { ...list.params, ...filters.params });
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
      key: "documentType",
      header: "نوع المستند",
      headerControl: header("documentType"),
      className: "whitespace-nowrap text-foreground",
      cell: (item) => (item.documentType ? (documentTypes.nameOf(item.documentType) ?? item.documentType) : "—"),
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
      key: "authoritySubmissionDate",
      header: CONTRACT_DATE_LABELS.authoritySubmissionDate,
      className: "whitespace-nowrap text-muted-foreground",
      cell: (item) => <DateOnlyText value={item.authoritySubmissionDate} />,
    },
    {
      key: "authorityReturnForCompletionDate",
      header: CONTRACT_DATE_LABELS.authorityReturnForCompletionDate,
      className: "whitespace-nowrap text-muted-foreground",
      cell: (item) => <DateOnlyText value={item.authorityReturnForCompletionDate} />,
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
    ...counterStatusOptions(statuses.options, stageStatuses, counts?.of, singleChoiceOf(list, "status")).map((option) => ({
      value: option.value,
      label: option.label,
      count: counts?.of(option.value),
    })),
  ];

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
            },
            { subscribe: false, forceRefetch: true }
          )
        ),
      (rows, printedAt) => ({
        title: "العقود",
        filters: activeFilters([
          ...filters.printFilters,
          ["البحث", list.search ? `"${list.search}"` : undefined],
        ]),
        columns: printColumns(documentTypes, stages, statuses, advanceStatuses),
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
      minWidthClassName="min-w-[2700px]"
      canWrite={canWrite}
      onAdd={() => setDialog({ mode: "create" })}
      onEdit={(contract) => setDialog({ mode: "edit", contract })}
      onDelete={(contract) => removeContract(contract.id)}
      searchPlaceholder="بحث شامل"
      headerActions={
        <>
          {printer.button(print)}
          {canWrite && (
            <ExcelImportActions
              resource="contracts"
              title="العقود"
              onChanged={(imported) => {
                dispatch(contractApi.util.invalidateTags([contractListTag]));
                if (imported) list.showNewest();
              }}
            />
          )}
        </>
      }
      topBar={
        statuses.loadError ? (
          <p className="text-sm text-danger">تعذر تحميل حالات العقود</p>
        ) : (
          <CounterFilterRow
            title="موقف العقد"
            items={counterItems}
            value={singleChoiceOf(list, "status")}
            onChange={(value) => list.setFilter("status", value)}
          />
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

/** العقود (/contracts): موقف العقد counters, column filters, totals, print, add/edit. */
export default function ContractsPage() {
  return (
    <ListSuspense>
      <ContractsPageContent />
    </ListSuspense>
  );
}
