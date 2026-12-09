import { api } from "@/lib/api";
import type { User } from "@/types/api";

// Organizers sign in (email + password). People who join through a link need no account: the server gives them a guest user.
export const authService = {
  login: (email: string, password: string) => api<User>("/auth/login", { method: "POST", json: { email, password } }),
  register: (name: string, email: string, password: string) =>
    api<User>("/auth/register", { method: "POST", json: { name, email, password } }),
  logout: () => api<void>("/auth/logout", { method: "POST" }),
  me: () => api<User>("/auth/me"),
  updateProfile: (input: { name?: string; email?: string; phone?: string }) => api<User>("/auth/me", { method: "PUT", json: input }),
  sendOtp: () => api<{ sent: boolean }>("/auth/otp/send", { method: "POST" }),
  verifyOtp: (code: string) => api<User>("/auth/otp/verify", { method: "POST", json: { code } }),
  /** The public https address (Cloudflare quick tunnel) when the site is being shared, else null. */
  publicUrl: () => api<{ url: string | null }>("/public-url"),
};
