import { isAxiosError } from "axios";
import { getApiFailure, getFailureMessage, NO_PERMISSION_MESSAGE } from "@/utils/apiFailure";
import http from "./axios";

/** The pages with رفع ملف / تحميل التيمبليت (`/api/{resource}/import`). */
export type ImportResource = "company-materials" | "contracts" | "statements";

/** One problem in the uploaded file; `row`, `column` and `cell` are null when it isn't in one place. */
export type ImportFileError = {
  sheet: string | null;
  row: number | null;
  column: string | null;
  cell: string | null;
  message: string;
};

export type ImportOutcome =
  | { ok: true; importedCount: number }
  /** Nothing was saved. `errors` may hold only the first ones (`errorCount` = all of them). */
  | { ok: false; message: string; errors: ImportFileError[]; errorCount: number; networkError: boolean };

export const MAX_IMPORT_FILE_MB = 5;

export const importTemplateUrl = (resource: ImportResource) => `${resource}/import/template`;

/** Sends the filled template. The server checks it and adds every record or none. */
export async function importExcelFile(resource: ImportResource, file: File): Promise<ImportOutcome> {
  const data = new FormData();
  data.append("file", file, file.name);
  try {
    const response = await http.post<{ importedCount: number }>(`${resource}/import`, data, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return { ok: true, importedCount: response.data.importedCount };
  } catch (error) {
    const failure = getApiFailure(error);
    const body: unknown = isAxiosError(error) ? error.response?.data : undefined;
    const { importErrors, importErrorCount } = (typeof body === "object" && body !== null ? body : {}) as {
      importErrors?: ImportFileError[];
      importErrorCount?: number;
    };
    const errors = Array.isArray(importErrors) ? importErrors : [];
    return {
      ok: false,
      message: failure.status === 403 ? NO_PERMISSION_MESSAGE : getFailureMessage(failure),
      errors,
      errorCount: importErrorCount ?? errors.length,
      networkError: failure.networkError,
    };
  }
}
