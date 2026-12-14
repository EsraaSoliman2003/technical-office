"use client";

import { useState } from "react";
import { CategoryAttachmentButtons } from "@/components/attachments/categories";
import { columnFilterOptions, columnFilters, type ColumnFilterSpec } from "@/components/list/columnFilters";
import { auditColumns } from "@/components/list/columns";
import { useCanWrite } from "@/components/list/formHelpers";
import ListPage, { ListSuspense } from "@/components/list/ListPage";
import type { ListColumn } from "@/components/list/ListTable";
import { useListState, type ListStateOptions } from "@/components/list/useListState";
import type { OptionList } from "@/components/options/useOptionList";
import { Badge } from "@/components/ui";
import { formatAmount, formatDateOnly } from "@/lib/numbers";
import { isProjectStatus, PROJECT_STATUS_BADGES, PROJECT_STATUS_LABELS, PROJECT_STATUSES } from "@/lib/projectStatus";
import { useListProjectsQuery, useRemoveProjectMutation } from "@/rtk/endpoints/projectApi";
import type { ProjectAttachmentCategory, ProjectListItemDto, ProjectMaterialDto, ProjectSortBy } from "@/types/project";
import { PROJECT_ATTACHMENT_CATEGORIES, PROJECT_ATTACHMENT_LABELS } from "./attachmentCategories";
import ProjectAttachmentsDialog from "./ProjectAttachmentsDialog";
import ProjectFormDialog from "./ProjectFormDialog";

/** موقف المشروع: the fixed statuses (the API has no options endpoint for them). */
const STATUS_LIST: OptionList = {
  options: PROJECT_STATUSES.map((status) => ({ value: status, label: PROJECT_STATUS_LABELS[status] })),
  ids: [...PROJECT_STATUSES],
  loading: false,
  loadError: false,
  nameOf: (value) => (isProjectStatus(value) ? PROJECT_STATUS_LABELS[value] : undefined),
};

/** The column-header filters (sent to the server, so they cover every page of the list). */
const FILTERS: ColumnFilterSpec[] = [
  { kind: "text", key: "name", label: "اسم المشروع" },
  {
    kind: "range",
    key: "allocatedAmount",
    label: "المخصص",
    range: "amount",
    minKey: "allocatedAmountMin",
    maxKey: "allocatedAmountMax",
  },
  { kind: "values", key: "status", label: "موقف المشروع", list: STATUS_LIST },
  {
    kind: "range",
    key: "progressPercent",
    label: "نسبة التنفيذ",
    range: "percent",
    minKey: "progressPercentMin",
    maxKey: "progressPercentMax",
  },
  {
    kind: "range",
    key: "startDate",
    label: "تاريخ البداية",
    range: "date",
    minKey: "startDateFrom",
    maxKey: "startDateTo",
  },
  {
    kind: "range",
    key: "completionDate",
    label: "تاريخ النهو",
    range: "date",
    minKey: "completionDateFrom",
    maxKey: "completionDateTo",
  },
];

const SORT_COLUMNS: readonly ProjectSortBy[] = [
  "name",
  "allocatedAmount",
  "progressPercent",
  "startDate",
  "completionDate",
  "createdAt",
  "updatedAt",
];

const LIST_OPTIONS: ListStateOptions<ProjectSortBy> = {
  pageSize: 20,
  sortColumns: SORT_COLUMNS,
  defaultSortBy: "createdAt",
  defaultSortDir: "desc",
  ascendingFirst: ["name"],
  ...columnFilterOptions(FILTERS),
};

const MAX_VISIBLE_MATERIALS = 3;

type DialogState = { mode: "create" } | { mode: "edit"; item: ProjectListItemDto } | null;
type ViewingState = { project: ProjectListItemDto; category: ProjectAttachmentCategory } | null;

const materialText = (material: ProjectMaterialDto) => `${material.materialName}: ${formatAmount(material.value)}`;

/** Up to 3 chips "حديد: 500.00", then "+N" with all materials in its tooltip. */
function MaterialChips({ materials }: { materials: ProjectMaterialDto[] }) {
  if (materials.length === 0) return "—";
  const visible = materials.slice(0, MAX_VISIBLE_MATERIALS);
  const hidden = materials.length - visible.length;
  const all = materials.map(materialText).join("، ");
  return (
    <div className="flex max-w-80 flex-wrap gap-1">
      {visible.map((material) => (
        <span
          key={material.materialId}
          className="inline-flex items-center gap-1 rounded-md border border-border bg-surface-muted px-2 py-0.5 text-xs whitespace-nowrap text-foreground"
        >
          {material.materialName}:
          <span dir="ltr" className="tabular-nums">
            {formatAmount(material.value)}
          </span>
        </span>
      ))}
      {hidden > 0 && (
        <span
          tabIndex={0}
          title={all}
          aria-label={`كل الخامات: ${all}`}
          className="inline-flex cursor-help items-center rounded-md border border-primary/30 bg-primary-soft px-2 py-0.5 text-xs font-semibold text-primary-text tabular-nums"
        >
          +{hidden}
        </span>
      )}
    </div>
  );
}

function ProgressCell({ value }: { value: number }) {
  const width = Math.min(Math.max(value, 0), 100);
  return (
    <div className="flex items-center gap-2">
      <div aria-hidden="true" className="h-1.5 w-20 overflow-hidden rounded-full bg-surface-muted">
        <div className="h-full rounded-full bg-primary" style={{ width: `${width}%` }} />
      </div>
      <span dir="ltr" className="tabular-nums">
        {formatAmount(value)}%
      </span>
    </div>
  );
}

function ProjectsPageContent() {
  const canWrite = useCanWrite();
  const list = useListState(LIST_OPTIONS);
  const filters = columnFilters(list, FILTERS);
  const query = useListProjectsQuery({ ...list.params, ...filters.params });
  const [removeProject] = useRemoveProjectMutation();
  const [dialog, setDialog] = useState<DialogState>(null);
  const [viewing, setViewing] = useState<ViewingState>(null);
  const { header } = filters;

  // Not memoized by hand: the React Compiler does it (the header controls change with the URL).
  const columns: ListColumn<ProjectListItemDto, ProjectSortBy>[] = [
      {
        key: "name",
        header: "اسم المشروع",
        headerControl: header("name"),
        sortKey: "name",
        className: "font-semibold text-foreground",
        cell: (item) => item.name,
      },
      {
        key: "allocatedAmount",
        header: "المخصص",
        headerControl: header("allocatedAmount"),
        sortKey: "allocatedAmount",
        className: "whitespace-nowrap text-foreground",
        cell: (item) => (
          <span dir="ltr" className="tabular-nums">
            {formatAmount(item.allocatedAmount)}
          </span>
        ),
      },
      {
        key: "status",
        header: "موقف المشروع",
        headerControl: header("status"),
        className: "whitespace-nowrap",
        cell: (item) => (
          <Badge variant={PROJECT_STATUS_BADGES[item.status] ?? "neutral"}>
            {PROJECT_STATUS_LABELS[item.status] ?? item.status}
          </Badge>
        ),
      },
      {
        key: "materials",
        header: "الخامات",
        className: "text-muted-foreground",
        cell: (item) => <MaterialChips materials={item.materials} />,
      },
      {
        key: "progressPercent",
        header: "نسبة التنفيذ",
        headerControl: header("progressPercent"),
        sortKey: "progressPercent",
        className: "whitespace-nowrap text-foreground",
        cell: (item) => <ProgressCell value={item.progressPercent} />,
      },
      {
        key: "startDate",
        header: "تاريخ البداية",
        headerControl: header("startDate"),
        sortKey: "startDate",
        className: "whitespace-nowrap text-muted-foreground",
        cell: (item) => (
          <span dir="ltr" className="tabular-nums">
            {formatDateOnly(item.startDate)}
          </span>
        ),
      },
      {
        key: "completionDate",
        header: "تاريخ النهو",
        headerControl: header("completionDate"),
        sortKey: "completionDate",
        className: "whitespace-nowrap text-muted-foreground",
        cell: (item) => (
          <span dir="ltr" className="tabular-nums">
            {formatDateOnly(item.completionDate)}
          </span>
        ),
      },
      {
        key: "attachments",
        header: "مرفقات المشروع",
        className: "py-1.5 whitespace-nowrap",
        cell: (item) => (
          <CategoryAttachmentButtons
            categories={PROJECT_ATTACHMENT_CATEGORIES}
            labels={PROJECT_ATTACHMENT_LABELS}
            counts={item.attachmentCounts}
            itemName={`المشروع ${item.name}`}
            onOpen={(category) => setViewing({ project: item, category })}
          />
        ),
      },
      ...auditColumns<ProjectListItemDto, ProjectSortBy>({ createdAt: "createdAt", updatedAt: "updatedAt" }),
    ];

  return (
    <ListPage
      title="المشاريع"
      list={list}
      query={query}
      columns={columns}
      itemLabel={(item) => item.name}
      minWidthClassName="min-w-[1800px]"
      canWrite={canWrite}
      onAdd={() => setDialog({ mode: "create" })}
      onEdit={(item) => setDialog({ mode: "edit", item })}
      onDelete={(item) => removeProject(item.id)}
    >
      {dialog && (
        <ProjectFormDialog
          key={dialog.mode === "edit" ? dialog.item.id : "create"}
          project={dialog.mode === "edit" ? dialog.item : undefined}
          onClose={() => setDialog(null)}
          onCreated={list.showNewest}
        />
      )}
      {viewing && (
        <ProjectAttachmentsDialog
          project={viewing.project}
          category={viewing.category}
          canWrite={canWrite}
          onClose={() => setViewing(null)}
        />
      )}
    </ListPage>
  );
}

/**
 * المشاريع (/data/projects): column filters and sort, add/edit/delete, الخامات and the attachments per category.
 * The companies have their own page (/data/companies).
 */
export default function ProjectsPage() {
  return (
    <ListSuspense>
      <ProjectsPageContent />
    </ListSuspense>
  );
}
