"use client";

import { AttachmentsViewerDialog } from "@/components/attachments/AttachmentsViewerDialog";
import { letterAttachmentsUrl, useGetLetterQuery, useRemoveLetterAttachmentMutation } from "@/rtk/endpoints/letterApi";
import type { LetterItem } from "@/types/letter";
import { letterLabel } from "./labels";

type LetterAttachmentsDialogProps = {
  item: LetterItem;
  canWrite: boolean;
  onClose: () => void;
};

/** A letter's attachments (from GET /api/letters/{id}): عرض / تحميل, and حذف for Admin/Manager. */
export default function LetterAttachmentsDialog({ item, canWrite, onClose }: LetterAttachmentsDialogProps) {
  const { currentData, isFetching, isError, error, refetch } = useGetLetterQuery(item.id);
  const [removeAttachment] = useRemoveLetterAttachmentMutation();

  return (
    <AttachmentsViewerDialog
      title="مرفقات الجواب"
      description={letterLabel(item)}
      attachments={currentData?.attachments}
      isFetching={isFetching}
      isError={isError}
      error={error}
      refetch={refetch}
      baseUrl={letterAttachmentsUrl(item.id)}
      onRemove={canWrite ? (attachment) => removeAttachment({ id: item.id, attachmentId: attachment.id }) : undefined}
      onClose={onClose}
    />
  );
}
