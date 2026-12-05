"use client";

import { useLabeledList, useOptionList } from "@/components/options/useOptionList";
import { useCompanyMaterialMetaQuery } from "@/rtk/endpoints/companyMaterialApi";
import { useLookupOptionsQuery } from "@/rtk/endpoints/lookupApi";
import type { CementType, CompanyMaterialKind } from "@/types/companyMaterial";

type SavedDetails = {
  materialId: string;
  ironDiameter: number | null;
  ironPackageQuantity: number | null;
  cementType: CementType | null;
  cementStationId: string | null;
  cementStationName: string | null;
  cementSource?: string | null;
};

export function useMaterialDetailsOptions(materialId: string, cementType: CementType | "", saved?: SavedDetails) {
  const meta = useCompanyMaterialMetaQuery();
  const kindOf = (id: string): CompanyMaterialKind | undefined => {
    const fromCatalog = meta.currentData?.materialKinds.find((material) => material.materialId === id)?.kind;
    if (fromCatalog || saved?.materialId !== id) return fromCatalog;
    if (saved.ironDiameter != null || saved.ironPackageQuantity != null) return "Iron";
    if (saved.cementType || saved.cementSource || saved.cementStationId) return "Cement";
  };
  const kind = kindOf(materialId);
  const cementStations = useOptionList(
    useLookupOptionsQuery("cement-stations", { skip: kind !== "Cement" || cementType !== "Bulk" }),
    saved?.cementStationId,
    saved?.cementStationName
  );
  const ironDiameters = useLabeledList(
    meta.currentData?.ironDiameters.map((diameter) => ({ value: String(diameter), label: String(diameter) })),
    meta.isLoading,
    meta.isError
  );
  const cementTypes = useLabeledList(meta.currentData?.cementTypes, meta.isLoading, meta.isError);
  const cementSources = useLabeledList(meta.currentData?.cementSources, meta.isLoading, meta.isError);
  return { kindOf, kind, ironDiameters, cementTypes, cementStations, cementSources };
}
