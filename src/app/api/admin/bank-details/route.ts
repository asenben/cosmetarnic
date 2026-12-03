import { getAdmin } from "@/lib/admin";
import { setBankDetails } from "@/lib/payments/bankDetails";

// Saves the bank account that paid listings are paid to, as the administrator set it in
// "Плащания". Like the panel's pages, this does not admit to existing for anybody who is not an
// administrator.
export async function PUT(request: Request) {
  if (!(await getAdmin())) return new Response(null, { status: 404 });

  const body: unknown = await request.json().catch(() => null);
  if (typeof body !== "object" || body === null) {
    return Response.json({ message: "Невалидна заявка." }, { status: 400 });
  }

  try {
    const result = await setBankDetails(body as Record<string, unknown>);
    if (!result.ok) {
      return Response.json({ message: "Провери отбелязаните полета.", errors: result.errors }, { status: 400 });
    }
    return Response.json({ ok: true });
  } catch (error) {
    console.error("Bank details could not be saved", error);
    return Response.json({ message: "Нещо се обърка. Опитай отново след малко." }, { status: 500 });
  }
}
