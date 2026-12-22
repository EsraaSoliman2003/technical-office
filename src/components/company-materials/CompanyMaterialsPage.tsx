"use client";

import { useMemo, useState } from "react";
import { skipToken } from "@reduxjs/toolkit/query";
import {
  AttachmentCountButton,
  LtrText,
  NotesCell,
  QuantityText,
  TotalQuantity,
  totalQuantityLabel,
} from "@/components/list/cells";
import { columnFilterOptions, columnFilters, type ColumnFilterSpec } from "@/components/list/columnFilters";
import { auditColumns } from "@/components/list/columns";
import { useCanWrite } from "@/components/list/formHelpers";
import ListPage, { ListSuspense } from "@/components/list/ListPage";
import type { ListColumn } from "@/components/list/ListTable";
import { useListState, type ListStateOptions } from "@/components/list/useListState";
import { filterName, waitingForOptions } from "@/components/options/useOptionList";
import ExcelImportActions from "@/components/excel/ExcelImportActions";
import { activeFilters, type PrintColumn } from "@/components/print/PrintView";
import { usePrintExport } from "@/components/print/usePrintExport";
import { formatQuantity } from "@/lib/numbers";
import {
  companyMaterialApi,
  companyMaterialImportTags,
  useListCompanyMaterialsQuery,
  useRemoveCompanyMaterialMutation,
} from "@/rtk/endpoints/companyMaterialApi";
import { useAppDispatch } from "@/rtk/hooks";
import type { CompanyMaterialItem, CompanyMaterialSortBy } from "@/types/companyMaterial";
import CompanyMaterialAttachmentsDialog from "./CompanyMaterialAttachmentsDialog";
import CompanyMaterialFormDialog from "./CompanyMaterialFormDialog";
import { companyMaterialLabel } from "./labels";
import { useOptionLists } from "./useOptionLists";

const SORT_COLUMNS: readonly CompanyMaterialSortBy[] = [
  "loadingPermitNumber",
  "projectName",
  "materialName",
  "companyName",
  "quantity",
  "createdAt",
  "updatedAt",
];

/** The pre-filled dropdowns of a new row (from a header filter with exactly one value). */
const PREFILL_KEYS = ["projectId", "materialId", "companyId"] as const;

/** The business columns for طباعة / PDF (no attachments / audit / actions). */
const PRINT_COLUMNS: PrintColumn<CompanyMaterialItem>[] = [
  {
    header: "رقم البوليصة",
    cell: (row) => <LtrText value={row.loadingPermitNumber} />,
  },
  { header: "رقم التفويض", cell: (row) => <LtrText value={row.delegationNumber} /> },
  { header: "شركة الشحن", cell: (row) => row.shippingCompanyName || "—" },
  { header: "اسم المشروع", cell: (row) => row.projectName },
  { header: "الخامة", cell: (row) => row.materialName },
  { header: "الشركة المنفذة", cell: (row) => row.companyName },
  {
    header: "الكمية",
    cell: (row) => <span dir="ltr">{formatQuantity(row.quantity)}</span>,
  },
  { header: "المهندس المستلم", cell: (row) => row.receivingEngineer || "—" },
  { header: "ملاحظات", cell: (row) => row.notes || "—", multiline: true },
];

type DialogState = { mode: "create" } | { mode: "edit"; item: CompanyMaterialItem } | null;

function CompanyMaterialsPageContent() {
  const canWrite = useCanWrite();
  const dispatch = useAppDispatch();
  const { projects, materials, companies } = useOptionLists();

  // The column-header filters (sent to the server, so they cover every page, the total and the print).
  const filterSpecs = useMemo<ColumnFilterSpec[]>(
    () => [
      { kind: "text", key: "loadingPermitNumber", label: "رقم البوليصة", ltr: true },
      { kind: "values", key: "projectId", label: "اسم المشروع", list: projects },
      { kind: "values", key: "materialId", label: "الخامة", list: materials },
      { kind: "values", key: "companyId", label: "الشركة المنفذة", list: companies },
      {
        kind: "range",
        key: "quantity",
        label: "الكمية",
        range: "quantity",
        minKey: "quantityMin",
        maxKey: "quantityMax",
      },
      { kind: "text", key: "receivingEngineer", label: "المهندس المستلم" },
      { kind: "attachments", key: "hasAttachments", label: "البوليصة" },
    ],
    [projects, materials, companies]
  );
  // Unknown ids in the URL are dropped once the option lists are loaded.
  const listOptions = useMemo<ListStateOptions<CompanyMaterialSortBy>>(
    () => ({
      pageSize: 20,
      sortColumns: SORT_COLUMNS,
      defaultSortBy: "createdAt",
      defaultSortDir: "desc",
      ascendingFirst: ["loadingPermitNumber", "projectName", "materialName", "companyName"],
      ...columnFilterOptions(filterSpecs),
    }),
    [filterSpecs]
  );
  const list = useListState(listOptions);
  const filters = columnFilters(list, filterSpecs);
  const waiting = waitingForOptions(filters.waiting);
  const listQuery = useListCompanyMaterialsQuery(waiting ? skipToken : { ...list.params, ...filters.params });
  // Show the loading skeleton while waiting.
  const query = { ...listQuery, isFetching: listQuery.isFetching || waiting };
  const [removeRecord] = useRemoveCompanyMaterialMutation();
  const [dialog, setDialog] = useState<DialogState>(null);
  const [viewing, setViewing] = useState<CompanyMaterialItem | null>(null);
  const { header } = filters;

  // Not memoized by hand: the React Compiler does it (the header controls change with the URL).
  const columns: ListColumn<CompanyMaterialItem, CompanyMaterialSortBy>[] = [
    {
      key: "loadingPermitNumber",
      header: "رقم البوليصة",
      headerControl: header("loadingPermitNumber"),
      sortKey: "loadingPermitNumber",
      className: "whitespace-nowrap text-foreground",
      cell: (item) => <LtrText value={item.loadingPermitNumber} />,
    },
    {
      key: "delegationNumber",
      header: "رقم التفويض",
      className: "whitespace-nowrap",
      cell: (item) => <LtrText value={item.delegationNumber} />,
    },
    {
      key: "shippingCompanyName",
      header: "شركة الشحن",
      className: "min-w-36",
      cell: (item) => item.shippingCompanyName || "—",
    },
    {
      key: "projectName",
      header: "اسم المشروع",
      headerControl: header("projectId"),
      sortKey: "projectName",
      className: "font-semibold text-foreground",
      cell: (item) => item.projectName,
    },
    {
      key: "materialName",
      header: "الخامة",
      headerControl: header("materialId"),
      sortKey: "materialName",
      className: "whitespace-nowrap text-foreground",
      cell: (item) => item.materialName,
    },
    {
      key: "companyName",
      header: "الشركة المنفذة",
      headerControl: header("companyId"),
      sortKey: "companyName",
      className: "text-foreground",
      cell: (item) => item.companyName,
    },
    {
      key: "quantity",
      header: "الكمية",
      headerControl: header("quantity"),
      sortKey: "quantity",
      className: "whitespace-nowrap text-foreground",
      cell: (item) => <QuantityText value={item.quantity} />,
    },
    {
      key: "receivingEngineer",
      header: "المهندس المستلم",
      headerControl: header("receivingEngineer"),
      className: "text-muted-foreground",
      cell: (item) => item.receivingEngineer || "—",
    },
    {
      key: "notes",
      header: "ملاحظات",
      className: "text-muted-foreground",
      cell: (item) => <NotesCell value={item.notes} />,
    },
    {
      key: "attachments",
      header: "البوليصة",
      headerControl: header("hasAttachments"),
      className: "py-1.5 whitespace-nowrap text-muted-foreground",
      cell: (item) => (
        <AttachmentCountButton
          count={item.attachmentCount}
          label={`عرض البوليصة: ${companyMaterialLabel(item)}`}
          title="عرض البوليصة"
          onClick={() => setViewing(item)}
        />
      ),
    },
    ...auditColumns<CompanyMaterialItem, CompanyMaterialSortBy>({
      createdAt: "createdAt",
      updatedAt: "updatedAt",
    }),
  ];

  // The total's label names the material when exactly one is filtered.
  const materialName = filterName(
    list.filters.materialId,
    materials,
    query.currentData?.items,
    (row) => row.materialName
  );

  // ---- طباعة / PDF: all rows for the current filters and sort → print view ----
  const printer = usePrintExport<CompanyMaterialItem>();
  const print = () =>
    printer.print(
      // One-off, unsubscribed fetch: the rows are not kept in the store.
      () =>
        dispatch(
          companyMaterialApi.endpoints.exportCompanyMaterials.initiate(
            { search: list.params.search, sortBy: list.sortBy, sortDir: list.sortDir, ...filters.params },
            { subscribe: false, forceRefetch: true }
          )
        ),
      (rows, printedAt) => {
        const printMaterialName = filterName(list.filters.materialId, materials, rows, (row) => row.materialName);
        return {
          title: "خامات الشركات",
          filters: activeFilters([...filters.printFilters, ["البحث", list.search ? `"${list.search}"` : undefined]]),
          columns: PRINT_COLUMNS,
          rows,
          total: {
            label: totalQuantityLabel(printMaterialName),
            value: formatQuantity(rows.reduce((sum, row) => sum + row.quantity, 0)),
          },
          printedAt,
        };
      }
    );

  return (
    <ListPage
      title="خامات الشركات"
      list={list}
      query={query}
      columns={columns}
      itemLabel={companyMaterialLabel}
      minWidthClassName="min-w-[1700px]"
      canWrite={canWrite}
      onAdd={() => setDialog({ mode: "create" })}
      onEdit={(item) => setDialog({ mode: "edit", item })}
      onDelete={(item) => removeRecord(item.id)}
      searchPlaceholder="بحث شامل"
      headerActions={
        <>
          {printer.button(print)}
          {canWrite && (
            <ExcelImportActions
              resource="company-materials"
              title="خامات الشركات"
              onChanged={(imported) => {
                dispatch(companyMaterialApi.util.invalidateTags(companyMaterialImportTags));
                if (imported) list.showNewest();
              }}
            />
          )}
        </>
      }
      summary={<TotalQuantity value={query.currentData?.totalQuantity} materialName={materialName} />}
    >
      {dialog && (
        <CompanyMaterialFormDialog
          key={dialog.mode === "edit" ? dialog.item.id : "create"}
          item={dialog.mode === "edit" ? dialog.item : undefined}
          prefill={
            dialog.mode === "create"
              ? {
                  projectId: list.filters.projectId,
                  materialId: list.filters.materialId,
                  companyId: list.filters.companyId,
                }
              : undefined
          }
          onClose={() => setDialog(null)}
          // The new row matches the pre-filled filters (one value each), so they stay.
          onCreated={() => list.showNewest({ keepFilters: PREFILL_KEYS.filter((key) => list.filters[key]) })}
        />
      )}
      {viewing && (
        <CompanyMaterialAttachmentsDialog item={viewing} canWrite={canWrite} onClose={() => setViewing(null)} />
      )}
      {printer.view}
    </ListPage>
  );
}

/** خامات الشركات (/data/company-materials): column filters, total quantity, add/edit with البوليصة. */
export default function CompanyMaterialsPage() {
  return (
    <ListSuspense>
      <CompanyMaterialsPageContent />
    </ListSuspense>
  );
}
