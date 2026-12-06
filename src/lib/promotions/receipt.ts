import { hasMailbox } from "@/lib/auth/accountFields";
import { NEXT_PARAM } from "@/lib/auth/nextPath";
import { sql } from "@/lib/db";
import { sendEmail } from "@/lib/email/send";
import { formatPrice } from "@/lib/format";

const dateFormat = new Intl.DateTimeFormat("bg-BG", {
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Sofia",
});

// The receipt for a TOP listing, emailed to the seller once the administrator has confirmed the
// payment, to the address they registered with: what was paid, for which listing, and until when
// it is at the top. The listing is named by its title, not by the transfer's code. Accounts that
// are blocked, have no real mailbox, or whose email is not confirmed are not written to.
// Answers whether an email went out.
export async function sendPromotionReceipt(promotionId: string, origin: string) {
  const [row] = await sql`
    select p.listing_id, p.listing_title, p.amount, p.days, p.decided_at, p.starts_at, p.ends_at,
           p.starts_at > p.decided_at as later,
           u.username, u.email, u.email_verified_at is not null as verified, u.blocked_at is not null as blocked
    from promotions p join users u on u.id = p.user_id
    where p.id = ${promotionId} and p.status = 'paid'`;
  if (!row || !row.verified || row.blocked || !hasMailbox(row.email as string)) return false;

  const title = row.listing_title as string;
  const amount = formatPrice(Number(row.amount));
  const days = `${row.days} ${row.days === 1 ? "ден" : "дни"}`;
  const paidOn = dateFormat.format(new Date(row.decided_at));
  const until = dateFormat.format(new Date(row.ends_at));
  // Days paid for before the end of the current ones start after them (see activatePromotion).
  const period = row.later ? `от ${dateFormat.format(new Date(row.starts_at))} до ${until}` : `до ${until}`;
  // To the listing, or to the seller's listings once it is deleted; someone signed out signs in
  // first (see src/lib/auth/nextPath.ts).
  const target = row.listing_id ? `/product/${row.listing_id}` : "/profile/listings";
  const link = `${process.env.APP_URL ?? origin}/?${NEXT_PARAM}=${encodeURIComponent(target)}`;

  const details = [
    { label: "Обява", value: title },
    { label: "Услуга", value: `ТОП обява – на първо място за ${days}` },
    { label: "Период", value: period },
    { label: "Платена сума", value: amount },
    { label: "Дата на плащане", value: paidOn },
  ];

  return sendEmail({
    to: row.email as string,
    subject: `Разписка: ТОП обява „${title}“ – ${amount}`,
    text: [
      `Здравей, ${row.username}!`,
      "",
      "Плащането ти е получено. Благодарим!",
      "",
      ...details.map(({ label, value }) => `${label}: ${value}`),
      "",
      "Новите обяви не могат да изместят твоята. След края на периода тя се връща сред останалите.",
      "",
      `Виж обявата: ${link}`,
    ].join("\n"),
    html: `
      <div style="font-family: Arial, Helvetica, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; color: #4a2a33;">
        <h1 style="font-size: 22px; margin: 0 0 8px;">Разписка за плащане</h1>
        <p style="font-size: 15px; line-height: 24px; margin: 0 0 20px;">
          Здравей, ${escapeHtml(row.username as string)}! Плащането ти е получено. Благодарим!
        </p>
        <table style="width: 100%; border-collapse: collapse; font-size: 14px; margin: 0 0 20px;">
          ${details
            .map(
              ({ label, value }) => `
            <tr>
              <td style="padding: 8px 0; border-bottom: 1px solid #f0e4e7; color: #8a7479;">${label}</td>
              <td style="padding: 8px 0; border-bottom: 1px solid #f0e4e7; text-align: right; font-weight: bold;">${escapeHtml(value)}</td>
            </tr>`,
            )
            .join("")}
        </table>
        <p style="font-size: 14px; line-height: 22px; margin: 0 0 24px;">
          Новите обяви не могат да изместят твоята. След края на периода тя се връща сред останалите.
        </p>
        <a href="${link}" style="display: inline-block; background: #b75d71; color: #ffffff; text-decoration: none; font-size: 15px; font-weight: bold; padding: 12px 24px; border-radius: 12px;">
          Виж обявата
        </a>
      </div>
    `,
  });
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}
