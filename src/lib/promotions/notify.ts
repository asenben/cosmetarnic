import { hasMailbox } from "@/lib/auth/accountFields";
import { NEXT_PARAM } from "@/lib/auth/nextPath";
import { sql } from "@/lib/db";
import { sendEmail } from "@/lib/email/send";
import { addNotification } from "@/lib/notifications";
import { sendPromotionReceipt } from "@/lib/promotions/receipt";

// What the seller of a TOP listing is told, in "Известия" on the profile and by email:
// - the payment was confirmed, with the period (the email is the receipt, see receipt.ts);
// - the transfer was not found;
// - the TOP days end soon, and that they have ended.
// The last two are found by sweepPromotionNotices, which the daily cron calls
// (src/app/api/cron/promotions/route.ts). Emails go only to accounts that are not blocked, have a
// real mailbox and a confirmed email; the notice on the site is left either way.

const dateFormat = new Intl.DateTimeFormat("bg-BG", {
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Sofia",
});

// How long before the end the seller is reminded. The cron runs once a day, so the reminder comes
// between 12 and 36 hours before the end.
const REMIND_BEFORE = "36 hours";
// Ends older than this are not announced, so promotions that ended before the notices existed, or
// while the cron was not running, do not all come at once.
const ENDED_WITHIN = "3 days";

type Seller = {
  userId: string;
  username: string;
  email: string | null;
  listingId: string | null;
  title: string;
  reference: string;
  endsAt: Date | null;
};

async function findSeller(promotionId: string): Promise<Seller | null> {
  const [row] = await sql`
    select p.user_id, p.listing_id, p.listing_title, p.reference, p.ends_at,
           u.username, u.email, u.email_verified_at is not null and u.blocked_at is null as reachable
    from promotions p join users u on u.id = p.user_id
    where p.id = ${promotionId}`;
  if (!row) return null;
  const email = row.email as string;
  return {
    userId: row.user_id as string,
    username: row.username as string,
    email: row.reachable && hasMailbox(email) ? email : null,
    listingId: (row.listing_id as string | null) ?? null,
    title: row.listing_title as string,
    reference: row.reference as string,
    endsAt: row.ends_at ? new Date(row.ends_at) : null,
  };
}

// The listing, or the seller's listings once it is deleted.
const listingPath = (seller: Seller) => (seller.listingId ? `/product/${seller.listingId}` : "/profile/listings");

// Through the home page: someone signed in is sent on at once, anyone else signs in first (see
// src/lib/auth/nextPath.ts).
const siteLink = (origin: string, path: string) =>
  `${process.env.APP_URL ?? origin}/?${NEXT_PARAM}=${encodeURIComponent(path)}`;

// The confirmed payment: the notice on the site, then the receipt by email.
export async function notifyPromotionPaid(promotionId: string, origin: string) {
  const seller = await findSeller(promotionId);
  if (!seller) return;
  const [row] = await sql`
    select starts_at, ends_at, starts_at > decided_at as later from promotions
    where id = ${promotionId} and status = 'paid'`;
  if (!row) return;
  const until = dateFormat.format(new Date(row.ends_at));
  // Days paid before the end of the current ones start after them (see activatePromotion).
  const period = row.later ? `от ${dateFormat.format(new Date(row.starts_at))} до ${until}` : `до ${until}`;
  await addNotification(seller.userId, {
    title: "Плащането е получено – обявата ти е ТОП",
    body: `„${seller.title}“ е най-отгоре ${period}.`,
    href: listingPath(seller),
  });
  await sendPromotionReceipt(promotionId, origin);
}

// The administrator did not find the transfer. It can still be confirmed if the money comes late,
// and the seller is told so.
export async function notifyPromotionUnpaid(promotionId: string, origin: string) {
  const seller = await findSeller(promotionId);
  if (!seller) return;
  const body =
    `Не открихме превода с основание ${seller.reference} за ТОП обява „${seller.title}“, ` +
    "затова обявата не е пусната най-отгоре. Ако си превел(а) парите, провери дали основанието е точно това. " +
    "Щом преводът пристигне, ще пуснем обявата и ще получиш разписка.";
  await addNotification(seller.userId, { title: "Преводът за ТОП обява не е открит", body, href: listingPath(seller) });
  await emailSeller(seller, origin, {
    subject: `Преводът за ТОП обява „${seller.title}“ не е открит`,
    heading: "Преводът не е открит",
    body,
    button: "Виж обявата",
  });
}

// Finds the TOP listings whose days end soon, or have just ended, and tells their sellers; each is
// told once. Only the last of a listing's paid runs counts: days that are followed by more days
// paid for do not end anything. Answers how many were told of each.
export async function sweepPromotionNotices(origin: string) {
  // Marked first, so two runs at the same time cannot tell anybody twice.
  const ending = await sql`
    update promotions p set ending_notified_at = now()
    where p.status = 'paid' and p.ending_notified_at is null and p.listing_id is not null
      and p.ends_at > now() and p.ends_at <= now() + ${REMIND_BEFORE}::interval
      -- The receipt that came less than a day ago already says when it ends.
      and p.decided_at < now() - interval '1 day'
      and not exists (
        select 1 from promotions q
        where q.listing_id = p.listing_id and q.status = 'paid' and q.id <> p.id and q.ends_at > p.ends_at)
    returning p.id`;
  const ended = await sql`
    update promotions p set ended_notified_at = now()
    where p.status = 'paid' and p.ended_notified_at is null and p.listing_id is not null
      and p.ends_at <= now() and p.ends_at > now() - ${ENDED_WITHIN}::interval
      and not exists (
        select 1 from promotions q
        where q.listing_id = p.listing_id and q.status = 'paid' and q.id <> p.id and q.ends_at > p.ends_at)
    returning p.id`;

  for (const { id } of ending) {
    try {
      await notifyEnding(id as string, origin);
    } catch (error) {
      console.error("TOP ending notice failed", error);
    }
  }
  for (const { id } of ended) {
    try {
      await notifyEnded(id as string, origin);
    } catch (error) {
      console.error("TOP ended notice failed", error);
    }
  }
  return { ending: ending.length, ended: ended.length };
}

async function notifyEnding(promotionId: string, origin: string) {
  const seller = await findSeller(promotionId);
  if (!seller?.endsAt) return;
  const body =
    `ТОП периодът на „${seller.title}“ изтича на ${dateFormat.format(seller.endsAt)}. ` +
    "След това обявата се връща сред останалите. Ако искаш да остане най-отгоре, можеш да добавиш още дни " +
    "от страницата на обявата – новите дни започват веднага след сегашните.";
  await addNotification(seller.userId, { title: "ТОП обявата ти изтича скоро", body, href: listingPath(seller) });
  await emailSeller(seller, origin, {
    subject: `ТОП обявата „${seller.title}“ изтича скоро`,
    heading: "ТОП обявата ти изтича скоро",
    body,
    button: "Удължи ТОП периода",
  });
}

async function notifyEnded(promotionId: string, origin: string) {
  const seller = await findSeller(promotionId);
  if (!seller) return;
  const body =
    `ТОП периодът на „${seller.title}“ приключи и обявата вече е сред останалите. ` +
    "Ако искаш отново да е най-отгоре, можеш да я направиш ТОП от страницата ѝ.";
  await addNotification(seller.userId, { title: "ТОП периодът приключи", body, href: listingPath(seller) });
  await emailSeller(seller, origin, {
    subject: `ТОП периодът на „${seller.title}“ приключи`,
    heading: "ТОП периодът приключи",
    body,
    button: "Виж обявата",
  });
}

async function emailSeller(
  seller: Seller,
  origin: string,
  { subject, heading, body, button }: { subject: string; heading: string; body: string; button: string },
) {
  if (!seller.email) return false;
  const link = siteLink(origin, listingPath(seller));
  return sendEmail({
    to: seller.email,
    subject,
    text: [`Здравей, ${seller.username}!`, "", body, "", `${button}: ${link}`].join("\n"),
    html: `
      <div style="font-family: Arial, Helvetica, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; color: #4a2a33;">
        <h1 style="font-size: 22px; margin: 0 0 8px;">${escapeHtml(heading)}</h1>
        <p style="font-size: 15px; line-height: 24px; margin: 0 0 16px;">Здравей, ${escapeHtml(seller.username)}!</p>
        <p style="font-size: 15px; line-height: 24px; margin: 0 0 24px;">${escapeHtml(body)}</p>
        <a href="${link}" style="display: inline-block; background: #b75d71; color: #ffffff; text-decoration: none; font-size: 15px; font-weight: bold; padding: 12px 24px; border-radius: 12px;">
          ${escapeHtml(button)}
        </a>
      </div>
    `,
  });
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}
