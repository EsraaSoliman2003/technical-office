"use client";

import { useMemo, useState } from "react";
import { skipToken } from "@reduxjs/toolkit/query";
import { DateOnlyText, LtrText, QuantityText } from "@/components/list/cells";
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
import { OptionFilter } from "@/components/list/OptionFilter";
import { useListState, type ListStateOptions } from "@/components/list/useListState";
import { useOptionList, waitingForOptions } from "@/components/options/useOptionList";
import { activeFilters, type PrintColumn } from "@/components/print/PrintView";
import { usePrintExport } from "@/components/print/usePrintExport";
import { Badge, type BadgeVariant } from "@/components/ui";
import { formatQuantity } from "@/lib/numbers";
import { useContractOptionsQuery } from "@/rtk/endpoints/contractApi";
import { delegationApi, useListDelegationsQuery, useRemoveDelegationMutation } from "@/rtk/endpoints/delegationApi";
import { useLookupOptionsQuery } from "@/rtk/endpoints/lookupApi";
import { useProjectOptionsQuery } from "@/rtk/endpoints/projectApi";
import { useAppDispatch } from "@/rtk/hooks";
import type { DelegationItem, DelegationSortBy, DelegationStatus } from "@/types/delegation";
import DelegationFormDialog from "./DelegationFormDialog";
import { delegationLabel } from "./labels";
import { useDelegationMetaLists } from "./useDelegationLists";

const SORT_COLUMNS: readonly DelegationSortBy[] = [
  "projectName",
  "contractNumber",
  "delegationNumber",
  "quantity",
  "status",
  "createdAt",
  "updatedAt",
];

const STATUS_VARIANTS: Record<DelegationStatus, BadgeVariant> = {
  New: "neutral",
  InProgress: "primary",
  Completed: "success",
  Cancelled: "danger",
};

const TOTAL_LABEL = "إجمالي كمية التفويض";

type DialogState = { mode: "create" } | { mode: "edit"; item: DelegationItem } | null;

function DelegationsPageContent() {
  const canWrite = useCanWrite();
  const dispatch = useAppDispatch();
  const projects = useOptionList(useProjectOptionsQuery());
  const contracts = useOptionList(useContractOptionsQuery());
  const factories = useOptionList(useLookupOptionsQuery("factories"));
  const transportCompanies = useOptionList(useLookupOptionsQuery("transport-companies"));
  const { statuses, materialTypes } = useDelegationMetaLists();
  const statusName = (status: DelegationStatus) => statuses.nameOf(status) ?? status;

  // The column-header filters (sent to the server, so they cover every page, the total and the print).
  const filterSpecs = useMemo<ColumnFilterSpec[]>(
    () => [
      { kind: "values", key: "projectId", label: "اسم المشروع", list: projects },
      { kind: "values", key: "contractId", label: "رقم أمر التوريد", list: contracts },
      { kind: "text", key: "delegationNumber", label: "رقم التفويض", ltr: true },
      {
        kind: "range",
        key: "quantity",
        label: "كمية التفويض",
        range: "quantity",
        minKey: "quantityMin",
        maxKey: "quantityMax",
      },
      { kind: "values", key: "factoryId", label: "اسم المصنع", list: factories },
      { kind: "values", key: "transportCompanyId", label: "شركة النقل", list: transportCompanies },
      { kind: "values", key: "status", label: "موقف التفويض", list: statuses },
      { kind: "text", key: "subUnit", label: "الوحدة الفرعية" },
    ],
    [projects, contracts, factories, transportCompanies, statuses]
  );
  // Unknown ids in the URL are dropped once the option lists are loaded.
  const listOptions = useMemo<ListStateOptions<DelegationSortBy>>(
    () => ({
      pageSize: 20,
      sortColumns: SORT_COLUMNS,
      defaultSortBy: "createdAt",
      defaultSortDir: "desc",
      ascendingFirst: ["projectName", "contractNumber", "delegationNumber", "status"],
      ...columnFilterOptions(filterSpecs),
    }),
    [filterSpecs]
  );
  const list = useListState(listOptions);
  const filters = columnFilters(list, filterSpecs);
  const waiting = waitingForOptions(filters.waiting);
  const listQuery = useListDelegationsQuery(waiting ? skipToken : { ...list.params, ...filters.params });
  // Show the loading skeleton while waiting.
  const query = { ...listQuery, isFetching: listQuery.isFetching || waiting };
  const [removeRecord] = useRemoveDelegationMutation();
  const [dialog, setDialog] = useState<DialogState>(null);
  const { header } = filters;

  // Not memoized by hand: the React Compiler does it (the header controls change with the URL).
  const columns: ListColumn<DelegationItem, DelegationSortBy>[] = [
    {
      key: "projectCode",
      header: "كود المشروع",
      className: "whitespace-nowrap",
      cell: (item) => <LtrText value={item.projectCode} />,
    },
    {
      key: "projectName",
      header: "اسم المشروع",
      headerControl: header("projectId"),
      sortKey: "projectName",
      className: "min-w-48 font-semibold text-foreground",
      cell: (item) => item.projectName,
    },
    {
      key: "projectItem",
      header: "المنطقة أو القطاع",
      className: "min-w-36",
      cell: (item) => item.projectItem || "—",
    },
    {
      key: "contractNumber",
      header: "رقم أمر التوريد",
      headerControl: header("contractId"),
      sortKey: "contractNumber",
      className: "min-w-40 text-foreground",
      cell: (item) => (
        <span title={item.contractName ?? undefined}>
          <LtrText value={item.contractNumber} />
        </span>
      ),
    },
    {
      key: "delegationNumber",
      header: "رقم التفويض",
      headerControl: header("delegationNumber"),
      sortKey: "delegationNumber",
      className: "whitespace-nowrap text-foreground",
      cell: (item) => <LtrText value={item.delegationNumber} />,
    },
    {
      key: "delegationDate",
      header: "تاريخ التفويض",
      className: "whitespace-nowrap",
      cell: (item) => <DateOnlyText value={item.delegationDate} />,
    },
    {
      key: "materialType",
      header: "نوع الخامة",
      className: "whitespace-nowrap",
      cell: (item) => materialTypes.nameOf(item.materialType) ?? "—",
    },
    {
      key: "quantity",
      header: "كمية التفويض",
      headerControl: header("quantity"),
      sortKey: "quantity",
      className: "whitespace-nowrap text-foreground",
      cell: (item) => <QuantityText value={item.quantity} />,
    },
    {
      key: "issuedQuantity",
      header: "المنصرف من التصديق",
      className: "whitespace-nowrap",
      cell: (item) => <QuantityText value={item.issuedQuantity} />,
    },
    {
      key: "remainingQuantity",
      header: "الكمية المتبقية",
      className: "whitespace-nowrap",
      cell: (item) => <QuantityText value={item.remainingQuantity} />,
    },
    {
      key: "factoryName",
      header: "اسم المصنع",
      headerControl: header("factoryId"),
      className: "text-muted-foreground",
      cell: (item) => item.factoryName,
    },
    {
      key: "transportCompanyName",
      header: "شركة النقل",
      headerControl: header("transportCompanyId"),
      className: "text-muted-foreground",
      cell: (item) => item.transportCompanyName,
    },
    {
      key: "status",
      header: "موقف التفويض",
      headerControl: header("status"),
      sortKey: "status",
      className: "whitespace-nowrap",
      cell: (item) => (
        <Badge variant={STATUS_VARIANTS[item.status] ?? "neutral"}>{statusName(item.status)}</Badge>
      ),
    },
    {
      key: "subUnit",
      header: "الوحدة الفرعية",
      headerControl: header("subUnit"),
      className: "text-muted-foreground",
      cell: (item) => item.subUnit || "—",
    },
    ...auditColumns<DelegationItem, DelegationSortBy>({ createdAt: "createdAt", updatedAt: "updatedAt" }),
  ];

  // ---- طباعة / PDF: all rows for the current filters and sort → print view ----
  const printColumns: PrintColumn<DelegationItem>[] = [
    { header: "كود المشروع", cell: (row) => <LtrText value={row.projectCode} /> },
    { header: "اسم المشروع", cell: (row) => row.projectName },
    { header: "المنطقة أو القطاع", cell: (row) => row.projectItem || "—", multiline: true },
    { header: "رقم أمر التوريد", cell: (row) => <LtrText value={row.contractNumber} /> },
    { header: "رقم التفويض", cell: (row) => <LtrText value={row.delegationNumber} /> },
    { header: "تاريخ التفويض", cell: (row) => <DateOnlyText value={row.delegationDate} /> },
    { header: "نوع الخامة", cell: (row) => materialTypes.nameOf(row.materialType) ?? "—" },
    { header: "كمية التفويض", cell: (row) => <QuantityText value={row.quantity} /> },
    { header: "المنصرف من التصديق", cell: (row) => <QuantityText value={row.issuedQuantity} /> },
    { header: "الكمية المتبقية", cell: (row) => <QuantityText value={row.remainingQuantity} /> },
    { header: "اسم المصنع", cell: (row) => row.factoryName },
    { header: "شركة النقل", cell: (row) => row.transportCompanyName },
    { header: "موقف التفويض", cell: (row) => statusName(row.status) },
    { header: "الوحدة الفرعية", cell: (row) => row.subUnit || "—" },
  ];
  const printer = usePrintExport<DelegationItem>();
  const print = () =>
    printer.print(
      // One-off, unsubscribed fetch: the rows are not kept in the store.
      () =>
        dispatch(
          delegationApi.endpoints.exportDelegations.initiate(
            { search: list.params.search, sortBy: list.sortBy, sortDir: list.sortDir, ...filters.params },
            { subscribe: false, forceRefetch: true }
          )
        ),
      (rows, printedAt) => ({
        title: "تفاويض",
        filters: activeFilters([...filters.printFilters, ["البحث", list.search ? `"${list.search}"` : undefined]]),
        columns: printColumns,
        rows,
        total: { label: TOTAL_LABEL, value: formatQuantity(rows.reduce((sum, row) => sum + row.quantity, 0)) },
        printedAt,
      })
    );

  const totalQuantity = query.currentData?.totalQuantity;

  return (
    <ListPage
      title="تفاويض"
      list={list}
      query={query}
      columns={columns}
      itemLabel={delegationLabel}
      minWidthClassName="min-w-[2350px]"
      canWrite={canWrite}
      onAdd={() => setDialog({ mode: "create" })}
      onEdit={(item) => setDialog({ mode: "edit", item })}
      onDelete={(item) => removeRecord(item.id)}
      searchPlaceholder="بحث شامل"
      headerActions={printer.button(print)}
      toolbar={
        // The same URL keys as the matching column headers (one choice here; several there).
        <>
          <OptionFilter
            label="اسم المشروع"
            allLabel="كل المشاريع"
            list={projects}
            value={singleChoiceOf(list, "projectId")}
            onChange={(value) => list.setFilter("projectId", value)}
          />
          <OptionFilter
            label="موقف التفويض"
            allLabel="كل المواقف"
            list={statuses}
            value={singleChoiceOf(list, "status")}
            onChange={(value) => list.setFilter("status", value)}
          />
        </>
      }
      countLabel="عدد التفاويض"
      summary={
        totalQuantity !== undefined && (
          <p className="text-sm text-muted-foreground">
            {TOTAL_LABEL}:{" "}
            <span className="font-semibold text-foreground">
              <QuantityText value={totalQuantity} />
            </span>
          </p>
        )
      }
    >
      {dialog && (
        <DelegationFormDialog
          key={dialog.mode === "edit" ? dialog.item.id : "create"}
          item={dialog.mode === "edit" ? dialog.item : undefined}
          prefillProjectId={dialog.mode === "create" ? list.filters.projectId : undefined}
          onClose={() => setDialog(null)}
          // Keep the project when exactly one is chosen (it pre-filled the new delegation); clear the rest.
          onCreated={() => list.showNewest({ keepFilters: list.filters.projectId ? ["projectId"] : [] })}
        />
      )}
      {printer.view}
    </ListPage>
  );
}

/** تفاويض (/delegations): column and toolbar filters, count and total quantity, print, add/edit. */
export default function DelegationsPage() {
  return (
    <ListSuspense>
      <DelegationsPageContent />
    </ListSuspense>
  );
}
