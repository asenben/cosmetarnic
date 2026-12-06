import { after } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { claimBankPayment } from "@/lib/payments/bankTransfer";
import { notifyAdminsOfPayment } from "@/lib/payments/notifyAdmins";

const ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// The "Преведи" button on the payment page: the seller says the transfer is made, and may publish
// the listing straight away. The administrator checks the transfer later in "Плащания".
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ message: "Влез в профила си." }, { status: 401 });

  const body: unknown = await request.json().catch(() => null);
  const id = typeof body === "object" && body !== null && "id" in body ? body.id : undefined;
  if (typeof id !== "string" || !ID_PATTERN.test(id)) {
    return Response.json({ message: "Невалидна заявка." }, { status: 400 });
  }

  try {
    if (!(await claimBankPayment(user.id, id))) {
      return Response.json(
        { message: "Имаш друг превод, който още проверяваме. Ще можеш да платиш следваща обява, щом го потвърдим." },
        { status: 409 },
      );
    }
    // The administrators are told by email once the answer has gone back, so the seller does not
    // wait for the mail service; a failure there does not undo the claim.
    const origin = new URL(request.url).origin;
    after(async () => {
      try {
        await notifyAdminsOfPayment({ kind: "listing", paymentId: id, origin });
      } catch (error) {
        console.error("Listing payment email failed", error);
      }
    });
    return Response.json({ ok: true });
  } catch (error) {
    console.error("Bank payment could not be claimed", error);
    return Response.json({ message: "Нещо се обърка. Опитай отново след малко." }, { status: 500 });
  }
}
