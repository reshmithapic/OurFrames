import { api } from "@/lib/api";
import type { Folder, FolderList } from "@/types/api";

function fileForm(file: File): FormData {
  const form = new FormData();
  form.append("file", file);
  return form;
}

export const folderService = {
  list: (tripId: string) => api<FolderList>(`/trips/${tripId}/folders`),
  create: (tripId: string, name: string, parentId: string | null) =>
    api<Folder>(`/trips/${tripId}/folders`, { method: "POST", json: { name, parent_id: parentId } }),
  rename: (folderId: string, name: string) => api<Folder>(`/folders/${folderId}`, { method: "PUT", json: { name } }),
  remove: (folderId: string) => api<void>(`/folders/${folderId}`, { method: "DELETE" }),
  setBanner: (target: { tripId: string } | { folderId: string }, file: File) =>
    api<void>("tripId" in target ? `/trips/${target.tripId}/banner` : `/folders/${target.folderId}/banner`, { method: "PUT", body: fileForm(file) }),
};
