"use client";

import { useLabeledList, useOptionList } from "@/components/options/useOptionList";
import { useCompanyOptionsQuery } from "@/rtk/endpoints/companyApi";
import { useContractMetaQuery } from "@/rtk/endpoints/contractApi";
import { useProjectOptionsQuery } from "@/rtk/endpoints/projectApi";
import type { ContractItem } from "@/types/contract";

/** Project and company options and the stage and status lists from contract metadata. */
export function useContractLists(record?: ContractItem) {
  const meta = useContractMetaQuery();
  return {
    projects: useOptionList(useProjectOptionsQuery(), record?.projectId, record?.projectName),
    companies: useOptionList(useCompanyOptionsQuery(), record?.companyId, record?.companyName),
    stages: useLabeledList(meta.currentData?.stages, meta.isLoading, meta.isError),
    statuses: useLabeledList(meta.currentData?.statuses, meta.isLoading, meta.isError),
    advanceStatuses: useLabeledList(meta.currentData?.advanceStatuses, meta.isLoading, meta.isError),
  };
}
