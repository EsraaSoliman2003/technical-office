import type { NamedOption } from "@/types/options";
import type { PagedResult } from "@/types/paged";
import type {
  MaterialOption,
  ProjectDto,
  ProjectListItemDto,
  ProjectListParams,
  SaveProjectRequest,
} from "@/types/project";
import { api } from "../api";
import { cleanParams } from "../queryParams";
import { companyListTag } from "./companyApi";
import { lookupChangedTag } from "./lookupApi";

const RESOURCE = "projects";
const listTag = { type: "Project" as const, id: "LIST" };
const itemTag = (id: string) => ({ type: "Project" as const, id });
/** Same tag as the الخامات lookup list, so adding/renaming a material refreshes the options. */
const materialsLookupTag = { type: "Lookup" as const, id: "materials:LIST" };
/** Renaming/deleting a material changes the names shown in projects. */
const materialChangedTag = lookupChangedTag("materials");
/** Rows show the company's fields and the delegation number: refetch when those change. */
const nameTags = [materialChangedTag, companyListTag, { type: "Delegation" as const, id: "LIST" }];

/** Projects (`/api/projects`), their attachments, and the material options for the form. */
export const projectApi = api
  .enhanceEndpoints({ addTagTypes: ["Project", "Lookup", "Company", "Delegation"] }).injectEndpoints({
  endpoints: (build) => ({
    listProjects: build.query<PagedResult<ProjectListItemDto>, ProjectListParams>({
      // Empty search / filters are left out; several values of a filter go as repeated keys.
      query: (params) => ({ url: RESOURCE, params: cleanParams(params) }),
      providesTags: (result) => [listTag, ...nameTags, ...(result?.items ?? []).map((item) => itemTag(item.id))],
    }),

    getProject: build.query<ProjectDto, string>({
      query: (id) => ({ url: `${RESOURCE}/${id}` }),
      providesTags: (_result, _error, id) => [itemTag(id), ...nameTags],
    }),

    createProject: build.mutation<ProjectDto, SaveProjectRequest>({
      query: (body) => ({ url: RESOURCE, method: "POST", data: body }),
      invalidatesTags: (_result, error) => (error ? [] : [listTag]),
    }),

    updateProject: build.mutation<ProjectDto, { id: string; body: SaveProjectRequest }>({
      query: ({ id, body }) => ({ url: `${RESOURCE}/${id}`, method: "PUT", data: body }),
      invalidatesTags: (_result, error, { id }) => (error ? [] : [listTag, itemTag(id)]),
    }),

    removeProject: build.mutation<void, string>({
      query: (id) => ({ url: `${RESOURCE}/${id}`, method: "DELETE" }),
      invalidatesTags: (_result, error, id) => (error ? [] : [listTag, itemTag(id)]),
    }),

    removeProjectAttachment: build.mutation<void, { projectId: string; attachmentId: string }>({
      query: ({ projectId, attachmentId }) => ({
        url: `${RESOURCE}/${projectId}/attachments/${attachmentId}`,
        method: "DELETE",
      }),
      // The list shows the counts per category, the project holds the attachments.
      invalidatesTags: (_result, error, { projectId }) => (error ? [] : [listTag, itemTag(projectId)]),
    }),

    materialOptions: build.query<MaterialOption[], void>({
      query: () => ({ url: "materials/options" }),
      providesTags: [materialsLookupTag],
    }),

    /** `{ id, name }` of all projects (dropdowns elsewhere, e.g. خامات الشركات). */
    projectOptions: build.query<NamedOption[], void>({
      query: () => ({ url: `${RESOURCE}/options` }),
      providesTags: [listTag],
    }),
  }),
});

export const {
  useListProjectsQuery,
  useGetProjectQuery,
  useCreateProjectMutation,
  useUpdateProjectMutation,
  useRemoveProjectMutation,
  useRemoveProjectAttachmentMutation,
  useMaterialOptionsQuery,
  useProjectOptionsQuery,
} = projectApi;

/** Cache tags to invalidate after uploading attachments to a project. */
export const projectAttachmentTags = (projectId: string) => [listTag, itemTag(projectId)];

/** Attachments endpoint of a project (upload: POST with `?category=`; one file: `${url}/{attachmentId}`). */
export const projectAttachmentsUrl = (projectId: string) => `${RESOURCE}/${projectId}/attachments`;

/** Cache tag of the projects list (also invalidated when a project is renamed). */
export const projectListTag = listTag;

/** Cache tag of one project (its materials hold the approved quantities). */
export const projectItemTag = itemTag;
