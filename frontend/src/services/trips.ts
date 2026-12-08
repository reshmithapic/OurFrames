import { api } from "@/lib/api";
import type { DashboardStats, Trip, TripDetail, TripInput } from "@/types/api";

export const tripService = {
  dashboard: () => api<DashboardStats>("/dashboard"),
  list: () => api<Trip[]>("/trips"),
  get: (id: string) => api<TripDetail>(`/trips/${id}`),
  create: (input: TripInput) => api<Trip>("/trips", { method: "POST", json: input }),
  update: (id: string, input: TripInput) => api<TripDetail>(`/trips/${id}`, { method: "PUT", json: input }),
  remove: (id: string) => api<void>(`/trips/${id}`, { method: "DELETE" }),
};
