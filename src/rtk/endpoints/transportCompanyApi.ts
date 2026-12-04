import type { PagedResult } from "@/types/paged";
import type {
  SaveTransportCompanyRequest,
  TransportCompanyDto,
  TransportCompanyListParams,
} from "@/types/transportCompany";
import { api } from "../api";
import { cleanParams } from "../queryParams";
import { lookupChangedTag } from "./lookupApi";

const RESOURCE = "transport-companies";
// The same tags as the generic lookup endpoints use for this resource, so the transport-company dropdowns elsewhere
// (`useLookupOptionsQuery("transport-companies")`) and the names in other lists refresh after a save.
const listTag = { type: "Lookup" as const, id: `${RESOURCE}:LIST` };
const itemTag = (id: string) => ({ type: "Lookup" as const, id: `${RESOURCE}:${id}` });
const changedTag = lookupChangedTag(RESOURCE);
/** Rows show the material name: refetch when a material is renamed or deleted. */
const materialChangedTag = lookupChangedTag("materials");

/** شركات النقل (`/api/transport-companies`) with نوع الخامة. */
export const transportCompanyApi = api.enhanceEndpoints({ addTagTypes: ["Lookup"] }).injectEndpoints({
  endpoints: (build) => ({
    listTransportCompanies: build.query<PagedResult<TransportCompanyDto>, TransportCompanyListParams>({
      query: (params) => ({ url: RESOURCE, params: cleanParams(params) }),
      providesTags: (result) => [
        listTag,
        materialChangedTag,
        ...(result?.items ?? []).map((item) => itemTag(item.id)),
      ],
    }),

    createTransportCompany: build.mutation<TransportCompanyDto, SaveTransportCompanyRequest>({
      query: (body) => ({ url: RESOURCE, method: "POST", data: body }),
      invalidatesTags: (_result, error) => (error ? [] : [listTag]),
    }),

    updateTransportCompany: build.mutation<TransportCompanyDto, { id: string; body: SaveTransportCompanyRequest }>({
      query: ({ id, body }) => ({ url: `${RESOURCE}/${id}`, method: "PUT", data: body }),
      invalidatesTags: (_result, error, { id }) => (error ? [] : [listTag, itemTag(id), changedTag]),
    }),

    removeTransportCompany: build.mutation<void, string>({
      query: (id) => ({ url: `${RESOURCE}/${id}`, method: "DELETE" }),
      invalidatesTags: (_result, error, id) => (error ? [] : [listTag, itemTag(id), changedTag]),
    }),
  }),
});

export const {
  useListTransportCompaniesQuery,
  useCreateTransportCompanyMutation,
  useUpdateTransportCompanyMutation,
  useRemoveTransportCompanyMutation,
} = transportCompanyApi;
