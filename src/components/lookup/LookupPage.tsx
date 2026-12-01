"use client";

import { useMemo, useState } from "react";
import { auditColumns } from "@/components/list/columns";
import { useCanWrite } from "@/components/list/formHelpers";
import ListPage, { ListSuspense } from "@/components/list/ListPage";
import type { ListColumn } from "@/components/list/ListTable";
import TextColumnFilter from "@/components/list/NewTextColumnFilter";
import { useListState, type ListStateOptions } from "@/components/list/useListState";
import { getLookup } from "@/lib/lookups";
import { useListLookupsQuery, useRemoveLookupMutation } from "@/rtk/endpoints/lookupApi";
import type { LookupDto, LookupResource, LookupSortBy } from "@/types/lookup";
import LookupFormDialog from "./LookupFormDialog";

export type LookupPageProps = {
  /** Lookup from `LOOKUPS`, e.g. "agencies" → /api/agencies (title and field label come from the list). */
  resource: LookupResource;
};

const LIST_OPTIONS: ListStateOptions<LookupSortBy> = {
  pageSize: 20,
  sortColumns: ["name", "createdAt", "updatedAt"],
  defaultSortBy: "createdAt",
  defaultSortDir: "desc",
  ascendingFirst: ["name"],
};

type DialogState = { mode: "create" } | { mode: "edit"; item: LookupDto } | null;

function LookupPageContent({ resource }: LookupPageProps) {
  const { title, fieldLabel } = getLookup(resource);
  const canWrite = useCanWrite();
  const list = useListState(LIST_OPTIONS);
  const query = useListLookupsQuery({ resource, ...list.params });
  const [removeLookup] = useRemoveLookupMutation();
  const [dialog, setDialog] = useState<DialogState>(null);
  const { search, setFilters } = list;

  const columns = useMemo<ListColumn<LookupDto, LookupSortBy>[]>(
    () => [
      {
        key: "name",
        header: fieldLabel,
        // The name filter is the list's search (`?search=`, on the server): the same state as the search box.
        headerControl: (
          <TextColumnFilter
            label={`اسم ${fieldLabel}`}
            value={search || undefined}
            onChange={(value) => setFilters({ search: value })}
          />
        ),
        sortKey: "name",
        className: "font-semibold text-foreground",
        cell: (item) => item.name,
      },
      ...auditColumns<LookupDto, LookupSortBy>({ createdAt: "createdAt", updatedAt: "updatedAt" }),
    ],
    [fieldLabel, search, setFilters]
  );

  return (
    <ListPage
      title={title}
      list={list}
      query={query}
      columns={columns}
      itemLabel={(item) => item.name}
      canWrite={canWrite}
      onAdd={() => setDialog({ mode: "create" })}
      onEdit={(item) => setDialog({ mode: "edit", item })}
      onDelete={(item) => removeLookup({ resource, id: item.id })}
    >
      {dialog && (
        <LookupFormDialog
          key={dialog.mode === "edit" ? dialog.item.id : "create"}
          resource={resource}
          fieldLabel={fieldLabel}
          item={dialog.mode === "edit" ? dialog.item : undefined}
          onClose={() => setDialog(null)}
          onCreated={list.showNewest}
        />
      )}
    </ListPage>
  );
}

/**
 * Reusable screen for name-only lookups (list, search, sort, paginate, add, edit, delete),
 * built on the generic list block in `src/components/list`.
 * A new lookup: add it to `LOOKUPS` (src/lib/lookups.ts) and add a route file with `<LookupPage resource="..." />`.
 */
export default function LookupPage(props: LookupPageProps) {
  return (
    <ListSuspense>
      <LookupPageContent {...props} />
    </ListSuspense>
  );
}
