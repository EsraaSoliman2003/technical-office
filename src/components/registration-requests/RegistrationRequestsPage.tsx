"use client";

import { useState } from "react";
import { ClipboardCheck, Eye, ShieldAlert } from "lucide-react";
import { LtrText } from "@/components/list/cells";
import ListPage, { ListSuspense } from "@/components/list/ListPage";
import type { ListColumn } from "@/components/list/ListTable";
import { SegmentedFilter } from "@/components/list/SegmentedFilter";
import { useListState, type ListStateOptions } from "@/components/list/useListState";
import { Badge, Button, EmptyState } from "@/components/ui";
import { formatDateTime } from "@/lib/formatDate";
import {
  useListRegistrationRequestsQuery,
  useRegistrationRequestCountsQuery,
} from "@/rtk/endpoints/registrationRequestApi";
import { useAppSelector } from "@/rtk/hooks";
import type { RegistrationRequestDto, RegistrationRequestSortBy } from "@/types/registrationRequest";
import { NO_PERMISSION_MESSAGE } from "@/utils/apiFailure";
import { STATUS_LABELS, STATUS_ORDER, STATUS_VARIANTS } from "./labels";
import ReviewDialog from "./ReviewDialog";

const LIST_OPTIONS: ListStateOptions<RegistrationRequestSortBy> = {
  pageSize: 20,
  sortColumns: ["fullName", "createdAt"],
  defaultSortBy: "createdAt",
  defaultSortDir: "desc",
  ascendingFirst: ["fullName"],
  filterValues: { status: STATUS_ORDER },
};

// New requests come from outside this app: always reload when the page opens.
const FRESH = { refetchOnMountOrArgChange: true };

function RegistrationRequestsContent() {
  const list = useListState(LIST_OPTIONS);
  const query = useListRegistrationRequestsQuery({ ...list.params, status: list.filters.status }, FRESH);
  const { data: counts } = useRegistrationRequestCountsQuery(undefined, FRESH);
  const [reviewed, setReviewed] = useState<RegistrationRequestDto | null>(null);

  const statusCounts = { Pending: counts?.pending, Approved: counts?.approved, Rejected: counts?.rejected };

  const columns: ListColumn<RegistrationRequestDto, RegistrationRequestSortBy>[] = [
    {
      key: "fullName",
      header: "الاسم",
      sortKey: "fullName",
      className: "font-semibold text-foreground",
      cell: (item) => item.fullName,
    },
    {
      key: "status",
      header: "الحالة",
      cell: (item) => <Badge variant={STATUS_VARIANTS[item.status]}>{STATUS_LABELS[item.status]}</Badge>,
    },
    {
      key: "actions",
      header: "الإجراءات",
      cell: (item) => {
        const pending = item.status === "Pending";
        const Icon = pending ? ClipboardCheck : Eye;
        const label = pending ? "مراجعة" : "عرض";
        return (
          <Button
            size="sm"
            variant={pending ? "primary" : "secondary"}
            onClick={() => setReviewed(item)}
            aria-label={`${label} طلب ${item.fullName}`}
          >
            <Icon size={14} aria-hidden="true" />
            {label}
          </Button>
        );
      },
    },
    { key: "jobTitle", header: "الوظيفة", cell: (item) => item.jobTitle || "—" },
    { key: "email", header: "البريد الإلكتروني", cell: (item) => <LtrText value={item.email} /> },
    { key: "mobile", header: "الموبايل", className: "tabular-nums", cell: (item) => <LtrText value={item.mobile} /> },
    {
      key: "createdAt",
      header: "تاريخ الطلب",
      sortKey: "createdAt",
      className: "whitespace-nowrap text-muted-foreground tabular-nums",
      cell: (item) => <LtrText value={formatDateTime(item.createdAt)} />,
    },
  ];

  return (
    <ListPage
      title="طلبات التسجيل"
      list={list}
      query={query}
      columns={columns}
      itemLabel={(item) => item.fullName}
      canWrite={false}
      countLabel="عدد الطلبات"
      minWidthClassName="min-w-[820px]"
      searchPlaceholder="بحث بالاسم أو البريد أو الموبايل أو الوظيفة..."
      topBar={
        <SegmentedFilter
          label="تصفية حسب حالة الطلب"
          value={list.filters.status}
          onChange={(value) => list.setFilter("status", value)}
          items={[
            { value: null, label: "الكل", count: counts?.total },
            ...STATUS_ORDER.map((status) => ({
              value: status,
              label: STATUS_LABELS[status],
              count: statusCounts[status],
            })),
          ]}
        />
      }
    >
      {reviewed && <ReviewDialog key={reviewed.id} item={reviewed} onClose={() => setReviewed(null)} />}
    </ListPage>
  );
}

/** طلبات التسجيل (/registration-requests): Admin only (the API enforces it too). */
export default function RegistrationRequestsPage() {
  const role = useAppSelector((state) => state.auth.role);
  if (role !== "Admin") return <EmptyState icon={ShieldAlert} title={NO_PERMISSION_MESSAGE} />;
  return (
    <ListSuspense>
      <RegistrationRequestsContent />
    </ListSuspense>
  );
}
