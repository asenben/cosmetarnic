import { getCurrentUser } from "@/lib/auth/session";
import { countUnreadNotifications } from "@/lib/notifications";

// Counted afresh on every request, never served from a cache.
export const dynamic = "force-dynamic";

// How many notices the signed-in user has not seen yet, for the number beside "Известия" in the
// menus. A visitor has none.
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return Response.json({ count: 0 });

  try {
    return Response.json({ count: await countUnreadNotifications(user.id) });
  } catch (error) {
    console.error("Unread notifications could not be counted", error);
    return Response.json({ message: "Нещо се обърка. Опитай отново след малко." }, { status: 500 });
  }
}
