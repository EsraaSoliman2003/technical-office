import type { PagedResult } from "@/types/paged";
import type {
  ApproveRegistrationArgs,
  RegisterRequest,
  RegistrationRequestCounts,
  RegistrationRequestDto,
  RegistrationRequestListParams,
  RejectRegistrationArgs,
} from "@/types/registrationRequest";
import { api } from "../api";
import { cleanParams } from "../queryParams";

const RESOURCE = "registration-requests";

/** طلبات التسجيل: the public registration and the Admin-only review endpoints. */
export const registrationRequestApi = api.enhanceEndpoints({ addTagTypes: ["RegistrationRequest"] }).injectEndpoints({
  endpoints: (build) => ({
    register: build.mutation<void, RegisterRequest>({
      query: (body) => ({ url: "auth/register", method: "POST", data: body }),
    }),

    listRegistrationRequests: build.query<PagedResult<RegistrationRequestDto>, RegistrationRequestListParams>({
      query: (params) => ({ url: RESOURCE, params: cleanParams(params) }),
      providesTags: ["RegistrationRequest"],
    }),

    registrationRequestCounts: build.query<RegistrationRequestCounts, void>({
      query: () => ({ url: `${RESOURCE}/counts` }),
      providesTags: ["RegistrationRequest"],
    }),

    // Refresh after a failure too: a 409 means another admin already reviewed the request.
    approveRegistrationRequest: build.mutation<RegistrationRequestDto, ApproveRegistrationArgs>({
      query: ({ id, role }) => ({ url: `${RESOURCE}/${id}/approve`, method: "POST", data: { role } }),
      invalidatesTags: ["RegistrationRequest"],
    }),

    rejectRegistrationRequest: build.mutation<RegistrationRequestDto, RejectRegistrationArgs>({
      query: ({ id, reason }) => ({ url: `${RESOURCE}/${id}/reject`, method: "POST", data: { reason } }),
      invalidatesTags: ["RegistrationRequest"],
    }),
  }),
});

export const {
  useRegisterMutation,
  useListRegistrationRequestsQuery,
  useRegistrationRequestCountsQuery,
  useApproveRegistrationRequestMutation,
  useRejectRegistrationRequestMutation,
} = registrationRequestApi;
