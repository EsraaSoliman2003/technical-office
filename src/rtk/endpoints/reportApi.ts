import type { ContractReport, ProjectReport, ReportParams } from "@/types/report";
import { api } from "../api";
import { cleanParams } from "../queryParams";
import { companyListTag } from "./companyApi";
import { contractListTag } from "./contractApi";
import { lookupChangedTag } from "./lookupApi";
import { projectListTag } from "./projectApi";

/** تقارير العقود / تقارير المشاريع: refetched when a contract, statement, project or delivery changes. */
export const reportApi = api
  .enhanceEndpoints({ addTagTypes: ["Contract", "Project", "Company", "Lookup", "MaterialDelivery"] })
  .injectEndpoints({
    endpoints: (build) => ({
      contractReport: build.query<ContractReport, ReportParams>({
        query: (params) => ({ url: "contracts/report", params: cleanParams(params) }),
        providesTags: [contractListTag, projectListTag, companyListTag],
      }),
      projectReport: build.query<ProjectReport, ReportParams>({
        query: (params) => ({ url: "projects/report", params: cleanParams(params) }),
        providesTags: [
          projectListTag,
          contractListTag,
          companyListTag,
          lookupChangedTag("materials"),
          { type: "MaterialDelivery", id: "LIST" },
        ],
      }),
    }),
  });

export const { useContractReportQuery, useProjectReportQuery } = reportApi;
