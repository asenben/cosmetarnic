import { hasMailbox } from "@/lib/auth/accountFields";
import { NEXT_PARAM } from "@/lib/auth/nextPath";
import { sql } from "@/lib/db";
import { sendEmail } from "@/lib/email/send";
import { formatPrice } from "@/lib/format";
import { addNotification } from "@/lib/notifications";

// Tells the seller what the administrator decided about the transfer for a listing past the free
// ones, in "Известия" on the profile and by email: confirmed, and the listing is on sale now (or may
// be published, when it is not yet); or not found, and the listing stays hidden. The email goes
// only to an account that is not blocked, has a real mailbox and a confirmed email; the notice on
// the site is left either way.
export async function notifySellerOfPayment(paymentId: string, paid: boolean, origin: string) {
  const [row] = await sql`
    select b.user_id, b.reference, b.amount, b.listing_id, l.title,
           u.username, u.email, u.email_verified_at is not null and u.blocked_at is null as reachable
    from bank_payments b
    join users u on u.id = b.user_id
    left join listings l on l.id = b.listing_id
    where b.id = ${paymentId}`;
  if (!row) return;

  const amount = formatPrice(Number(row.amount));
  const title = row.title as string | null;
  const listing = title ? `„${title}“` : null;
  // To the listing, or to the form for it while it is not published.
  const path = row.listing_id ? `/product/${row.listing_id}` : paid ? "/sell" : "/profile/listings";

  const notice = paid
    ? {
        title: "Плащането е потвърдено",
        body: listing
          ? `Получихме превода от ${amount} и обявата ${listing} вече е видима за всички в „Продавалник“.`
          : `Получихме превода от ${amount}. Можеш да качиш платената си обява и тя ще е видима веднага.`,
        button: listing ? "Виж обявата" : "Качи обявата",
      }
    : {
        title: "Преводът не е открит",
        body:
          `Не открихме превода с основание ${row.reference} за ${amount}` +
          (listing ? `, затова обявата ${listing} остава скрита.` : ", затова платената обява не е налична.") +
          " Ако си превел(а) парите, провери дали основанието е точно това. Щом преводът пристигне, ще го потвърдим.",
        button: listing ? "Виж обявата" : "Към моите обяви",
      };

  await addNotification(row.user_id as string, { title: notice.title, body: notice.body, href: path });

  const email = row.email as string;
  if (!row.reachable || !hasMailbox(email)) return;
  const link = `${process.env.APP_URL ?? origin}/?${NEXT_PARAM}=${encodeURIComponent(path)}`;
  await sendEmail({
    to: email,
    subject: paid ? `Плащането е потвърдено${listing ? ` – ${listing}` : ""}` : "Преводът за платена обява не е открит",
    text: [`Здравей, ${row.username}!`, "", notice.body, "", `${notice.button}: ${link}`].join("\n"),
    html: `
      <div style="font-family: Arial, Helvetica, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; color: #4a2a33;">
        <h1 style="font-size: 22px; margin: 0 0 8px;">${escapeHtml(notice.title)}</h1>
        <p style="font-size: 15px; line-height: 24px; margin: 0 0 16px;">Здравей, ${escapeHtml(row.username as string)}!</p>
        <p style="font-size: 15px; line-height: 24px; margin: 0 0 24px;">${escapeHtml(notice.body)}</p>
        <a href="${link}" style="display: inline-block; background: #b75d71; color: #ffffff; text-decoration: none; font-size: 15px; font-weight: bold; padding: 12px 24px; border-radius: 12px;">
          ${escapeHtml(notice.button)}
        </a>
      </div>
    `,
  });
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}
