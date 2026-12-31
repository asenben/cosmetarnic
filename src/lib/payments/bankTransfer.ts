import { randomInt } from "node:crypto";
import { sql } from "@/lib/db";
import { getListingFee } from "@/lib/payments/canCreateListing";

// Paying by bank transfer for a listing past the free ones, with no payment service in between.
// The seller is shown the account, the amount and a code of their own to write in the transfer's
// description. Once they say they have paid, they may fill in and publish the listing, but it stays
// hidden from everybody else ('awaiting_payment') until the administrator has found the code among
// the transfers in the bank and confirmed it; then it goes on sale. When the money has not come,
// it stays hidden ('archived'). The seller is told either way (see notifySeller.ts).
//
// A transfer goes 'pending' (shown) → 'claimed' (the seller says it is paid) → 'paid' or 'unpaid'.

export type BankPaymentStatus = "pending" | "claimed" | "paid" | "unpaid";

export type BankPayment = {
  id: string;
  reference: string;
  amount: number;
  status: BankPaymentStatus;
  createdAt: Date;
};

// The code starts with "KZ" for Козметарник, followed by letters and digits that cannot be taken
// for one another (no 0 and O, no 1 and I).
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newReference = () => "KZ" + Array.from({ length: 7 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");

const toPayment = (row: Record<string, unknown>): BankPayment => ({
  id: row.id as string,
  reference: row.reference as string,
  amount: Number(row.amount),
  status: row.status as BankPaymentStatus,
  createdAt: new Date(row.created_at as string),
});

// What the payment page shows the seller. A seller with a transfer still being checked is told
// so instead, as only one may be waiting at a time. Otherwise the transfer they were already shown
// is given again, with the same code and amount, so that one already on its way still counts.
export async function openBankPayment(
  user: { id: string; username: string },
): Promise<{ payment: BankPayment; waiting: boolean }> {
  const [open] = await sql`
    select id, reference, amount, status, created_at from bank_payments
    where user_id = ${user.id} and status in ('claimed', 'pending')
    order by status = 'claimed' desc, created_at desc limit 1`;
  if (open) return { payment: toPayment(open), waiting: open.status === "claimed" };

  const { price } = await getListingFee();
  // A code that is already taken is drawn again; with 32^7 codes that is all but impossible.
  for (let attempt = 0; attempt < 5; attempt++) {
    const [created] = await sql`
      insert into bank_payments (user_id, username, reference, amount)
      values (${user.id}, ${user.username}, ${newReference()}, ${price})
      on conflict (reference) do nothing
      returning id, reference, amount, status, created_at`;
    if (created) return { payment: toPayment(created), waiting: false };
  }
  throw new Error("No free payment code could be drawn");
}

// The seller says the transfer is made: it waits for the administrator, and the seller gets one
// paid listing right away, to fill in; it is shown to others once the transfer is confirmed. Answers false when it is not theirs to claim, or another one of theirs
// is still being checked.
export async function claimBankPayment(userId: string, paymentId: string) {
  try {
    const rows = await sql`
      with claimed as (
        update bank_payments set status = 'claimed', claimed_at = now()
        where id = ${paymentId} and user_id = ${userId} and status = 'pending'
        returning user_id
      )
      update users u set listing_credits = listing_credits + 1
      from claimed where u.id = claimed.user_id
      returning u.id`;
    return rows.length > 0;
  } catch (error) {
    // Another transfer of theirs is already waiting (bank_payments_one_claimed).
    if ((error as { code?: string }).code === "23505") return false;
    throw error;
  }
}

// Writes down which transfer a paid listing was published with, and goes on with it from there:
// the listing goes on sale at once when the transfer is already confirmed, or when there is none
// (a paid listing the administrator added by hand); otherwise it waits hidden for the confirmation.
// Called with a listing past the free ones, made as 'awaiting_payment', right after it is saved.
export async function attachListing(userId: string, listingId: string) {
  const [payment] = await sql`
    update bank_payments set listing_id = ${listingId}
    where id = (
      select id from bank_payments
      where user_id = ${userId} and status in ('claimed', 'paid') and listing_id is null
      order by claimed_at limit 1
    )
    returning status`;
  if (payment?.status !== "claimed") {
    await sql`update listings set status = 'active' where id = ${listingId} and status = 'awaiting_payment'`;
  }
}

// The administrator found the transfer in the bank: the listing it paid for goes on sale, also
// one hidden because the transfer was marked unpaid before and the money came late. One marked
// unpaid before the seller published anything gets its paid listing back.
export async function confirmBankPayment(paymentId: string) {
  const [before] = await sql`
    update bank_payments b set status = 'paid', decided_at = now()
    from (select id, status from bank_payments where id = ${paymentId}) old
    where b.id = old.id and old.status in ('claimed', 'unpaid')
    returning old.status as old_status, b.user_id, b.listing_id`;
  if (!before) return false;
  if (before.listing_id) {
    await sql`
      update listings set status = 'active'
      where id = ${before.listing_id} and status in ('awaiting_payment', 'archived')`;
  } else if (before.old_status === "unpaid" && before.user_id) {
    await sql`update users set listing_credits = listing_credits + 1 where id = ${before.user_id}`;
  }
  return true;
}

// The administrator did not find the transfer. The listing it paid for stays hidden (archived;
// one published before the listings waited for the confirmation is hidden now), or, when the
// seller has not published it yet, the paid listing is taken back.
export async function rejectBankPayment(paymentId: string) {
  const [payment] = await sql`
    update bank_payments set status = 'unpaid', decided_at = now()
    where id = ${paymentId} and status = 'claimed'
    returning user_id, listing_id`;
  if (!payment) return false;
  if (payment.listing_id) {
    await sql`
      update listings set status = 'archived'
      where id = ${payment.listing_id} and status in ('active', 'awaiting_payment')`;
  } else if (payment.user_id) {
    await sql`update users set listing_credits = greatest(0, listing_credits - 1) where id = ${payment.user_id}`;
  }
  return true;
}

// The figures at the top of "Плащания": how many transfers wait to be checked, how many listings
// sellers have paid for and not published yet, and what the confirmed transfers brought in.
export async function getBankPaymentTotals() {
  const [row] = await sql`
    select (select count(*)::int from bank_payments where status = 'claimed') as waiting,
           (select coalesce(sum(listing_credits), 0)::int from users) as credits,
           (select coalesce(sum(amount), 0) from bank_payments where status = 'paid') as earned`;
  return { waiting: row.waiting as number, credits: row.credits as number, earned: Number(row.earned) };
}

// The transfers sellers say they have made, for the administrator: those still to be checked
// first, oldest first, so none is forgotten; then the checked ones, latest first.
export async function listBankPayments(limit = 100) {
  const rows = await sql`
    select id, user_id, username, reference, amount, status, created_at, claimed_at, decided_at, listing_id
    from bank_payments where status <> 'pending'
    order by status = 'claimed' desc,
      case when status = 'claimed' then claimed_at end asc,
      decided_at desc
    limit ${limit}`;
  return rows.map((row) => ({
    ...toPayment(row),
    userId: row.user_id as string | null,
    username: row.username as string,
    listingId: row.listing_id as string | null,
    claimedAt: new Date(row.claimed_at as string),
    decidedAt: row.decided_at ? new Date(row.decided_at as string) : undefined,
  }));
}
