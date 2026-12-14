"use client";

import { skipToken } from "@reduxjs/toolkit/query";
import { useLabeledList, useOptionList } from "@/components/options/useOptionList";
import { useContractOptionsQuery } from "@/rtk/endpoints/contractApi";
import { useDelegationMetaQuery } from "@/rtk/endpoints/delegationApi";
import { useLookupOptionsQuery } from "@/rtk/endpoints/lookupApi";
import { useMaterialOptionsQuery, useProjectOptionsQuery } from "@/rtk/endpoints/projectApi";
import type { DelegationItem } from "@/types/delegation";

/** The delegation statuses with their labels (from `/api/delegations/meta`). */
export function useDelegationMetaLists() {
  const meta = useDelegationMetaQuery();
  return {
    statuses: useLabeledList(meta.currentData?.statuses, meta.isLoading, meta.isError),
  };
}

/**
 * The dropdown lists of a delegation: projects, the chosen project's contracts (أوامر التوريد), materials (نوع الخامة,
 * the materials table), factories, transport companies and the statuses. `record`: the delegation being edited, so its own names show before the lists load.
 */
export function useDelegationLists(record: DelegationItem | undefined, projectId: string) {
  const contracts = useContractOptionsQuery(projectId ? { projectId } : skipToken, {
    refetchOnMountOrArgChange: true,
  });
  // The edited record's contract belongs to its project only.
  const ownContract = record && record.projectId === projectId;
  return {
    projects: useOptionList(useProjectOptionsQuery(), record?.projectId, record?.projectName),
    contracts: useOptionList(
      { ...contracts, isLoading: contracts.isFetching },
      ownContract ? record.contractId : undefined,
      ownContract ? contractLabel(record) : undefined
    ),
    materials: useOptionList(
      useMaterialOptionsQuery(),
      record?.materialId ?? undefined,
      record?.materialName ?? undefined
    ),
    factories: useOptionList(useLookupOptionsQuery("factories"), record?.factoryId, record?.factoryName),
    transportCompanies: useOptionList(
      useLookupOptionsQuery("transport-companies"),
      record?.transportCompanyId,
      record?.transportCompanyName
    ),
    ...useDelegationMetaLists(),
  };
}

/** A contract as the options name it: "رقم العقد — اسم العقد". */
export function contractLabel(item: Pick<DelegationItem, "contractNumber" | "contractName">) {
  return item.contractName ? `${item.contractNumber} — ${item.contractName}` : item.contractNumber;
}
