import { toLatinDigits } from "./numbers";

/**
 * Arabic-friendly matching (dropdown and filter searches): no diacritics/tatweel, أإآٱ → ا, ى → ي, ة → ه,
 * Arabic-Indic digits → Latin, case-insensitive, trimmed.
 */
export function normalizeArabic(text: string) {
  return toLatinDigits(text)
    .replace(/[ً-ْٰـ]/g, "")
    .replace(/[آأإٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .toLowerCase()
    .trim();
}
