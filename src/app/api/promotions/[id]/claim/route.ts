import { getCurrentUser } from "@/lib/auth/session";
import { claimPromotion } from "@/lib/promotions";

// The "Платих" button of the promotion window: the seller says the transfer is made. The
// promotion starts once the administrator confirms it in "ТОП обяви".
export async function POST(_request: Request, { params }: RouteContext<"/api/promotions/[id]/claim">) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ message: "Влез в профила си." }, { status: 401 });

  try {
    if (!(await claimPromotion(user.id, (await params).id))) {
      return Response.json({ message: "Този превод вече е отбелязан. Презареди страницата." }, { status: 409 });
    }
    return Response.json({ ok: true });
  } catch (error) {
    console.error("Promotion could not be claimed", error);
    return Response.json({ message: "Нещо се обърка. Опитай отново след малко." }, { status: 500 });
  }
}
