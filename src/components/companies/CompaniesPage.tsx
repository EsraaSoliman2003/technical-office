"use client";

import { useState } from "react";
import { AttachmentCountButton, LtrText } from "@/components/list/cells";
import { columnFilterOptions, columnFilters, type ColumnFilterSpec } from "@/components/list/columnFilters";
import { auditColumns } from "@/components/list/columns";
import { useCanWrite } from "@/components/list/formHelpers";
import ListPage, { ListSuspense } from "@/components/list/ListPage";
import type { ListColumn } from "@/components/list/ListTable";
import { useListState, type ListStateOptions } from "@/components/list/useListState";
import { useListCompaniesQuery, useRemoveCompanyMutation } from "@/rtk/endpoints/companyApi";
import type { CompanyListItemDto, CompanySortBy } from "@/types/company";
import CompanyAttachmentsDialog from "./CompanyAttachmentsDialog";
import CompanyFormDialog from "./CompanyFormDialog";

/** The column-header filters the API supports (sent to the server, so they cover every page of the list). */
const FILTERS: ColumnFilterSpec[] = [
  { kind: "text", key: "name", label: "اسم الشركة" },
  { kind: "text", key: "commercialRegister", label: "السجل التجاري", ltr: true },
  { kind: "text", key: "mobile", label: "الموبايل", ltr: true },
  { kind: "attachments", key: "hasAttachments", label: "مرفقات الشركة" },
];

const LIST_OPTIONS: ListStateOptions<CompanySortBy> = {
  pageSize: 20,
  sortColumns: ["name", "createdAt", "updatedAt"],
  defaultSortBy: "createdAt",
  defaultSortDir: "desc",
  ascendingFirst: ["name"],
  ...columnFilterOptions(FILTERS),
};

type DialogState = { mode: "create" } | { mode: "edit"; item: CompanyListItemDto } | null;

function CompaniesPageContent() {
  const canWrite = useCanWrite();
  const list = useListState(LIST_OPTIONS);
  const filters = columnFilters(list, FILTERS);
  const query = useListCompaniesQuery({ ...list.params, ...filters.params });
  const [removeCompany] = useRemoveCompanyMutation();
  const [dialog, setDialog] = useState<DialogState>(null);
  const [viewing, setViewing] = useState<CompanyListItemDto | null>(null);
  const { header } = filters;

  // Not memoized by hand: the React Compiler does it (the header controls change with the URL).
  const columns: ListColumn<CompanyListItemDto, CompanySortBy>[] = [
    {
      key: "name",
      header: "اسم الشركة",
      headerControl: header("name"),
      sortKey: "name",
      className: "font-semibold text-foreground",
      cell: (item) => item.name,
    },
    {
      key: "commercialRegister",
      header: "السجل التجاري",
      headerControl: header("commercialRegister"),
      className: "whitespace-nowrap text-foreground",
      cell: (item) => <LtrText value={item.commercialRegister} />,
    },
    {
      key: "mobile",
      header: "الموبايل",
      headerControl: header("mobile"),
      className: "whitespace-nowrap text-foreground",
      cell: (item) => <LtrText value={item.mobile} />,
    },
    {
      key: "attachments",
      header: "مرفقات الشركة",
      headerControl: header("hasAttachments"),
      className: "py-1.5 whitespace-nowrap text-muted-foreground",
      cell: (item) => (
        <AttachmentCountButton
          count={item.attachmentCount}
          label={`عرض مرفقات الشركة ${item.name}`}
          onClick={() => setViewing(item)}
        />
      ),
    },
    ...auditColumns<CompanyListItemDto, CompanySortBy>({ createdAt: "createdAt", updatedAt: "updatedAt" }),
  ];

  return (
    <ListPage
      title="الشركات"
      list={list}
      query={query}
      columns={columns}
      itemLabel={(item) => item.name}
      minWidthClassName="min-w-[1200px]"
      canWrite={canWrite}
      onAdd={() => setDialog({ mode: "create" })}
      onEdit={(item) => setDialog({ mode: "edit", item })}
      onDelete={(item) => removeCompany(item.id)}
    >
      {dialog && (
        <CompanyFormDialog
          key={dialog.mode === "edit" ? dialog.item.id : "create"}
          company={dialog.mode === "edit" ? dialog.item : undefined}
          onClose={() => setDialog(null)}
          onCreated={list.showNewest}
        />
      )}
      {viewing && <CompanyAttachmentsDialog company={viewing} canWrite={canWrite} onClose={() => setViewing(null)} />}
    </ListPage>
  );
}

/** الشركات (/data/companies): list with column filters and sort, add/edit/delete, the company attachments. */
export default function CompaniesPage() {
  return (
    <ListSuspense>
      <CompaniesPageContent />
    </ListSuspense>
  );
}
