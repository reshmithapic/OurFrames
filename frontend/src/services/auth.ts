import { api } from "@/lib/api";
import type { User } from "@/types/api";

export const authService = {
  me: () => api<User>("/auth/me"),
  login: (email: string, password: string) => api<User>("/auth/login", { method: "POST", json: { email, password } }),
  register: (name: string, email: string, password: string) =>
    api<User>("/auth/register", { method: "POST", json: { name, email, password } }),
  logout: () => api<void>("/auth/logout", { method: "POST" }),
};
