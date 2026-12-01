import type {
  MinuteDto,
  MinuteExportParams,
  MinuteItem,
  MinuteListParams,
  MinutePage,
  SaveMinuteRequest,
} from "@/types/minute";
import { api } from "../api";
import { cleanParams } from "../queryParams";
import { projectListTag } from "./projectApi";

const RESOURCE = "minutes";
const listTag = { type: "Minute" as const, id: "LIST" };
const itemTag = (id: string) => ({ type: "Minute" as const, id });
/** Rows show the project's name: refetch when a project is renamed. */
const nameTags = [projectListTag];

/** المحاضر (`/api/minutes`): list, export, CRUD, attachments. */
export const minuteApi = api.enhanceEndpoints({ addTagTypes: ["Minute", "Project"] }).injectEndpoints({
  endpoints: (build) => ({
    listMinutes: build.query<MinutePage, MinuteListParams>({
      query: (params) => ({ url: RESOURCE, params: cleanParams(params) }),
      providesTags: (result) => [listTag, ...nameTags, ...(result?.items ?? []).map((item) => itemTag(item.id))],
    }),

    /** All rows for the current filters and sort (max 5000, else 400). Fetch it unsubscribed. */
    exportMinutes: build.query<MinuteItem[], MinuteExportParams>({
      query: (params) => ({ url: `${RESOURCE}/export`, params: cleanParams(params) }),
      keepUnusedDataFor: 0,
    }),

    getMinute: build.query<MinuteDto, string>({
      query: (id) => ({ url: `${RESOURCE}/${id}` }),
      providesTags: (_result, _error, id) => [itemTag(id), ...nameTags],
    }),

    createMinute: build.mutation<MinuteDto, SaveMinuteRequest>({
      query: (body) => ({ url: RESOURCE, method: "POST", data: body }),
      invalidatesTags: (_result, error) => (error ? [] : [listTag]),
    }),

    updateMinute: build.mutation<MinuteDto, { id: string; body: SaveMinuteRequest }>({
      query: ({ id, body }) => ({ url: `${RESOURCE}/${id}`, method: "PUT", data: body }),
      invalidatesTags: (_result, error, { id }) => (error ? [] : [listTag, itemTag(id)]),
    }),

    removeMinute: build.mutation<void, string>({
      query: (id) => ({ url: `${RESOURCE}/${id}`, method: "DELETE" }),
      invalidatesTags: (_result, error, id) => (error ? [] : [listTag, itemTag(id)]),
    }),

    removeMinuteAttachment: build.mutation<void, { id: string; attachmentId: string }>({
      query: ({ id, attachmentId }) => ({ url: `${RESOURCE}/${id}/attachments/${attachmentId}`, method: "DELETE" }),
      // The list shows the attachment count, the record holds the attachments.
      invalidatesTags: (_result, error, { id }) => (error ? [] : [listTag, itemTag(id)]),
    }),
  }),
});

export const {
  useListMinutesQuery,
  useGetMinuteQuery,
  useCreateMinuteMutation,
  useUpdateMinuteMutation,
  useRemoveMinuteMutation,
  useRemoveMinuteAttachmentMutation,
} = minuteApi;

/** Cache tags to invalidate after uploading attachments to a minute (or when it is gone: 404). */
export const minuteAttachmentTags = (id: string) => [listTag, itemTag(id)];

/** Attachments endpoint of a minute (upload: POST `files`; one file: `${url}/{attachmentId}`). */
export const minuteAttachmentsUrl = (id: string) => `${RESOURCE}/${id}/attachments`;

/** Up to 10 files per minute. */
export const MAX_MINUTE_ATTACHMENTS = 10;
