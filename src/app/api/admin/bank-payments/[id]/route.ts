import { after } from "next/server";
import { getAdmin } from "@/lib/admin";
import { confirmBankPayment, rejectBankPayment } from "@/lib/payments/bankTransfer";
import { notifySellerOfPayment } from "@/lib/payments/notifySeller";

const ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// The administrator's answer about a transfer, once it was looked for in the bank: `{ paid: true }`
// when it came, which puts the listing it paid for on sale; `{ paid: false }` when it did not,
// which keeps it hidden.
export async function PATCH(request: Request, { params }: RouteContext<"/api/admin/bank-payments/[id]">) {
  if (!(await getAdmin())) return new Response(null, { status: 404 });

  const { id } = await params;
  const body: unknown = await request.json().catch(() => null);
  const paid = typeof body === "object" && body !== null && "paid" in body ? body.paid : undefined;
  if (!ID_PATTERN.test(id) || typeof paid !== "boolean") {
    return Response.json({ message: "Невалидна заявка." }, { status: 400 });
  }

  try {
    if (!(await (paid ? confirmBankPayment(id) : rejectBankPayment(id)))) {
      return Response.json({ message: "Преводът вече е отбелязан. Презареди страницата." }, { status: 409 });
    }
    // The seller is told, in "Известия" and by email, once the answer has gone back; a failure
    // there does not undo the decision.
    const origin = new URL(request.url).origin;
    after(async () => {
      try {
        await notifySellerOfPayment(id, paid, origin);
      } catch (error) {
        console.error("Listing payment notice to the seller failed", error);
      }
    });
    return Response.json({ ok: true });
  } catch (error) {
    console.error("Bank payment could not be marked", error);
    return Response.json({ message: "Нещо се обърка. Опитай отново след малко." }, { status: 500 });
  }
}
