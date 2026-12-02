import type {
  LetterDto,
  LetterExportParams,
  LetterItem,
  LetterListParams,
  LetterPage,
  SaveLetterRequest,
} from "@/types/letter";
import { api } from "../api";
import { cleanParams } from "../queryParams";
import { lookupChangedTag } from "./lookupApi";
import { projectListTag } from "./projectApi";

const RESOURCE = "letters";
const listTag = { type: "Letter" as const, id: "LIST" };
const itemTag = (id: string) => ({ type: "Letter" as const, id });
/** Rows show project, agency and sector names: refetch when one of those is renamed. */
const nameTags = [projectListTag, lookupChangedTag("agencies"), lookupChangedTag("sectors")];

/** الجوابات (`/api/letters`): list with the counters, export, CRUD, attachments. */
export const letterApi = api.enhanceEndpoints({ addTagTypes: ["Letter", "Project", "Lookup"] }).injectEndpoints({
  endpoints: (build) => ({
    listLetters: build.query<LetterPage, LetterListParams>({
      query: (params) => ({ url: RESOURCE, params: cleanParams(params) }),
      providesTags: (result) => [listTag, ...nameTags, ...(result?.items ?? []).map((item) => itemTag(item.id))],
    }),

    /** All rows for the current filters and sort (max 5000, else 400). Fetch it unsubscribed. */
    exportLetters: build.query<LetterItem[], LetterExportParams>({
      query: (params) => ({ url: `${RESOURCE}/export`, params: cleanParams(params) }),
      keepUnusedDataFor: 0,
    }),

    getLetter: build.query<LetterDto, string>({
      query: (id) => ({ url: `${RESOURCE}/${id}` }),
      providesTags: (_result, _error, id) => [itemTag(id), ...nameTags],
    }),

    createLetter: build.mutation<LetterDto, SaveLetterRequest>({
      query: (body) => ({ url: RESOURCE, method: "POST", data: body }),
      invalidatesTags: (_result, error) => (error ? [] : [listTag]),
    }),

    updateLetter: build.mutation<LetterDto, { id: string; body: SaveLetterRequest }>({
      query: ({ id, body }) => ({ url: `${RESOURCE}/${id}`, method: "PUT", data: body }),
      invalidatesTags: (_result, error, { id }) => (error ? [] : [listTag, itemTag(id)]),
    }),

    removeLetter: build.mutation<void, string>({
      query: (id) => ({ url: `${RESOURCE}/${id}`, method: "DELETE" }),
      invalidatesTags: (_result, error, id) => (error ? [] : [listTag, itemTag(id)]),
    }),

    removeLetterAttachment: build.mutation<void, { id: string; attachmentId: string }>({
      query: ({ id, attachmentId }) => ({ url: `${RESOURCE}/${id}/attachments/${attachmentId}`, method: "DELETE" }),
      // The list shows the attachment count, the record holds the attachments.
      invalidatesTags: (_result, error, { id }) => (error ? [] : [listTag, itemTag(id)]),
    }),
  }),
});

export const {
  useListLettersQuery,
  useGetLetterQuery,
  useCreateLetterMutation,
  useUpdateLetterMutation,
  useRemoveLetterMutation,
  useRemoveLetterAttachmentMutation,
} = letterApi;

/** Cache tags to invalidate after uploading attachments to a letter (or when it is gone: 404). */
export const letterAttachmentTags = (id: string) => [listTag, itemTag(id)];

/** Attachments endpoint of a letter (upload: POST `files`; one file: `${url}/{attachmentId}`). */
export const letterAttachmentsUrl = (id: string) => `${RESOURCE}/${id}/attachments`;

/** Up to 10 files per letter. */
export const MAX_LETTER_ATTACHMENTS = 10;
