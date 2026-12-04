"use client";

import { useMemo, useState } from "react";
import { skipToken } from "@reduxjs/toolkit/query";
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
import { useMaterialOptionsQuery } from "@/rtk/endpoints/projectApi";
import {
  useListTransportCompaniesQuery,
  useRemoveTransportCompanyMutation,
} from "@/rtk/endpoints/transportCompanyApi";
import type { TransportCompanyDto, TransportCompanySortBy } from "@/types/transportCompany";
import TransportCompanyFormDialog from "./TransportCompanyFormDialog";

const SORT_COLUMNS: readonly TransportCompanySortBy[] = ["name", "materialName", "createdAt", "updatedAt"];

type DialogState = { mode: "create" } | { mode: "edit"; item: TransportCompanyDto } | null;

function TransportCompaniesPageContent() {
  const canWrite = useCanWrite();
  const materials = useOptionList(useMaterialOptionsQuery());

  // The column-header filters (sent to the server, so they cover every page and the count).
  const filterSpecs = useMemo<ColumnFilterSpec[]>(
    () => [
      { kind: "text", key: "name", label: "شركة النقل" },
      { kind: "values", key: "materialId", label: "نوع الخامة", list: materials },
    ],
    [materials]
  );
  // Unknown ids in the URL are dropped once the option lists are loaded.
  const listOptions = useMemo<ListStateOptions<TransportCompanySortBy>>(
    () => ({
      pageSize: 20,
      sortColumns: SORT_COLUMNS,
      defaultSortBy: "createdAt",
      defaultSortDir: "desc",
      ascendingFirst: ["name", "materialName"],
      ...columnFilterOptions(filterSpecs),
    }),
    [filterSpecs]
  );
  const list = useListState(listOptions);
  const filters = columnFilters(list, filterSpecs);
  const waiting = waitingForOptions(filters.waiting);
  const listQuery = useListTransportCompaniesQuery(waiting ? skipToken : { ...list.params, ...filters.params });
  // Show the loading skeleton while waiting.
  const query = { ...listQuery, isFetching: listQuery.isFetching || waiting };
  const [removeRecord] = useRemoveTransportCompanyMutation();
  const [dialog, setDialog] = useState<DialogState>(null);
  const { header } = filters;
  const editedItem = dialog?.mode === "edit" ? dialog.item : undefined;
  // The edited row's own material shows even if it is not in the options (deleted).
  const formMaterials = useOptionList(useMaterialOptionsQuery(), editedItem?.materialId, editedItem?.materialName);

  // Not memoized by hand: the React Compiler does it (the header controls change with the URL).
  const columns: ListColumn<TransportCompanyDto, TransportCompanySortBy>[] = [
    {
      key: "name",
      header: "شركة النقل",
      headerControl: header("name"),
      sortKey: "name",
      className: "font-semibold text-foreground",
      cell: (item) => item.name,
    },
    {
      key: "materialName",
      header: "نوع الخامة",
      headerControl: header("materialId"),
      sortKey: "materialName",
      className: "text-foreground",
      cell: (item) => item.materialName || "—",
    },
    ...auditColumns<TransportCompanyDto, TransportCompanySortBy>({ createdAt: "createdAt", updatedAt: "updatedAt" }),
  ];

  return (
    <ListPage
      title="شركات النقل"
      list={list}
      query={query}
      columns={columns}
      itemLabel={(item) => item.name}
      canWrite={canWrite}
      onAdd={() => setDialog({ mode: "create" })}
      onEdit={(item) => setDialog({ mode: "edit", item })}
      onDelete={(item) => removeRecord(item.id)}
      toolbar={
        // The same URL key as the column header (one choice here; several there).
        <OptionFilter
          label="نوع الخامة"
          allLabel="كل الخامات"
          list={materials}
          value={singleChoiceOf(list, "materialId")}
          onChange={(value) => list.setFilter("materialId", value)}
        />
      }
      countLabel="عدد شركات النقل"
    >
      {dialog && (
        <TransportCompanyFormDialog
          key={editedItem?.id ?? "create"}
          item={editedItem}
          materials={formMaterials}
          onClose={() => setDialog(null)}
          onCreated={list.showNewest}
        />
      )}
    </ListPage>
  );
}

/** شركات النقل (/data/transport-companies): name and نوع الخامة, filters by both, add/edit/delete. */
export default function TransportCompaniesPage() {
  return (
    <ListSuspense>
      <TransportCompaniesPageContent />
    </ListSuspense>
  );
}
