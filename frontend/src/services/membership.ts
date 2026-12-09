import { api } from "@/lib/api";
import type { FaceStatus, InvitationCreated, InvitationInfo, InvitationPreview, JoinResult } from "@/types/api";

export const membershipService = {
  createInvitation: (tripId: string, days = 7) => api<InvitationCreated>(`/trips/${tripId}/invitations`, { method: "POST", json: { days } }),
  listInvitations: (tripId: string) => api<InvitationInfo[]>(`/trips/${tripId}/invitations`),
  revokeInvitation: (tripId: string, id: string) => api<void>(`/trips/${tripId}/invitations/${id}`, { method: "DELETE" }),

  preview: (token: string) => api<InvitationPreview>(`/invitations/${encodeURIComponent(token)}`),
  accept: (token: string) => api<JoinResult>(`/invitations/${encodeURIComponent(token)}/accept`, { method: "POST" }),

  faceStatus: (tripId: string) => api<FaceStatus>(`/trips/${tripId}/me/face`),
  giveConsent: (tripId: string, version: string) => api<FaceStatus>(`/trips/${tripId}/me/consent`, { method: "POST", json: { version } }),
  withdrawConsent: (tripId: string) => api<FaceStatus>(`/trips/${tripId}/me/consent`, { method: "DELETE" }),
  uploadSelfie(tripId: string, image: Blob) {
    const form = new FormData();
    form.append("file", image, "selfie.jpg");
    return api<{ selfie_count: number }>(`/trips/${tripId}/me/selfies`, { method: "POST", body: form });
  },
  deleteSelfies: (tripId: string) => api<void>(`/trips/${tripId}/me/selfies`, { method: "DELETE" }),
};
