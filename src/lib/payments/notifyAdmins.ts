import { hasMailbox } from "@/lib/auth/accountFields";
import { NEXT_PARAM } from "@/lib/auth/nextPath";
import { sql } from "@/lib/db";
import { sendEmail } from "@/lib/email/send";
import { formatPrice } from "@/lib/format";

type ClaimedPayment = {
  // A paid listing past the free ones (bank_payments), or a TOP listing (promotions).
  kind: "listing" | "top";
  paymentId: string;
  // The site's address, for the link to the panel, e.g. https://kosmetarnik.com.
  origin: string;
};

// Tells every administrator by email that a seller says a bank transfer is made, so that it is
// looked for in the bank without waiting for somebody to open the panel. Each administrator gets
// an email of their own, so nobody sees the others' addresses. Accounts that are blocked, have no
// real mailbox, or whose email is not confirmed are not written to. Answers how many went out.
export async function notifyAdminsOfPayment({ kind, paymentId, origin }: ClaimedPayment) {
  const [payment] =
    kind === "top"
      ? await sql`select username, reference, amount, days, listing_title from promotions where id = ${paymentId}`
      : await sql`select username, reference, amount from bank_payments where id = ${paymentId}`;
  if (!payment) return 0;

  const admins = await sql`
    select username, email from users
    where role = 'admin' and blocked_at is null and email_verified_at is not null`;

  const amount = formatPrice(Number(payment.amount));
  const what =
    kind === "top"
      ? `ТОП обява за ${payment.days} ${payment.days === 1 ? "ден" : "дни"} („${payment.listing_title}“)`
      : "платена обява над безплатните";
  // What the seller already has: a paid listing can be published at once, a TOP listing waits.
  const note =
    kind === "top"
      ? "Обявата ще излезе най-отгоре едва когато потвърдиш превода."
      : "Продавачът вече може да качи обявата. Ако преводът не дойде, натисни „Не е платено“ и тя ще се скрие.";
  // Through the home page: someone signed in is sent on to the panel at once, anyone else signs
  // in first (see src/lib/auth/nextPath.ts).
  const section = kind === "top" ? "/admin/promotions" : "/admin/payments";
  const link = `${process.env.APP_URL ?? origin}/?${NEXT_PARAM}=${encodeURIComponent(section)}`;
  const seller = payment.username as string;
  const reference = payment.reference as string;

  let sent = 0;
  for (const admin of admins) {
    if (!hasMailbox(admin.email as string)) continue;
    try {
      const delivered = await sendEmail({
        to: admin.email as string,
        subject: `Нов превод за проверка: ${reference} (${amount})`,
        text: [
          `Здравей, ${admin.username}!`,
          "",
          `${seller} казва, че е платил(а) ${amount} за ${what}.`,
          `Основание на превода: ${reference}`,
          "",
          "Потърси кода във входящите преводи в банката и го потвърди или отхвърли в администрацията:",
          link,
          "",
          note,
        ].join("\n"),
        html: `
          <div style="font-family: Arial, Helvetica, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; color: #4a2a33;">
            <h1 style="font-size: 22px; margin: 0 0 16px;">Нов превод за проверка</h1>
            <p style="font-size: 15px; line-height: 24px; margin: 0 0 16px;">
              <strong>${escapeHtml(seller)}</strong> казва, че е платил(а) <strong>${escapeHtml(amount)}</strong>
              за ${escapeHtml(what)}.
            </p>
            <p style="font-size: 15px; line-height: 24px; margin: 0 0 24px;">
              Основание на превода:<br />
              <span style="font-family: monospace; font-size: 18px; font-weight: bold; letter-spacing: 2px; color: #b75d71;">${escapeHtml(reference)}</span>
            </p>
            <a href="${link}" style="display: inline-block; background: #b75d71; color: #ffffff; text-decoration: none; font-size: 15px; font-weight: bold; padding: 12px 24px; border-radius: 12px;">
              Провери превода
            </a>
            <p style="font-size: 13px; line-height: 20px; margin: 24px 0 0; color: #8a7479;">${escapeHtml(note)}</p>
          </div>
        `,
      });
      if (delivered) sent++;
    } catch (error) {
      // One administrator's address failing does not keep the others from being told.
      console.error("Payment email to an administrator failed", error);
    }
  }
  return sent;
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}
