import { after } from "next/server";
import { getAdmin } from "@/lib/admin";
import { confirmPromotion, rejectPromotion } from "@/lib/promotions";
import { notifyPromotionPaid, notifyPromotionUnpaid } from "@/lib/promotions/notify";

// The administrator's answer about a promotion's transfer: `{ paid: true }` starts the promotion,
// `{ paid: false }` marks it unpaid.
export async function PATCH(request: Request, { params }: RouteContext<"/api/admin/promotions/[id]">) {
  if (!(await getAdmin())) return new Response(null, { status: 404 });

  const { id } = await params;
  const body: unknown = await request.json().catch(() => null);
  const paid = typeof body === "object" && body !== null && "paid" in body ? body.paid : undefined;
  if (typeof paid !== "boolean") return Response.json({ message: "Невалидна заявка." }, { status: 400 });

  try {
    if (!(await (paid ? confirmPromotion(id) : rejectPromotion(id)))) {
      return Response.json({ message: "Преводът вече е отбелязан. Презареди страницата." }, { status: 409 });
    }
    // The seller is told either way, in "Известия" and by email (a confirmed payment with the
    // receipt), once the answer has gone back; a failure there does not undo the decision.
    const origin = new URL(request.url).origin;
    after(async () => {
      try {
        await (paid ? notifyPromotionPaid(id, origin) : notifyPromotionUnpaid(id, origin));
      } catch (error) {
        console.error("TOP notice to the seller failed", error);
      }
    });
    return Response.json({ ok: true });
  } catch (error) {
    console.error("Promotion could not be marked", error);
    return Response.json({ message: "Нещо се обърка. Опитай отново след малко." }, { status: 500 });
  }
}
