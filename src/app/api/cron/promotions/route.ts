import { sweepPromotionNotices } from "@/lib/promotions/notify";

// Never served from a cache: every call looks at the promotions afresh.
export const dynamic = "force-dynamic";

// Called once a day by Vercel Cron (see vercel.json): tells the sellers whose TOP listings end
// soon, or have just ended. Vercel sends `Authorization: Bearer <CRON_SECRET>`; without
// CRON_SECRET set, nobody can call it.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response(null, { status: 404 });
  }

  try {
    const told = await sweepPromotionNotices(new URL(request.url).origin);
    return Response.json({ ok: true, ...told });
  } catch (error) {
    console.error("TOP notices could not be sent", error);
    return Response.json({ ok: false }, { status: 500 });
  }
}
