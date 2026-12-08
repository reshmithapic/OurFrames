import { api } from "@/lib/api";
import type { MyPhotoPage } from "@/types/api";

export const myPhotosService = {
  list: (tripId: string, status: "confirmed" | "uncertain", opts: { favourites?: boolean; offset?: number } = {}) =>
    api<MyPhotoPage>(`/trips/${tripId}/me/photos?status=${status}&limit=48&offset=${opts.offset ?? 0}${opts.favourites ? "&favourites=true" : ""}`),
  decide: (tripId: string, photoId: string, decision: "confirm" | "reject") =>
    api<void>(`/trips/${tripId}/me/photos/${photoId}/decision`, { method: "PUT", json: { decision } }),
};
