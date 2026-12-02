"use client";

import { useOptionList } from "@/components/options/useOptionList";
import { useLookupOptionsQuery } from "@/rtk/endpoints/lookupApi";
import { useProjectOptionsQuery } from "@/rtk/endpoints/projectApi";
import type { LetterItem } from "@/types/letter";

/**
 * The dropdown lists of a letter (`/api/{…}/options`): projects, agencies (الجهة) and sectors (من / الى, one
 * request). `record`: the letter being edited, so its own names show even before the lists load.
 */
export function useLetterLists(record?: LetterItem) {
  const sectors = useLookupOptionsQuery("sectors");
  return {
    projects: useOptionList(useProjectOptionsQuery(), record?.projectId, record?.projectName),
    agencies: useOptionList(useLookupOptionsQuery("agencies"), record?.agencyId, record?.agencyName),
    fromSectors: useOptionList(sectors, record?.fromSectorId, record?.fromSectorName),
    toSectors: useOptionList(sectors, record?.toSectorId, record?.toSectorName),
  };
}
