/**
 * The order a contract's statements are added in, like the server (`StatementInstallmentOrder`, which decides on save):
 * جاري 1 → … → جاري 5 → ختامي, each once and only after the one before it. أول ختامي can be chosen directly, but only as
 * the contract's single statement.
 */
const SEQUENCE = ["Current1", "Current2", "Current3", "Current4", "Current5", "Final"];
const FIRST_FINAL = "FirstFinal";

export const FIRST_FINAL_RECORDED_MESSAGE = "العقد مسجل عليه مستخلص «أول ختامي»، ولا يمكن إضافة أي مستخلص آخر معه";

const previousOf = (installment: string): string | undefined => SEQUENCE[SEQUENCE.indexOf(installment) - 1];

/** The first دفعة of the sequence that can be added now; null when nothing can be. */
export function nextInstallment(recorded: string[]): string | null {
  if (recorded.includes(FIRST_FINAL)) return null;
  return (
    SEQUENCE.find((item) => {
      const previous = previousOf(item);
      return !recorded.includes(item) && (previous === undefined || recorded.includes(previous));
    }) ?? null
  );
}

/** Why no statement can be added to the contract any more, or undefined. */
export function noMoreStatementsMessage(recorded: string[]) {
  if (recorded.includes(FIRST_FINAL)) return FIRST_FINAL_RECORDED_MESSAGE;
  return nextInstallment(recorded) === null ? "تم تسجيل كل دفعات العقد حتى «ختامي»" : undefined;
}

/**
 * Why `chosen` can't be saved next to the contract's `others`, or undefined. `changedFrom`: an edited statement's saved
 * دفعة on the same contract (keeping it is always allowed).
 */
export function installmentOrderMessage(
  chosen: string,
  others: string[],
  nameOf: (installment: string) => string,
  changedFrom?: string
) {
  if (!chosen || chosen === changedFrom) return undefined;
  if (others.includes(FIRST_FINAL)) return FIRST_FINAL_RECORDED_MESSAGE;
  if (chosen === FIRST_FINAL) {
    return others.length > 0
      ? "لا يمكن اختيار «أول ختامي» لأن العقد مسجل عليه مستخلصات أخرى، ويجب أن يكون المستخلص الوحيد في العقد"
      : undefined;
  }
  if (others.includes(chosen)) {
    const next = nextInstallment(others);
    return `«${nameOf(chosen)}» مسجلة من قبل في هذا العقد${next ? `، الدفعة المطلوبة: «${nameOf(next)}»` : ""}`;
  }
  const previous = previousOf(chosen);
  if (previous && !others.includes(previous)) return `يجب تسجيل «${nameOf(previous)}» أولاً قبل «${nameOf(chosen)}»`;
  const following = changedFrom && !others.includes(changedFrom) && others.find((item) => previousOf(item) === changedFrom);
  return following ? `لا يمكن تغيير «${nameOf(changedFrom)}» لأن «${nameOf(following)}» مسجلة بعدها` : undefined;
}
