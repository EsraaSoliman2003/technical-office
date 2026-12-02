import type { OptionList } from "@/components/options/useOptionList";
import { formatDateOnly } from "@/lib/numbers";
import type { LetterDirection, LetterItem } from "@/types/letter";

export const LETTER_DIRECTIONS: readonly LetterDirection[] = ["Outgoing", "Incoming"];

export const LETTER_DIRECTION_LABELS: Record<LetterDirection, string> = {
  Outgoing: "صادر",
  Incoming: "وارد",
};

const isLetterDirection = (value: string | null | undefined): value is LetterDirection =>
  value === "Outgoing" || value === "Incoming";

/** صادر / وارد as an option list (the dialog's select, the column's checklist). */
export const LETTER_DIRECTION_LIST: OptionList = {
  options: LETTER_DIRECTIONS.map((direction) => ({ value: direction, label: LETTER_DIRECTION_LABELS[direction] })),
  ids: [...LETTER_DIRECTIONS],
  loading: false,
  loadError: false,
  nameOf: (value) => (isLetterDirection(value) ? LETTER_DIRECTION_LABELS[value] : undefined),
};

/** Name of a letter in aria-labels and confirmations: "الجواب رقم 123 - مشروع" or "الجواب بتاريخ 2024/02/11 - مشروع". */
export function letterLabel(item: Pick<LetterItem, "letterNumber" | "date" | "projectName">) {
  const which = item.letterNumber ? `رقم ${item.letterNumber}` : `بتاريخ ${formatDateOnly(item.date)}`;
  return `الجواب ${which} - ${item.projectName}`;
}
