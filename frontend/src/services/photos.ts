import { ApiError, api, errorMessage } from "@/lib/api";
import type { PhotoPage, UploadItemResult } from "@/types/api";

export const photoService = {
  /** folder: undefined = the whole event, "root" = photos outside any folder, or a folder id. */
  list: (tripId: string, limit: number, offset: number, favourites = false, folder?: string) =>
    api<PhotoPage>(
      `/trips/${tripId}/photos?limit=${limit}&offset=${offset}${favourites ? "&favourites=true" : ""}${folder ? `&folder_id=${folder}` : ""}`,
    ),

  setFavourite: (photoId: string, on: boolean) => api<void>(`/photos/${photoId}/favourite`, { method: on ? "PUT" : "DELETE" }),

  /** Organizer: retry face detection for pending and failed photos. */
  processPending: (tripId: string) => api<{ queued: number }>(`/trips/${tripId}/photos/process`, { method: "POST" }),

  remove: (photoId: string) => api<void>(`/photos/${photoId}`, { method: "DELETE" }),

  /**
   * Uploads one file. XMLHttpRequest is used instead of fetch because fetch can't report upload progress.
   * One file per request keeps progress per file and means one bad file never affects another.
   */
  upload(tripId: string, file: File, onProgress: (fraction: number) => void, folderId?: string): Promise<UploadItemResult> {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `/api/trips/${tripId}/photos`);
      xhr.responseType = "json";
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) onProgress(event.loaded / event.total);
      };
      xhr.onload = () => {
        const body = xhr.response as { results?: UploadItemResult[] } | null;
        if (xhr.status >= 200 && xhr.status < 300 && body?.results?.[0]) {
          onProgress(1);
          resolve(body.results[0]);
        } else {
          reject(new ApiError(xhr.status, errorMessage(body, `Upload failed (HTTP ${xhr.status}).`)));
        }
      };
      xhr.onerror = () => reject(new ApiError(0, "Can't reach the server. Check your connection and try again."));
      xhr.onabort = () => reject(new ApiError(0, "Upload cancelled."));
      const form = new FormData();
      form.append("files", file);
      if (folderId) form.append("folder_id", folderId);
      xhr.send(form);
    });
  },
};
