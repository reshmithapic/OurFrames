export interface User {
  id: string;
  name: string;
  contact_email: string | null;
  phone: string | null;
  phone_verified: boolean;
  /** Joined through a link without an account. Organizers (who upload photos) have an account. */
  is_guest: boolean;
}

export interface Folder {
  id: string;
  parent_id: string | null;
  name: string;
  photo_count: number;
  has_banner: boolean;
}

export interface FolderList {
  folders: Folder[];
  root_photo_count: number;
}

export type Role = "organizer" | "member";

export interface Trip {
  id: string;
  title: string;
  description: string | null;
  start_date: string | null;
  end_date: string | null;
  organizer_id: string;
  my_role: Role;
  member_count: number;
  photo_count: number;
  has_banner: boolean;
  created_at: string;
}

export interface Member {
  id: string;
  user_id: string;
  name: string;
  role: Role;
  consent_status: "none" | "granted" | "withdrawn";
  has_selfie: boolean;
  joined_at: string;
}

export interface TripDetail extends Trip {
  members: Member[] | null;
}

export interface DashboardStats {
  total_trips: number;
  active_trips: number;
  total_photos: number;
  total_participants: number;
  recent_trips: Trip[];
}

export type ProcessingStatus = "pending" | "processing" | "done" | "failed";

export interface Photo {
  id: string;
  folder_id: string | null;
  file_name: string;
  content_type: string;
  file_size: number;
  width: number;
  height: number;
  processing_status: ProcessingStatus;
  faces_detected: number | null;
  processing_error: string | null;
  is_favourite: boolean;
  created_at: string;
  thumbnail_url: string;
  image_url: string;
}

export interface PhotoPage {
  items: Photo[];
  total: number;
  limit: number;
  offset: number;
  status_counts: Partial<Record<ProcessingStatus, number>>;
  favourite_count: number;
}

export interface UploadItemResult {
  file_name: string;
  status: "uploaded" | "duplicate" | "rejected";
  photo: Photo | null;
  error: string | null;
}

export interface TripInput {
  title: string;
  description: string | null;
  start_date: string | null;
  end_date: string | null;
}

export interface InvitationCreated {
  id: string;
  token: string;
  join_path: string;
  expires_at: string;
}

export interface InvitationInfo {
  id: string;
  created_at: string;
  expires_at: string;
  status: "active" | "expired" | "revoked";
}

export interface InvitationPreview {
  trip_title: string;
  organizer_name: string;
  already_member: boolean;
}

export interface JoinResult {
  trip_id: string;
  already_member: boolean;
}

export type ConsentStatus = "none" | "granted" | "withdrawn";

export interface FaceStatus {
  consent_status: ConsentStatus;
  consent_current: boolean;
  selfie_count: number;
  max_selfies: number;
  notice: { version: string; purpose: string; points: string[] };
}

export interface MyPhoto {
  photo: Photo;
  match_status: "confirmed" | "uncertain";
}

export interface MyPhotoPage {
  items: MyPhoto[];
  total: number;
  limit: number;
  offset: number;
  counts: { confirmed: number; uncertain: number; favourites: number };
}
