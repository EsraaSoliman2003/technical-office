import type { BadgeVariant } from "@/components/ui";
import type { UserRole } from "@/types/auth";
import type { RegistrationStatus } from "@/types/registrationRequest";

export const STATUS_ORDER: readonly RegistrationStatus[] = ["Pending", "Approved", "Rejected"];

export const STATUS_LABELS: Record<RegistrationStatus, string> = {
  Pending: "قيد المراجعة",
  Approved: "تمت الموافقة",
  Rejected: "مرفوض",
};

export const STATUS_VARIANTS: Record<RegistrationStatus, BadgeVariant> = {
  Pending: "accent",
  Approved: "success",
  Rejected: "danger",
};

/** What each role can do, for the approval choice. */
export const ROLE_OPTIONS: readonly { value: UserRole; label: string; hint: string }[] = [
  { value: "Employee", label: "موظف", hint: "عرض البيانات فقط" },
  { value: "Manager", label: "مدير", hint: "عرض وإضافة وتعديل وحذف البيانات" },
  { value: "Admin", label: "مدير النظام", hint: "كل الصلاحيات بما فيها مراجعة طلبات التسجيل" },
];
