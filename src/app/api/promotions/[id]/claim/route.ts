import { after } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { notifyAdminsOfPayment } from "@/lib/payments/notifyAdmins";
import { claimPromotion } from "@/lib/promotions";

// The "Преведи" button of the promotion window: the seller says the transfer is made. The
// promotion starts once the administrator confirms it in "ТОП обяви".
export async function POST(request: Request, { params }: RouteContext<"/api/promotions/[id]/claim">) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ message: "Влез в профила си." }, { status: 401 });

  try {
    const { id } = await params;
    if (!(await claimPromotion(user.id, id))) {
      return Response.json({ message: "Този превод вече е отбелязан. Презареди страницата." }, { status: 409 });
    }
    // The administrators are told by email once the answer has gone back, so the seller does not
    // wait for the mail service; a failure there does not undo the claim.
    const origin = new URL(request.url).origin;
    after(async () => {
      try {
        await notifyAdminsOfPayment({ kind: "top", paymentId: id, origin });
      } catch (error) {
        console.error("TOP payment email failed", error);
      }
    });
    return Response.json({ ok: true });
  } catch (error) {
    console.error("Promotion could not be claimed", error);
    return Response.json({ message: "Нещо се обърка. Опитай отново след малко." }, { status: 500 });
  }
}
