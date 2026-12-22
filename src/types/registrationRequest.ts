import type { UserRole } from "./auth";
import type { ListParams } from "./paged";

/** POST /api/auth/register (public): sends a request, no account until an admin approves it. */
export interface RegisterRequest {
  fullName: string;
  email: string;
  mobile: string;
  jobTitle: string | null;
  password: string;
}

export type RegistrationStatus = "Pending" | "Approved" | "Rejected";

export type RegistrationRequestDto = {
  id: string;
  fullName: string;
  email: string;
  mobile: string;
  jobTitle: string | null;
  status: RegistrationStatus;
  createdAt: string;
  reviewedAt: string | null;
  reviewedByName: string | null;
  rejectionReason: string | null;
};

export type RegistrationRequestCounts = { total: number; pending: number; approved: number; rejected: number };

export type RegistrationRequestSortBy = "fullName" | "createdAt";

export type RegistrationRequestListParams = ListParams<RegistrationRequestSortBy> & { status?: string };

export type ApproveRegistrationArgs = { id: string; role: UserRole };
export type RejectRegistrationArgs = { id: string; reason: string | null };
