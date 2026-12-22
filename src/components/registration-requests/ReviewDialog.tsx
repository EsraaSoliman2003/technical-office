"use client";

import { useRef, useState, type ReactNode } from "react";
import { Check, X } from "lucide-react";
import { toast } from "sonner";
import { useListFallbackFocus } from "@/components/list/ListPage";
import { Badge, Button, Modal, Textarea } from "@/components/ui";
import { formatDateTime } from "@/lib/formatDate";
import {
  useApproveRegistrationRequestMutation,
  useRejectRegistrationRequestMutation,
} from "@/rtk/endpoints/registrationRequestApi";
import type { UserRole } from "@/types/auth";
import type { RegistrationRequestDto } from "@/types/registrationRequest";
import { getFailureMessage, isApiFailure } from "@/utils/apiFailure";
import { ROLE_OPTIONS, STATUS_LABELS, STATUS_VARIANTS } from "./labels";

const REASON_MAX = 500;

function Detail({ label, children, ltr = false }: { label: string; children: ReactNode; ltr?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-sm font-semibold break-words text-foreground">
        {ltr ? <span dir="ltr">{children}</span> : children}
      </dd>
    </div>
  );
}

type ReviewDialogProps = { item: RegistrationRequestDto; onClose: () => void };

/** One request's details; while it is pending: approve (with a role) or reject (with an optional reason). */
export default function ReviewDialog({ item, onClose }: ReviewDialogProps) {
  const fallbackFocusRef = useListFallbackFocus();
  const [approve, approval] = useApproveRegistrationRequestMutation();
  const [reject, rejection] = useRejectRegistrationRequestMutation();
  const [role, setRole] = useState<UserRole>("Employee");
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const busyRef = useRef(false); // prevents a double submit before re-render
  const busy = approval.isLoading || rejection.isLoading;
  const pending = item.status === "Pending";
  const reasonTooLong = reason.trim().length > REASON_MAX;

  const run = async (action: () => PromiseLike<{ error?: unknown }>, successMessage: string) => {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      const { error } = await action();
      if (error) {
        const failure = isApiFailure(error) ? error : undefined;
        toast.error(getFailureMessage(failure));
        // Reviewed by someone else, or the email got an account: the list is refreshing.
        if (failure?.status === 409) onClose();
        return;
      }
      toast.success(successMessage);
      onClose();
    } finally {
      busyRef.current = false;
    }
  };

  const confirmApprove = () =>
    run(() => approve({ id: item.id, role }), "تمت الموافقة على الطلب وإنشاء الحساب");
  const confirmReject = () => run(() => reject({ id: item.id, reason: reason.trim() || null }), "تم رفض الطلب");

  let footer = (
    <Button variant="secondary" onClick={onClose}>
      إغلاق
    </Button>
  );
  if (pending && rejecting) {
    footer = (
      <>
        <Button key="back" variant="secondary" onClick={() => setRejecting(false)} disabled={busy}>
          رجوع
        </Button>
        <Button key="confirm-reject" variant="danger" onClick={confirmReject} loading={busy} disabled={reasonTooLong}>
          تأكيد الرفض
        </Button>
      </>
    );
  } else if (pending) {
    footer = (
      <>
        <Button variant="secondary" onClick={() => setRejecting(true)} disabled={busy} className="text-danger">
          <X size={18} aria-hidden="true" />
          رفض
        </Button>
        <Button onClick={confirmApprove} loading={busy}>
          {!busy && <Check size={18} aria-hidden="true" />}
          موافقة
        </Button>
      </>
    );
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={pending ? "مراجعة طلب التسجيل" : "تفاصيل طلب التسجيل"}
      preventClose={busy}
      fallbackFocusRef={fallbackFocusRef}
      footer={footer}
    >
      <div className="space-y-5">
        <Badge variant={STATUS_VARIANTS[item.status]}>{STATUS_LABELS[item.status]}</Badge>

        <dl className="grid gap-4 sm:grid-cols-2">
          <Detail label="الاسم بالكامل">{item.fullName}</Detail>
          <Detail label="الوظيفة">{item.jobTitle || "—"}</Detail>
          <Detail label="البريد الإلكتروني" ltr>
            {item.email}
          </Detail>
          <Detail label="رقم الموبايل" ltr>
            {item.mobile}
          </Detail>
          <Detail label="تاريخ الطلب" ltr>
            {formatDateTime(item.createdAt)}
          </Detail>
          {!pending && (
            <>
              <Detail label="تاريخ المراجعة" ltr>
                {formatDateTime(item.reviewedAt)}
              </Detail>
              <Detail label="تمت المراجعة بواسطة">{item.reviewedByName || "—"}</Detail>
            </>
          )}
          {item.rejectionReason && <Detail label="سبب الرفض">{item.rejectionReason}</Detail>}
        </dl>

        {pending && !rejecting && (
          <fieldset disabled={busy} className="border-t border-border pt-4">
            <legend className="float-start mb-2 text-sm font-semibold text-foreground">صلاحية الحساب عند الموافقة</legend>
            <div className="clear-both space-y-2">
              {ROLE_OPTIONS.map((option) => (
                <label
                  key={option.value}
                  className="flex cursor-pointer items-start gap-3 rounded-lg border border-border px-3 py-2 has-[:checked]:border-primary has-[:checked]:bg-primary-soft"
                >
                  <input
                    type="radio"
                    name="role"
                    value={option.value}
                    checked={role === option.value}
                    onChange={() => setRole(option.value)}
                    className="mt-1 accent-primary"
                  />
                  <span>
                    <span className="block text-sm font-semibold text-foreground">{option.label}</span>
                    <span className="block text-xs text-muted-foreground">{option.hint}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {pending && rejecting && (
          <Textarea
            label="سبب الرفض (اختياري، يظهر لصاحب الطلب)"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            readOnly={busy}
            autoFocus
            length={reason.trim().length}
            maxChars={REASON_MAX}
            error={reasonTooLong ? `سبب الرفض يجب ألا يزيد عن ${REASON_MAX} حرف` : undefined}
          />
        )}
      </div>
    </Modal>
  );
}
