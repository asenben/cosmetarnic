import { getCurrentUser } from "@/lib/auth/session";
import { recordPromotionEvent } from "@/lib/promotions";
import { isBot } from "@/lib/stats";

// Counts promoted cards seen in the strip ("impression") or opened from it ("click"), sent by
// PromotedListings. Robots are not counted, and neither is the seller looking at their own.
export async function POST(request: Request) {
  if (isBot(request.headers.get("user-agent") ?? "")) return new Response(null, { status: 204 });

  // Sent with navigator.sendBeacon, which posts the body as text.
  const body: unknown = await request.json().catch(() => null);
  const { kind, ids } = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;
  if ((kind !== "impression" && kind !== "click") || !Array.isArray(ids)) return new Response(null, { status: 400 });

  try {
    const user = await getCurrentUser();
    await recordPromotionEvent(kind, ids.filter((id): id is string => typeof id === "string"), user?.id ?? null);
  } catch (error) {
    console.error("Promotion event could not be counted", error);
  }
  return new Response(null, { status: 204 });
}
