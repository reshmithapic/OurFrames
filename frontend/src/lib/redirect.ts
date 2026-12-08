import { useSyncExternalStore } from "react";

/** Where to go after signing in: the `next` query parameter if it is a safe in-app path, else the dashboard. */
export function afterAuthPath(): string {
  if (typeof window === "undefined") return "/dashboard";
  const next = new URLSearchParams(window.location.search).get("next");
  // Only same-site absolute paths ("/x"), never "//evil.com" or "/\evil.com" or full URLs.
  return next && /^\/(?![/\\])/.test(next) ? next : "/dashboard";
}

const subscribe = () => () => {};

/** Query string that carries `next` over to the sibling auth page (login <-> register). Empty during server render. */
export function useNextQuery(): string {
  const search = useSyncExternalStore(subscribe, () => window.location.search, () => "");
  const next = new URLSearchParams(search).get("next");
  return next ? `?next=${encodeURIComponent(next)}` : "";
}
