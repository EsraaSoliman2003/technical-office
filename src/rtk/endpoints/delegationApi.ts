import type { NamedOption } from "@/types/options";
import type {
  DelegationExportParams,
  DelegationItem,
  DelegationListParams,
  DelegationMeta,
  DelegationPage,
  SaveDelegationRequest,
} from "@/types/delegation";
import { api } from "../api";
import { cleanParams } from "../queryParams";
import { lookupChangedTag } from "./lookupApi";
import { projectListTag } from "./projectApi";

const RESOURCE = "delegations";
const listTag = { type: "Delegation" as const, id: "LIST" };
const itemTag = (id: string) => ({ type: "Delegation" as const, id });
/** Rows show project, contract, material, factory and transport company names: refetch when one of those changes. */
const nameTags = [
  projectListTag,
  { type: "Contract" as const, id: "LIST" },
  { type: "CompanyMaterial" as const, id: "LIST" },
  lookupChangedTag("factories"),
  lookupChangedTag("transport-companies"),
  lookupChangedTag("materials"),
];

/** تفاويض (`/api/delegations`): list with the total quantity, export, meta, CRUD. */
export const delegationApi = api
  .enhanceEndpoints({ addTagTypes: ["Delegation", "Project", "Contract", "Lookup", "CompanyMaterial"] })
  .injectEndpoints({
    endpoints: (build) => ({
      listDelegations: build.query<DelegationPage, DelegationListParams>({
        query: (params) => ({ url: RESOURCE, params: cleanParams(params) }),
        providesTags: (result) => [listTag, ...nameTags, ...(result?.items ?? []).map((item) => itemTag(item.id))],
      }),

      getDelegation: build.query<DelegationItem, string>({
        query: (id) => ({ url: `${RESOURCE}/${id}` }),
        providesTags: (_result, _error, id) => [itemTag(id), ...nameTags],
      }),

      /** All rows for the current filters and sort (max 5000, else 400). Fetch it unsubscribed. */
      exportDelegations: build.query<DelegationItem[], DelegationExportParams>({
        query: (params) => ({ url: `${RESOURCE}/export`, params: cleanParams(params) }),
        keepUnusedDataFor: 0,
      }),

      /** The statuses (موقف التفويض) with their Arabic labels, in order. */
      delegationMeta: build.query<DelegationMeta, void>({
        query: () => ({ url: `${RESOURCE}/meta` }),
        keepUnusedDataFor: 3600,
      }),

      /** `{ id, name }` of one project's delegations (name = "رقم التفويض — رقم أمر التوريد"). */
      delegationOptions: build.query<NamedOption[], string>({
        query: (projectId) => ({ url: `${RESOURCE}/options`, params: { projectId } }),
        providesTags: [listTag],
      }),

      createDelegation: build.mutation<DelegationItem, SaveDelegationRequest>({
        query: (body) => ({ url: RESOURCE, method: "POST", data: body }),
        invalidatesTags: (_result, error) => (error ? [] : [listTag]),
      }),

      updateDelegation: build.mutation<DelegationItem, { id: string; body: SaveDelegationRequest }>({
        query: ({ id, body }) => ({ url: `${RESOURCE}/${id}`, method: "PUT", data: body }),
        invalidatesTags: (_result, error, { id }) => (error ? [] : [listTag, itemTag(id)]),
      }),

      removeDelegation: build.mutation<void, string>({
        query: (id) => ({ url: `${RESOURCE}/${id}`, method: "DELETE" }),
        invalidatesTags: (_result, error, id) => (error ? [] : [listTag, itemTag(id)]),
      }),
    }),
  });

export const {
  useListDelegationsQuery,
  useGetDelegationQuery,
  useDelegationMetaQuery,
  useDelegationOptionsQuery,
  useCreateDelegationMutation,
  useUpdateDelegationMutation,
  useRemoveDelegationMutation,
} = delegationApi;
