import { redirect } from "next/navigation";

/** Older invite links used /join/<code>; they keep working and go to /photos/<code>. */
export default async function OldJoinLink({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  redirect(`/photos/${encodeURIComponent(token)}`);
}
