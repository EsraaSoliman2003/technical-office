"use client";

import { useRef, useState } from "react";
import { AlertTriangle, FileSpreadsheet } from "lucide-react";
import { toast } from "sonner";
import { Button, Modal } from "@/components/ui";
import { importExcelFile, MAX_IMPORT_FILE_MB, type ImportOutcome, type ImportResource } from "@/lib/excelImport";

type ExcelImportDialogProps = {
  resource: ImportResource;
  title: string;
  onChanged: (imported: boolean) => void;
  onClose: () => void;
};

type Failure = Extract<ImportOutcome, { ok: false }>;

/**
 * Uploads a filled template. The server saves every record or none, so after an error the user fixes the file and
 * chooses it again; each error shows its sheet, row and column. Mount it only while open.
 */
export default function ExcelImportDialog({ resource, title, onChanged, onClose }: ExcelImportDialogProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [uploading, setUploading] = useState(false);

  const choose = (chosen: File | undefined) => {
    if (!chosen) return;
    setFailure(null);
    const problem = !chosen.name.toLowerCase().endsWith(".xlsx")
      ? "اختر ملف Excel بصيغة xlsx (التيمبليت الخاص بهذه الصفحة)"
      : chosen.size > MAX_IMPORT_FILE_MB * 1024 * 1024
        ? `حجم الملف يجب ألا يزيد عن ${MAX_IMPORT_FILE_MB} ميجابايت`
        : null;
    setFileError(problem);
    setFile(problem ? null : chosen);
  };

  const upload = async () => {
    if (!file || uploading) return;
    setUploading(true);
    setFailure(null);
    const outcome = await importExcelFile(resource, file);
    setUploading(false);

    if (outcome.ok) {
      toast.success(`تم استيراد البيانات بنجاح (عدد السجلات: ${outcome.importedCount})`);
      onChanged(true);
      onClose();
      return;
    }
    setFailure(outcome);
    // A file edited after it was chosen can't be sent again by the browser: it must be chosen again.
    setFile(null);
    if (outcome.networkError) onChanged(false);
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={`رفع ملف ${title}`}
      size="lg"
      preventClose={uploading}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={uploading}>
            إغلاق
          </Button>
          <Button onClick={upload} loading={uploading} disabled={!file}>
            رفع وحفظ البيانات
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">
          حمّل التيمبليت واكتب البيانات فيه ثم ارفعه هنا. يتم التحقق من الملف بالكامل أولًا، وإذا وُجد أي خطأ لا يتم حفظ أي
          صف. البيانات الموجودة لا تتغير.
        </p>

        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-dashed border-border p-4">
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx"
            className="hidden"
            aria-label="ملف Excel"
            onChange={(event) => {
              choose(event.target.files?.[0]);
              event.target.value = ""; // the same (corrected) file can be chosen again
            }}
          />
          <Button variant="secondary" data-autofocus disabled={uploading} onClick={() => inputRef.current?.click()}>
            <FileSpreadsheet size={18} aria-hidden="true" />
            اختيار ملف
          </Button>
          <span className="min-w-0 text-sm break-all">{file ? <bdi>{file.name}</bdi> : "لم يتم اختيار ملف"}</span>
        </div>
        {fileError && (
          <p role="alert" className="text-sm text-danger">
            {fileError}
          </p>
        )}

        {failure && <ImportErrors failure={failure} />}
      </div>
    </Modal>
  );
}

function ImportErrors({ failure }: { failure: Failure }) {
  const { errors, errorCount } = failure;
  return (
    <div className="space-y-3">
      <div
        role="alert"
        className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger-soft px-3 py-2.5 text-sm text-danger"
      >
        <AlertTriangle size={18} aria-hidden="true" className="mt-0.5 shrink-0" />
        <p>
          {failure.message}
          {failure.networkError && ". راجع القائمة قبل رفع الملف مرة أخرى حتى لا تتكرر البيانات."}
          {errors.length > 0 && ". صحح الملف ثم اختره مرة أخرى."}
          {errorCount > errors.length && ` (المعروض أول ${errors.length} خطأ)`}
        </p>
      </div>

      {errors.length > 0 && (
        <div tabIndex={0} role="region" aria-label="أخطاء الملف" className="max-h-80 overflow-auto rounded-lg border border-border">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="sticky top-0 bg-surface-muted text-start">
              <tr>
                {["الورقة", "الصف", "الخانة", "الخطأ"].map((header) => (
                  <th key={header} scope="col" className="px-3 py-2 text-start font-semibold whitespace-nowrap">
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {errors.map((error, index) => (
                <tr key={index} className="border-t border-border align-top">
                  <td className="px-3 py-2 whitespace-nowrap">{error.sheet ?? "—"}</td>
                  <td className="px-3 py-2 tabular-nums">{error.row ?? "—"}</td>
                  <td className="px-3 py-2">
                    {error.column ?? (error.cell ? null : "—")}{" "}
                    {error.cell && <bdi className="text-muted-foreground">({error.cell})</bdi>}
                  </td>
                  <td className="px-3 py-2">{error.message}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
