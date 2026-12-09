/** Placeholder fills for events without a banner picture: flat theme tints, always the same one for a given id. */
const COVERS = ["bg-accent-soft", "bg-warning-soft", "bg-danger-soft", "bg-bg-inset"];

export function coverFor(id: string): string {
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return COVERS[hash % COVERS.length];
}
