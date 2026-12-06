import { getAdmin } from "@/lib/admin";
import { setPromotionSettings } from "@/lib/promotions/plans";

// Saves the promotion periods and prices, as the administrator set them in "ТОП обяви".
export async function PUT(request: Request) {
  if (!(await getAdmin())) return new Response(null, { status: 404 });

  const body: unknown = await request.json().catch(() => null);
  if (typeof body !== "object" || body === null) {
    return Response.json({ message: "Невалидна заявка." }, { status: 400 });
  }

  try {
    const result = await setPromotionSettings(body as Record<string, unknown>);
    if (!result.ok) {
      return Response.json({ message: "Провери отбелязаните полета.", errors: result.errors }, { status: 400 });
    }
    return Response.json({ ok: true });
  } catch (error) {
    console.error("Promotion plans could not be saved", error);
    return Response.json({ message: "Нещо се обърка. Опитай отново след малко." }, { status: 500 });
  }
}
