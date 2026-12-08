/** Warm cover gradients; a trip always gets the same one (derived from its id). */
const COVERS = [
  "from-orange-300 via-rose-300 to-amber-200",
  "from-amber-300 via-orange-300 to-rose-300",
  "from-rose-300 via-orange-200 to-yellow-200",
  "from-emerald-200 via-lime-200 to-amber-200",
  "from-lime-200 via-emerald-200 to-amber-200",
  "from-fuchsia-200 via-rose-200 to-orange-200",
];

export function coverFor(id: string): string {
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return COVERS[hash % COVERS.length];
}
