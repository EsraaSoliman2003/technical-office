"use client";

import { useMemo, useState } from "react";
import { skipToken } from "@reduxjs/toolkit/query";
import {
  AttachmentCountButton,
  DateOnlyText,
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
import { filterName, useOptionList, waitingForOptions } from "@/components/options/useOptionList";
import { activeFilters, type PrintColumn } from "@/components/print/PrintView";
import { usePrintExport } from "@/components/print/usePrintExport";
import { DelegationDetails } from "@/components/delegations/DelegationDetails";
import { Button, Modal } from "@/components/ui";
import { formatQuantity } from "@/lib/numbers";
import { useLookupOptionsQuery } from "@/rtk/endpoints/lookupApi";
import {
  materialDeliveryApi,
  useListMaterialDeliveriesQuery,
  useRemoveMaterialDeliveryMutation,
} from "@/rtk/endpoints/materialDeliveryApi";
import { useAppDispatch } from "@/rtk/hooks";
import type { MaterialDeliveryItem, MaterialDeliverySortBy } from "@/types/materialDelivery";
import { materialDeliveryLabel } from "./labels";
import MaterialDeliveryAttachmentsDialog from "./MaterialDeliveryAttachmentsDialog";
import MaterialDeliveryFormDialog from "./MaterialDeliveryFormDialog";
import { useDeliveryOptionLists } from "./useDeliveryOptionLists";

const SORT_COLUMNS: readonly MaterialDeliverySortBy[] = [
  "authorizationNumber",
  "billOfLadingNumber",
  "billDate",
  "projectName",
  "materialName",
  "quantity",
  "createdAt",
  "updatedAt",
];

/** The pre-filled dropdowns of a new delivery (from a header filter with exactly one value). */
const PREFILL_KEYS = ["projectId", "materialId"] as const;

/** The business columns for طباعة / PDF (no attachments / audit / actions). */
const PRINT_COLUMNS: PrintColumn<MaterialDeliveryItem>[] = [
  { header: "رقم التفويض", cell: (row) => <LtrText value={row.authorizationNumber} /> },
  { header: "رقم البوليصة", cell: (row) => <LtrText value={row.billOfLadingNumber} /> },
  { header: "تاريخ البوليصة", cell: (row) => <DateOnlyText value={row.billDate} /> },
  { header: "اسم المشروع", cell: (row) => row.projectName },
  { header: "الخامة", cell: (row) => row.materialName },
  { header: "الكمية", cell: (row) => <span dir="ltr">{formatQuantity(row.quantity)}</span> },
  { header: "رقم السيارة", cell: (row) => <LtrText value={row.vehicleNumber} /> },
  { header: "المصنع", cell: (row) => row.factoryName || "—" },
  { header: "ملاحظات", cell: (row) => row.notes || "—", multiline: true },
];

type DialogState = { mode: "create" } | { mode: "edit"; item: MaterialDeliveryItem } | null;

function MaterialDeliveriesPageContent() {
  const canWrite = useCanWrite();
  const dispatch = useAppDispatch();
  const { projects, materials } = useDeliveryOptionLists(undefined, { full: false });
  const factories = useOptionList(useLookupOptionsQuery("factories"));

  // The column-header filters (sent to the server, so they cover every page, the total and the print).
  const filterSpecs = useMemo<ColumnFilterSpec[]>(
    () => [
      { kind: "text", key: "authorizationNumber", label: "رقم التفويض", exact: true, ltr: true },
      { kind: "text", key: "billOfLadingNumber", label: "رقم البوليصة", exact: true, ltr: true },
      {
        kind: "range",
        key: "billDate",
        label: "تاريخ البوليصة",
        range: "date",
        minKey: "billDateFrom",
        maxKey: "billDateTo",
      },
      { kind: "values", key: "projectId", label: "اسم المشروع", list: projects },
      { kind: "values", key: "materialId", label: "الخامة", list: materials },
      {
        kind: "range",
        key: "quantity",
        label: "الكمية",
        range: "quantity",
        minKey: "quantityMin",
        maxKey: "quantityMax",
      },
      { kind: "text", key: "vehicleNumber", label: "رقم السيارة", ltr: true },
      { kind: "values", key: "factoryId", label: "المصنع", list: factories },
      { kind: "attachments", key: "hasAttachments", label: "البوليصة" },
    ],
    [projects, materials, factories]
  );
  // Unknown ids in the URL are dropped once the option lists are loaded.
  const listOptions = useMemo<ListStateOptions<MaterialDeliverySortBy>>(
    () => ({
      pageSize: 20,
      sortColumns: SORT_COLUMNS,
      defaultSortBy: "createdAt",
      defaultSortDir: "desc",
      ascendingFirst: ["authorizationNumber", "billOfLadingNumber", "projectName", "materialName"],
      ...columnFilterOptions(filterSpecs),
    }),
    [filterSpecs]
  );
  const list = useListState(listOptions);
  const filters = columnFilters(list, filterSpecs);
  const waiting = waitingForOptions(filters.waiting);
  const listQuery = useListMaterialDeliveriesQuery(waiting ? skipToken : { ...list.params, ...filters.params });
  // Show the loading skeleton while waiting.
  const query = { ...listQuery, isFetching: listQuery.isFetching || waiting };
  const [removeRecord] = useRemoveMaterialDeliveryMutation();
  const [dialog, setDialog] = useState<DialogState>(null);
  const [viewing, setViewing] = useState<MaterialDeliveryItem | null>(null);
  const [viewingDelegation, setViewingDelegation] = useState<string | null>(null);
  const { header } = filters;

  // Not memoized by hand: the React Compiler does it (the header controls change with the URL).
  const columns: ListColumn<MaterialDeliveryItem, MaterialDeliverySortBy>[] = [
    {
      key: "authorizationNumber",
      header: "رقم التفويض",
      headerControl: header("authorizationNumber"),
      sortKey: "authorizationNumber",
      className: "whitespace-nowrap text-foreground",
      cell: (item) => item.delegationId ? (
        <button
          type="button"
          className="rounded px-1 text-primary-text underline underline-offset-2 hover:no-underline focus-visible:outline focus-visible:outline-2"
          aria-label={`عرض بيانات التفويض ${item.authorizationNumber ?? ""}`}
          onClick={() => setViewingDelegation(item.delegationId)}
        >
          <LtrText value={item.authorizationNumber} />
        </button>
      ) : <LtrText value={item.authorizationNumber} />,
    },
    {
      key: "billOfLadingNumber",
      header: "رقم البوليصة",
      headerControl: header("billOfLadingNumber"),
      sortKey: "billOfLadingNumber",
      className: "whitespace-nowrap text-foreground",
      cell: (item) => <LtrText value={item.billOfLadingNumber} />,
    },
    {
      key: "billDate",
      header: "تاريخ البوليصة",
      headerControl: header("billDate"),
      sortKey: "billDate",
      className: "whitespace-nowrap text-muted-foreground",
      cell: (item) => <DateOnlyText value={item.billDate} />,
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
      key: "quantity",
      header: "الكمية",
      headerControl: header("quantity"),
      sortKey: "quantity",
      className: "whitespace-nowrap text-foreground",
      cell: (item) => <QuantityText value={item.quantity} />,
    },
    {
      key: "vehicleNumber",
      header: "رقم السيارة",
      headerControl: header("vehicleNumber"),
      className: "whitespace-nowrap text-muted-foreground",
      cell: (item) => <LtrText value={item.vehicleNumber} />,
    },
    {
      key: "factoryName",
      header: "المصنع",
      headerControl: header("factoryId"),
      className: "text-muted-foreground",
      cell: (item) => item.factoryName || "—",
    },
    {
      key: "notes",
      header: "ملاحظات",
      className: "text-muted-foreground",
      cell: (item) => <NotesCell value={item.notes} />,
    },
    {
      key: "attachments",
      header: "مرفق البوليصة",
      headerControl: header("hasAttachments"),
      className: "py-1.5 whitespace-nowrap text-muted-foreground",
      cell: (item) => (
        <AttachmentCountButton
          count={item.attachmentCount}
          label={`عرض البوليصة: ${materialDeliveryLabel(item)}`}
          title="عرض البوليصة"
          onClick={() => setViewing(item)}
        />
      ),
    },
    ...auditColumns<MaterialDeliveryItem, MaterialDeliverySortBy>({ createdAt: "createdAt", updatedAt: "updatedAt" }),
  ];

  // The total's label names the material when exactly one is filtered.
  const materialName = filterName(
    list.filters.materialId,
    materials,
    query.currentData?.items,
    (row) => row.materialName
  );

  // ---- طباعة / PDF: all rows for the current filters and sort → print view ----
  const printer = usePrintExport<MaterialDeliveryItem>();
  const print = () =>
    printer.print(
      // One-off, unsubscribed fetch: the rows are not kept in the store.
      () =>
        dispatch(
          materialDeliveryApi.endpoints.exportMaterialDeliveries.initiate(
            { search: list.params.search, sortBy: list.sortBy, sortDir: list.sortDir, ...filters.params },
            { subscribe: false, forceRefetch: true }
          )
        ),
      (rows, printedAt) => {
        const printMaterialName = filterName(list.filters.materialId, materials, rows, (row) => row.materialName);
        return {
          title: "خامات المشاريع",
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
      title="خامات المشاريع"
      list={list}
      query={query}
      columns={columns}
      itemLabel={materialDeliveryLabel}
      minWidthClassName="min-w-[1800px]"
      canWrite={canWrite}
      onAdd={() => setDialog({ mode: "create" })}
      onEdit={(item) => setDialog({ mode: "edit", item })}
      onDelete={(item) => removeRecord(item.id)}
      searchPlaceholder="بحث شامل"
      headerActions={printer.button(print)}
      summary={<TotalQuantity value={query.currentData?.totalQuantity} materialName={materialName} />}
    >
      {dialog && (
        <MaterialDeliveryFormDialog
          key={dialog.mode === "edit" ? dialog.item.id : "create"}
          item={dialog.mode === "edit" ? dialog.item : undefined}
          prefill={
            dialog.mode === "create"
              ? { projectId: list.filters.projectId, materialId: list.filters.materialId }
              : undefined
          }
          onClose={() => setDialog(null)}
          // The new delivery matches the pre-filled filters (one value each), so they stay.
          onCreated={() => list.showNewest({ keepFilters: PREFILL_KEYS.filter((key) => list.filters[key]) })}
        />
      )}
      {viewing && (
        <MaterialDeliveryAttachmentsDialog item={viewing} canWrite={canWrite} onClose={() => setViewing(null)} />
      )}
      {viewingDelegation && (
        <Modal
          open
          title="التفويض المرتبط"
          size="lg"
          onClose={() => setViewingDelegation(null)}
          footer={<Button variant="secondary" onClick={() => setViewingDelegation(null)}>إغلاق</Button>}
        >
          <DelegationDetails id={viewingDelegation} />
        </Modal>
      )}
      {printer.view}
    </ListPage>
  );
}

/** خامات المشاريع (/data/project-materials): deliveries with column filters, total quantity, print, add/edit. */
export default function MaterialDeliveriesPage() {
  return (
    <ListSuspense>
      <MaterialDeliveriesPageContent />
    </ListSuspense>
  );
}
