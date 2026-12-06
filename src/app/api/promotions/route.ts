import { getCurrentUser } from "@/lib/auth/session";
import { openPromotion } from "@/lib/promotions";

// The seller picked a plan for promoting one of their listings: answers with the account, the
// amount and their code for the transfer (see src/lib/promotions).
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ message: "Влез в профила си." }, { status: 401 });

  const body: unknown = await request.json().catch(() => null);
  const { listingId, days } = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;
  if (typeof listingId !== "string" || typeof days !== "number") {
    return Response.json({ message: "Невалидна заявка." }, { status: 400 });
  }

  try {
    const result = await openPromotion(user, listingId, days);
    if (!result.ok) return Response.json({ message: result.message }, { status: result.status });
    return Response.json({ transfer: result.transfer });
  } catch (error) {
    console.error("Promotion could not be opened", error);
    return Response.json({ message: "Нещо се обърка. Опитай отново след малко." }, { status: 500 });
  }
}
