"use client";

import { useState } from "react";
import { FileDown, FileUp } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui";
import { fetchAttachmentBlob } from "@/lib/attachmentTransfer";
import { importTemplateUrl, type ImportResource } from "@/lib/excelImport";
import { saveBlob } from "@/lib/saveBlob";
import { getFailureMessage, isApiFailure, NO_PERMISSION_MESSAGE } from "@/utils/apiFailure";
import ExcelImportDialog from "./ExcelImportDialog";

type ExcelImportActionsProps = {
  resource: ImportResource;
  /** The page's title: the template is saved as "تيمبليت {title}.xlsx". */
  title: string;
  /** Refreshes the page's data; `imported` is false when the connection dropped and the result is unknown. */
  onChanged: (imported: boolean) => void;
};

/** رفع ملف + تحميل التيمبليت, side by side in a page's header (only for users who can add). */
export default function ExcelImportActions({ resource, title, onChanged }: ExcelImportActionsProps) {
  const [open, setOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const downloadTemplate = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      saveBlob(await fetchAttachmentBlob(importTemplateUrl(resource)), `تيمبليت ${title}.xlsx`);
    } catch (error) {
      const failure = isApiFailure(error) ? error : undefined;
      toast.error(failure?.status === 403 ? NO_PERMISSION_MESSAGE : getFailureMessage(failure));
    } finally {
      setDownloading(false);
    }
  };

  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        <FileUp size={18} aria-hidden="true" />
        رفع ملف
      </Button>
      <Button variant="secondary" onClick={downloadTemplate} loading={downloading}>
        {!downloading && <FileDown size={18} aria-hidden="true" />}
        تحميل التيمبليت
      </Button>
      {open && (
        <ExcelImportDialog resource={resource} title={title} onChanged={onChanged} onClose={() => setOpen(false)} />
      )}
    </>
  );
}
