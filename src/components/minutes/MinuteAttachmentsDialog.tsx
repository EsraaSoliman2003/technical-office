"use client";

import { AttachmentsViewerDialog } from "@/components/attachments/AttachmentsViewerDialog";
import { minuteAttachmentsUrl, useGetMinuteQuery, useRemoveMinuteAttachmentMutation } from "@/rtk/endpoints/minuteApi";
import type { MinuteItem } from "@/types/minute";
import { minuteLabel } from "./labels";

type MinuteAttachmentsDialogProps = {
  item: MinuteItem;
  canWrite: boolean;
  onClose: () => void;
};

/** A minute's attachments (from GET /api/minutes/{id}): عرض / تحميل, and حذف for Admin/Manager. */
export default function MinuteAttachmentsDialog({ item, canWrite, onClose }: MinuteAttachmentsDialogProps) {
  const { currentData, isFetching, isError, error, refetch } = useGetMinuteQuery(item.id);
  const [removeAttachment] = useRemoveMinuteAttachmentMutation();

  return (
    <AttachmentsViewerDialog
      title="مرفقات المحضر"
      description={minuteLabel(item)}
      attachments={currentData?.attachments}
      isFetching={isFetching}
      isError={isError}
      error={error}
      refetch={refetch}
      baseUrl={minuteAttachmentsUrl(item.id)}
      onRemove={canWrite ? (attachment) => removeAttachment({ id: item.id, attachmentId: attachment.id }) : undefined}
      onClose={onClose}
    />
  );
}
