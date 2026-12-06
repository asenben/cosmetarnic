import type { Transfer } from "@/components/payments/BankTransferDetails";
import { formatPrice } from "@/lib/format";
import { formatIban, getBankDetails, hasBankDetails, type BankDetails } from "@/lib/payments/bankDetails";
import { openBankPayment } from "@/lib/payments/bankTransfer";
import { getListingFee } from "@/lib/payments/canCreateListing";

// Also used for paying for a promotion (see src/lib/promotions), which goes to the same account.
export const transferRows = (bank: BankDetails, amount: number, reference: string) => [
  { label: "Получател", value: bank.recipient },
  { label: "IBAN", value: formatIban(bank.iban), copy: bank.iban },
  ...(bank.bic ? [{ label: "BIC", value: bank.bic, copy: bank.bic }] : []),
  { label: "Сума", value: formatPrice(amount), copy: amount.toFixed(2) },
  { label: "Основание", value: reference, highlight: true },
];

// What the window past the free listings shows a seller about paying: the account and their own
// code for the transfer, or that a transfer of theirs is still being checked.
export async function transferFor(user: { id: string; username: string }): Promise<Transfer> {
  const bank = await getBankDetails();
  if (!hasBankDetails(bank)) return { state: "missing" };
  const { payment, waiting } = await openBankPayment(user);
  if (waiting) return { state: "waiting", reference: payment.reference };
  return { state: "open", paymentId: payment.id, rows: transferRows(bank, payment.amount, payment.reference) };
}

// The same, for the administrator's preview, with a made-up code and nothing written down.
export async function previewTransfer(): Promise<Transfer> {
  const [bank, fee] = await Promise.all([getBankDetails(), getListingFee()]);
  if (!hasBankDetails(bank)) return { state: "missing" };
  return { state: "open", paymentId: null, rows: transferRows(bank, fee.price, "KZ7F3K9QA") };
}
