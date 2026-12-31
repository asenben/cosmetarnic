import { randomInt } from "node:crypto";
import type { Transfer } from "@/components/payments/BankTransferDetails";
import { sql } from "@/lib/db";
import { LISTING_ID_PATTERN, type Listing } from "@/lib/listings";
import { getBankDetails, hasBankDetails } from "@/lib/payments/bankDetails";
import { transferRows } from "@/lib/payments/transferDetails";
import { getPromotionSettings } from "@/lib/promotions/plans";

// TOP listings: for the days of the plan the seller picked, the listing is shown in "ТОП обяви",
// the strip above all the listings, where newer listings cannot push it down. (Called
// "promotions" in the code and the database.) Paid by bank transfer, as listings past
// the free ones are, but apart from them (see the promotions table in src/lib/db/schema.ts):
//
// 1. The seller picks a plan and is shown the account, the amount and a code of their own
//    ("KP…") for the transfer's description (openPromotion).
// 2. They say the transfer is made (claimPromotion). Nothing is shown yet: there is no free promotion.
// 3. The administrator finds the code in the bank and confirms it (confirmPromotion), and the
//    promotion starts; or marks it unpaid (rejectPromotion).
// 4. It ends by itself once its days are over: only promotions whose period includes now are shown.
//
// activatePromotion is the one place a promotion is started, so a payment service that confirms
// payments by itself can later call it from its webhook in place of the administrator.

export type PromotionStatus = "pending" | "claimed" | "paid" | "unpaid";

const ID_PATTERN = LISTING_ID_PATTERN;

// "KP" for Козметарник, позиция, so it is never taken for the "KZ" code of a paid listing, then
// letters and digits that cannot be taken for one another (no 0 and O, no 1 and I).
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newReference = () => "KP" + Array.from({ length: 7 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");

export type OpenResult = { ok: true; transfer: Transfer } | { ok: false; status: number; message: string };

// What the seller is shown once they pick a plan for one of their listings. A listing has one
// promotion waiting at a time: one already shown is given again, with the same code, changed to the
// plan picked now; one the seller said is paid is still being checked, and they are told so.
export async function openPromotion(user: { id: string; username: string }, listingId: string, days: number): Promise<OpenResult> {
  if (!ID_PATTERN.test(listingId)) return { ok: false, status: 404, message: "Обявата не е намерена." };
  const settings = await getPromotionSettings();
  if (!settings.enabled) return { ok: false, status: 409, message: "ТОП обявите в момента не са достъпни." };
  const plan = settings.plans.find((option) => option.days === days);
  if (!plan) return { ok: false, status: 400, message: "Избери период." };

  const [listing] = await sql`
    select title from listings where id = ${listingId} and user_id = ${user.id} and status = 'active'`;
  if (!listing) return { ok: false, status: 404, message: "Обявата не е намерена." };

  const bank = await getBankDetails();
  if (!hasBankDetails(bank)) return { ok: true, transfer: { state: "missing" } };

  for (let attempt = 0; attempt < 5; attempt++) {
    const [open] = await sql`
      select id, reference, status from promotions where listing_id = ${listingId} and status in ('pending', 'claimed')`;
    if (open?.status === "claimed") return { ok: true, transfer: { state: "waiting", reference: open.reference } };
    if (open) {
      await sql`
        update promotions set days = ${plan.days}, amount = ${plan.price}, listing_title = ${listing.title}
        where id = ${open.id} and status = 'pending'`;
      return { ok: true, transfer: { state: "open", paymentId: open.id, rows: transferRows(bank, plan.price, open.reference) } };
    }
    // Nothing comes back when the code is taken, or another tab opened one for the listing just
    // now; the loop then looks again.
    const [created] = await sql`
      insert into promotions (listing_id, listing_title, user_id, username, reference, days, amount)
      values (${listingId}, ${listing.title}, ${user.id}, ${user.username}, ${newReference()}, ${plan.days}, ${plan.price})
      on conflict do nothing
      returning id, reference`;
    if (created) {
      return { ok: true, transfer: { state: "open", paymentId: created.id, rows: transferRows(bank, plan.price, created.reference) } };
    }
  }
  throw new Error("No promotion could be opened");
}

// What the window shows for each plan, for the administrator's preview: the account as it is
// saved now, with a made-up code, and nothing written down.
export async function previewPromotionTransfers(): Promise<Record<number, Transfer>> {
  const [bank, settings] = await Promise.all([getBankDetails(), getPromotionSettings()]);
  return Object.fromEntries(
    settings.plans.map(({ days, price }) => [
      days,
      hasBankDetails(bank)
        ? { state: "open", paymentId: null, rows: transferRows(bank, price, "KP7F3K9QA") }
        : { state: "missing" },
    ]),
  );
}

// The seller says the transfer is made; it waits for the administrator. Answers false when it is
// not theirs, or was already claimed.
export async function claimPromotion(userId: string, id: string) {
  if (!ID_PATTERN.test(id)) return false;
  const rows = await sql`
    update promotions set status = 'claimed', claimed_at = now()
    where id = ${id} and user_id = ${userId} and status = 'pending' returning id`;
  return rows.length > 0;
}

// Starts a paid promotion. A listing promoted already gets the new days after those it has, so a
// seller who pays again before the end loses nothing. Answers false when it cannot be started
// from the state it is in.
export async function activatePromotion(
  id: string,
  { from = ["pending", "claimed", "unpaid"], provider, providerPaymentId }: {
    from?: PromotionStatus[];
    provider?: string;
    providerPaymentId?: string;
  } = {},
) {
  if (!ID_PATTERN.test(id)) return false;
  const rows = await sql`
    with target as (
      select id, listing_id, days from promotions where id = ${id} and status = any (${from}::text[])
    ), running as (
      -- The listing's paid days that are not over yet, the last to end first.
      select p.ends_at, p.rank_at from promotions p, target t
      where p.listing_id = t.listing_id and p.status = 'paid' and p.id <> t.id and p.ends_at > now()
      order by p.ends_at desc limit 1
    ), opening as (
      select coalesce((select ends_at from running), now()) as begins,
             coalesce((select rank_at from running), now()) as rank
    )
    update promotions p
    set status = 'paid', decided_at = now(), starts_at = opening.begins, rank_at = opening.rank,
        ends_at = opening.begins + make_interval(days => target.days),
        provider = coalesce(${provider ?? null}::text, p.provider),
        provider_payment_id = coalesce(${providerPaymentId ?? null}::text, p.provider_payment_id)
    from target, opening
    where p.id = target.id
    returning p.id`;
  return rows.length > 0;
}

// The administrator found the transfer in the bank. One marked as unpaid before, whose money came
// late, can still be confirmed.
export const confirmPromotion = (id: string) => activatePromotion(id, { from: ["claimed", "unpaid"] });

// The administrator did not find the transfer: the promotion is not started.
export async function rejectPromotion(id: string) {
  if (!ID_PATTERN.test(id)) return false;
  const rows = await sql`
    update promotions set status = 'unpaid', decided_at = now()
    where id = ${id} and status = 'claimed' returning id`;
  return rows.length > 0;
}

export type PromotedListing = Listing & { promotionId: string };

// Every TOP listing now, for the strip above all the listings. Their order does not change: the one
// paid for first is first, and a newer one comes after it, never before. Days added before the end
// keep the place (rank_at, see activatePromotion).
export async function getPromotedListings(): Promise<PromotedListing[]> {
  const rows = await sql`
    select * from (
      select distinct on (l.id) p.id as promotion_id, p.rank_at,
             l.*, u.username, u.avatar, u.created_at as seller_created_at, 0 as seller_listings
      from promotions p
      join listings l on l.id = p.listing_id
      join users u on u.id = l.user_id
      where p.status = 'paid' and p.starts_at <= now() and p.ends_at > now()
        and l.status = 'active' and u.blocked_at is null
      order by l.id, p.starts_at
    ) live
    order by rank_at asc nulls last, promotion_id`;
  return rows.map((row) => ({
    id: row.id,
    // Only listings on sale are in the strip (see the query above).
    status: "active" as const,
    userId: row.user_id,
    number: Number(row.number),
    title: row.title,
    brand: row.brand,
    categories: row.categories,
    condition: row.condition,
    price: Number(row.price),
    oldPrice: row.old_price == null ? null : Number(row.old_price),
    color: row.color ?? "",
    delivery: row.delivery,
    phone: row.phone,
    city: row.city,
    description: row.description,
    images: row.images,
    views: 0,
    createdAt: new Date(row.created_at),
    seller: { username: row.username, avatar: row.avatar, createdAt: new Date(row.seller_created_at), listings: 0 },
    promotionId: row.promotion_id,
  }));
}

// Counts the cards of promotions seen in the strip, or opened from it. The seller's own looking is
// not counted, nor are promotions that are not running.
export async function recordPromotionEvent(kind: "impression" | "click", ids: string[], viewerId: string | null) {
  const valid = [...new Set(ids.filter((id) => ID_PATTERN.test(id)))].slice(0, 24);
  if (valid.length === 0) return;
  if (kind === "impression") {
    await sql`
      update promotions set impressions = impressions + 1
      where id = any (${valid}::uuid[]) and status = 'paid' and starts_at <= now() and ends_at > now()
        and user_id is distinct from ${viewerId}`;
  } else {
    await sql`
      update promotions set clicks = clicks + 1
      where id = any (${valid}::uuid[]) and status = 'paid' and starts_at <= now() and ends_at > now()
        and user_id is distinct from ${viewerId}`;
  }
}

// Where a listing's promotion stands, for its seller.
export type ListingPromotion = {
  // The end of the paid days, the last if several follow one another; null when not promoted.
  until: Date | null;
  // Whether it is in the strip right now (and not only paid for days that start later).
  live: boolean;
  // The code of a transfer the seller said is made and that is still being checked.
  waiting: string | null;
  // All its promotions together: how many times its card was seen in the strip and opened from it.
  impressions: number;
  clicks: number;
};

export async function getListingPromotions(listingIds: string[]): Promise<Map<string, ListingPromotion>> {
  const ids = listingIds.filter((id) => ID_PATTERN.test(id));
  if (ids.length === 0) return new Map();
  const rows = await sql`
    select listing_id,
           max(ends_at) filter (where status = 'paid' and ends_at > now()) as until,
           bool_or(status = 'paid' and starts_at <= now() and ends_at > now()) as live,
           min(reference) filter (where status = 'claimed') as waiting,
           coalesce(sum(impressions), 0)::int as impressions,
           coalesce(sum(clicks), 0)::int as clicks
    from promotions where listing_id = any (${ids}::uuid[])
    group by listing_id`;
  return new Map(
    rows.map((row) => [
      row.listing_id as string,
      {
        until: row.until ? new Date(row.until) : null,
        live: row.live === true,
        waiting: row.waiting ?? null,
        impressions: row.impressions,
        clicks: row.clicks,
      },
    ]),
  );
}

const untilFormat = new Intl.DateTimeFormat("bg-BG", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Sofia",
});

// The same, as the seller's PromoteListing takes it, with the end written out in Sofia's time.
export function promotionState(promotion: ListingPromotion | undefined) {
  if (!promotion) return null;
  return { ...promotion, until: promotion.until ? untilFormat.format(promotion.until) : null };
}

// The promotions sellers say they have paid for, for the administrator: those still to be checked
// first, oldest first, so none is forgotten; then the others, latest first.
export async function listPromotions(limit = 100) {
  const rows = await sql`
    select id, listing_id, listing_title, user_id, username, reference, days, amount, provider, status,
           claimed_at, decided_at, starts_at, ends_at, impressions, clicks,
           (status = 'paid' and starts_at <= now() and ends_at > now()) as live
    from promotions where status <> 'pending'
    order by status = 'claimed' desc,
      case when status = 'claimed' then claimed_at end asc,
      decided_at desc nulls last
    limit ${limit}`;
  return rows.map((row) => ({
    id: row.id as string,
    listingId: row.listing_id as string | null,
    listingTitle: row.listing_title as string,
    userId: row.user_id as string | null,
    username: row.username as string,
    reference: row.reference as string,
    days: row.days as number,
    amount: Number(row.amount),
    provider: row.provider as string,
    status: row.status as PromotionStatus,
    claimedAt: row.claimed_at ? new Date(row.claimed_at) : null,
    startsAt: row.starts_at ? new Date(row.starts_at) : null,
    endsAt: row.ends_at ? new Date(row.ends_at) : null,
    live: row.live === true,
    impressions: row.impressions as number,
    clicks: row.clicks as number,
  }));
}

// The figures at the top of "ТОП обяви": how many listings are in the strip now, how many
// transfers wait to be checked, and what the confirmed promotions brought in.
export async function getPromotionTotals() {
  const [row] = await sql`
    select count(distinct listing_id) filter (where status = 'paid' and starts_at <= now() and ends_at > now())::int as live,
           count(*) filter (where status = 'claimed')::int as waiting,
           coalesce(sum(amount) filter (where status = 'paid'), 0) as earned
    from promotions`;
  return { live: row.live as number, waiting: row.waiting as number, earned: Number(row.earned) };
}
