import type {
  ContractDto,
  ContractExportParams,
  ContractItem,
  ContractListParams,
  ContractMeta,
  ContractPage,
  SaveContractRequest,
} from "@/types/contract";
import type { NamedOption } from "@/types/options";
import { api } from "../api";
import { cleanParams } from "../queryParams";
import { companyListTag } from "./companyApi";
import { lookupChangedTag } from "./lookupApi";
import { projectListTag } from "./projectApi";

const RESOURCE = "contracts";
const listTag = { type: "Contract" as const, id: "LIST" };
const itemTag = (id: string) => ({ type: "Contract" as const, id });
/** Every loaded contract's details: their statement totals change when a statement does. */
export const contractDetailsTag = { type: "Contract" as const, id: "DETAILS" };
/** Rows show project, company, project-type and (خامات العقد) material names: refetch when one is renamed. */
const nameTags = [projectListTag, companyListTag, lookupChangedTag("project-types"), lookupChangedTag("materials")];

/** العقود (`/api/contracts`): list with totals and status counts, export, meta, CRUD, attachments per category. */
export const contractApi = api
  .enhanceEndpoints({ addTagTypes: ["Contract", "Project", "Company", "Lookup"] })
  .injectEndpoints({
    endpoints: (build) => ({
      listContracts: build.query<ContractPage, ContractListParams>({
        query: (params) => ({ url: RESOURCE, params: cleanParams(params) }),
        providesTags: (result) => [listTag, ...nameTags, ...(result?.items ?? []).map((item) => itemTag(item.id))],
      }),

      /** All rows for the current filters and sort (max 5000, else 400). Fetch it unsubscribed. */
      exportContracts: build.query<ContractItem[], ContractExportParams>({
        query: (params) => ({ url: `${RESOURCE}/export`, params: cleanParams(params) }),
        keepUnusedDataFor: 0,
      }),

      /** Stages, statuses and document types with their Arabic labels, in order. */
      contractMeta: build.query<ContractMeta, void>({
        query: () => ({ url: `${RESOURCE}/meta` }),
        keepUnusedDataFor: 3600,
      }),

      /**
       * `{ id, name }` of the contracts (name = "رقم العقد — اسم العقد"), e.g. for المستخلصات; with `projectId` only
       * that project's contracts, and with `documentType` only that type (التفاويض: أوامر التوريد).
       */
      contractOptions: build.query<NamedOption[], { projectId?: string; documentType?: "Contract" | "SupplyOrder" } | void>({
        query: (args) => ({ url: `${RESOURCE}/options`, params: cleanParams({ projectId: args?.projectId, documentType: args?.documentType }) }),
        providesTags: [listTag],
      }),

      getContract: build.query<ContractDto, string>({
        query: (id) => ({ url: `${RESOURCE}/${id}` }),
        providesTags: (_result, _error, id) => [itemTag(id), contractDetailsTag, ...nameTags],
      }),

      createContract: build.mutation<ContractDto, SaveContractRequest>({
        query: (body) => ({ url: RESOURCE, method: "POST", data: body }),
        invalidatesTags: (_result, error) => (error ? [] : [listTag]),
      }),

      updateContract: build.mutation<ContractDto, { id: string; body: SaveContractRequest }>({
        query: ({ id, body }) => ({ url: `${RESOURCE}/${id}`, method: "PUT", data: body }),
        invalidatesTags: (_result, error, { id }) => (error ? [] : [listTag, itemTag(id)]),
      }),

      removeContract: build.mutation<void, string>({
        query: (id) => ({ url: `${RESOURCE}/${id}`, method: "DELETE" }),
        invalidatesTags: (_result, error, id) => (error ? [] : [listTag, itemTag(id)]),
      }),

      removeContractAttachment: build.mutation<void, { id: string; attachmentId: string }>({
        query: ({ id, attachmentId }) => ({ url: `${RESOURCE}/${id}/attachments/${attachmentId}`, method: "DELETE" }),
        // The list shows the counts per category, the contract holds the attachments.
        invalidatesTags: (_result, error, { id }) => (error ? [] : [listTag, itemTag(id)]),
      }),
    }),
  });

export const {
  useListContractsQuery,
  useContractMetaQuery,
  useContractOptionsQuery,
  useGetContractQuery,
  useCreateContractMutation,
  useUpdateContractMutation,
  useRemoveContractMutation,
  useRemoveContractAttachmentMutation,
} = contractApi;

/** Cache tags to invalidate after uploading attachments to a contract. */
export const contractAttachmentTags = (id: string) => [listTag, itemTag(id)];

/** Attachments endpoint of a contract (upload: POST with `?category=`; one file: `${url}/{attachmentId}`). */
export const contractAttachmentsUrl = (id: string) => `${RESOURCE}/${id}/attachments`;

/** The contracts list (and options): other resources invalidate it when the contract counts change. */
export const contractListTag = listTag;

/** One contract's detail (e.g. its قيمة السلفة / موقف السلفة change when its advance sheet is saved). */
export const contractItemTag = itemTag;
