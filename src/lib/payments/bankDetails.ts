import { cache } from "react";
import { sql } from "@/lib/db";
import { BANK_LIMITS, EMPTY_BANK_DETAILS, isValidBic, isValidIban, type BankDetails, type BankErrors } from "@/lib/payments/iban";

export { formatIban, type BankDetails } from "@/lib/payments/iban";

export type BankResult = { ok: true } | { ok: false; errors: BankErrors };

// The bank account that paid listings are paid to, as the administrator set it in "Плащания".
// Kept as one value in the settings table. The seller is shown it on the payment page.
export const getBankDetails = cache(async (): Promise<BankDetails> => {
  const [row] = await sql`select value from settings where key = 'bank_details'`;
  // Only the fields in use: a bank name saved before is left out.
  const stored = (row?.value ?? {}) as Partial<BankDetails>;
  return {
    recipient: stored.recipient ?? EMPTY_BANK_DETAILS.recipient,
    iban: stored.iban ?? EMPTY_BANK_DETAILS.iban,
    bic: stored.bic ?? EMPTY_BANK_DETAILS.bic,
  };
});

// Whether there is an account to pay to at all.
export const hasBankDetails = (details: BankDetails) => Boolean(details.recipient && details.iban);

// Saves the administrator's changes. The recipient and the IBAN are required; the BIC can be left
// out, as a transfer in euro within the EU does not need it, though some banks still ask for it.
export async function setBankDetails(input: Record<string, unknown>): Promise<BankResult> {
  const text = (value: unknown) => (typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "");
  const code = (value: unknown) => text(value).replace(/\s/g, "").toUpperCase();

  const details: BankDetails = {
    recipient: text(input.recipient),
    iban: code(input.iban),
    bic: code(input.bic),
  };

  const errors: BankErrors = {};
  if (details.recipient.length < 2 || details.recipient.length > BANK_LIMITS.recipient) {
    errors.recipient = `Въведи от 2 до ${BANK_LIMITS.recipient} знака.`;
  }
  if (!isValidIban(details.iban)) errors.iban = "Този IBAN не е валиден.";
  if (details.bic && !isValidBic(details.bic)) errors.bic = "BIC се състои от 8 или 11 букви и цифри.";
  if (Object.keys(errors).length > 0) return { ok: false, errors };

  await sql`
    insert into settings (key, value) values ('bank_details', ${JSON.stringify(details)}::jsonb)
    on conflict (key) do update set value = excluded.value`;
  return { ok: true };
}
