import { formatDateOnly } from "@/lib/numbers";
import type { MinuteItem } from "@/types/minute";

/** Name of a minute in aria-labels and confirmations: "محضر 2024/02/11 - مدينة العدالة". */
export function minuteLabel(item: Pick<MinuteItem, "date" | "projectName">) {
  return `محضر ${formatDateOnly(item.date)} - ${item.projectName}`;
}

/** Today as a date input's "yyyy-MM-dd" (local date, no timezone shift). */
export function todayText() {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
