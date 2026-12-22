"use client";

import { useLabeledList, useOptionList } from "@/components/options/useOptionList";
import { useCompanyOptionsQuery } from "@/rtk/endpoints/companyApi";
import { useContractMetaQuery } from "@/rtk/endpoints/contractApi";
import { useProjectOptionsQuery } from "@/rtk/endpoints/projectApi";
import type { ContractItem } from "@/types/contract";

/** Project and company options and the document-type, stage and status lists from contract metadata. */
export function useContractLists(record?: ContractItem) {
  const meta = useContractMetaQuery();
  return {
    projects: useOptionList(useProjectOptionsQuery(), record?.projectId, record?.projectName),
    companies: useOptionList(useCompanyOptionsQuery(), record?.companyId, record?.companyName),
    documentTypes: useLabeledList(meta.currentData?.documentTypes, meta.isLoading, meta.isError),
    stages: useLabeledList(meta.currentData?.stages, meta.isLoading, meta.isError),
    statuses: useLabeledList(meta.currentData?.statuses, meta.isLoading, meta.isError),
    /** Which stages can be chosen, and the statuses of each (undefined until loaded). */
    stageStatuses: meta.currentData?.stageStatuses,
    advanceStatuses: useLabeledList(meta.currentData?.advanceStatuses, meta.isLoading, meta.isError),
  };
}
