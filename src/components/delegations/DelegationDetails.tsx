"use client";

import { FormSection } from "@/components/form/FormSection";
import { DateOnlyText, LtrText, QuantityText } from "@/components/list/cells";
import { useGetDelegationQuery } from "@/rtk/endpoints/delegationApi";
import { useDelegationMetaLists } from "./useDelegationLists";

export function DelegationDetails({ id }: { id: string }) {
  const { currentData: delegation, isError } = useGetDelegationQuery(id);
  const { statuses, materialTypes } = useDelegationMetaLists();

  return (
    <FormSection title="بيانات التفويض">
      {delegation ? (
        <dl className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-surface-muted/50 p-4 sm:grid-cols-2">
          {[
            ["رقم التفويض", <LtrText key="number" value={delegation.delegationNumber} />],
            ["تاريخ التفويض", <DateOnlyText key="date" value={delegation.delegationDate} />],
            ["اسم المشروع", delegation.projectName],
            ["كود المشروع", <LtrText key="code" value={delegation.projectCode} />],
            ["المنطقة أو القطاع", delegation.projectItem],
            ["رقم أمر التوريد", <LtrText key="contract" value={delegation.contractNumber} />],
            ["نوع الخامة", materialTypes.nameOf(delegation.materialType)],
            ["موقف التفويض", statuses.nameOf(delegation.status) ?? delegation.status],
            ["المصنع", delegation.factoryName],
            ["شركة النقل", delegation.transportCompanyName],
            ["كمية التفويض", <QuantityText key="quantity" value={delegation.quantity} />],
            ["المنصرف من التصديق", <QuantityText key="issued" value={delegation.issuedQuantity} />],
            ["الكمية المتبقية", <QuantityText key="remaining" value={delegation.remainingQuantity} />],
            ["الوحدة الفرعية", delegation.subUnit],
          ].map(([label, value]) => (
            <div key={String(label)} className="space-y-1">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="break-words text-sm font-medium text-foreground">{value || "—"}</dd>
            </div>
          ))}
        </dl>
      ) : isError ? (
        <p role="alert" className="text-sm text-danger">تعذر تحميل بيانات التفويض</p>
      ) : (
        <p role="status" className="text-sm text-muted-foreground">جاري تحميل بيانات التفويض…</p>
      )}
    </FormSection>
  );
}
