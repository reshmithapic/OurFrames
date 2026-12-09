/** Accent circle with the person's initial, or their picture in a raised ring. */
export function Avatar({ name, src, size = "h-9 w-9" }: { name: string; src?: string; size?: string }) {
  const initial = name.trim().charAt(0).toUpperCase() || "?";
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- avatars come from the authorized API
      <img src={src} alt="" aria-hidden className={`raised-sm shrink-0 rounded-full object-cover p-0.5 ${size}`} />
    );
  }
  return (
    <span aria-hidden className={`flex shrink-0 items-center justify-center rounded-full bg-accent text-sm font-extrabold text-white ${size}`}>
      {initial}
    </span>
  );
}
