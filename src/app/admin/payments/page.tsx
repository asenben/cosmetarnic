import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import BankDetailsForm from "@/components/payments/BankDetailsForm";
import BankPaymentsList from "@/components/payments/BankPaymentsList";
import PaymentPreview from "@/components/payments/PaymentPreview";
import UpgradePlanForm from "@/components/payments/UpgradePlanForm";
import { getAdmin } from "@/lib/admin";
import { getBankDetails } from "@/lib/payments/bankDetails";
import { listBankPayments } from "@/lib/payments/bankTransfer";
import { getListingFee, listPaidSellers } from "@/lib/payments/canCreateListing";
import { previewTransfer } from "@/lib/payments/transferDetails";

export const metadata: Metadata = {
  title: "Плащания",
};

const card = "rounded-2xl border border-black/5 bg-white p-5 sm:p-6";
const dateFormat = new Intl.DateTimeFormat("bg-BG", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Sofia",
});

// The paid listings and the bank account they are paid to, for the administrator to edit, the
// transfers sellers say they have made, and the sellers who have paid for listings they have not
// published yet.
export default async function AdminPayments() {
  if (!(await getAdmin())) notFound();
  const [fee, bank, transfers, sellers, preview] = await Promise.all([
    getListingFee(),
    getBankDetails(),
    listBankPayments(),
    listPaidSellers(),
    previewTransfer(),
  ]);

  return (
    <div className="space-y-4">
      <section className={card}>
        <h1 className="text-2xl font-bold text-brand-ink sm:text-3xl">Плащания</h1>
        <p className="mt-1 text-sm text-brand-ink/60">
          Платени обяви. Когато продавач има толкова обяви, колкото са безплатните, и започне да качва следващата,
          вижда прозорец с това описание и цената, която плаща по банков път.
        </p>
        <UpgradePlanForm fee={fee} />
        <PaymentPreview
          limit={fee.freeListings}
          fee={{ title: fee.title, description: fee.description, price: fee.price }}
          transfer={preview}
        />
      </section>

      <section className={card}>
        <h2 className="text-xl font-bold text-brand-ink">Банкова сметка</h2>
        <p className="mt-1 text-sm text-brand-ink/60">
          Сметката, която продавачът вижда, за да плати. Към нея получава и свой код, който пише в основанието на
          превода. Щом натисне „Платих“, може веднага да качи обявата.
        </p>
        <BankDetailsForm details={bank} />
      </section>

      <section className={card}>
        <h2 className="text-xl font-bold text-brand-ink">Преводи</h2>
        <p className="mt-1 text-sm text-brand-ink/60">
          Преводите, за които продавачите казват, че са платили. Потърси кода в основанието на входящите преводи в
          банката: „Потвърди“, ако парите са дошли, „Не е платено“, ако не са – тогава обявата се скрива.
        </p>
        <BankPaymentsList
          payments={transfers.map((payment) => ({
            id: payment.id,
            userId: payment.userId,
            username: payment.username,
            listingId: payment.listingId,
            reference: payment.reference,
            amount: payment.amount,
            status: payment.status,
            date: dateFormat.format(payment.claimedAt),
          }))}
        />
      </section>

      <section className={card}>
        <h2 className="text-xl font-bold text-brand-ink">Платени и още некачени обяви ({sellers.length})</h2>
        <p className="mt-1 text-sm text-brand-ink/60">
          Платената обява се добавя, щом продавачът натисне „Платих“. Може да се добави или махне и ръчно от
          страницата на продавача в „Потребители“. Всяка качена обява над безплатните изразходва по една.
        </p>
        {sellers.length > 0 ? (
          <ul className="mt-3 divide-y divide-black/5">
            {sellers.map(({ id, username, credits }) => (
              <li key={id} className="flex items-center justify-between gap-3 py-3 text-sm">
                <Link href={`/admin/users/${id}`} className="min-w-0 truncate font-semibold text-brand-rose hover:underline">
                  {username}
                </Link>
                <span className="shrink-0 text-brand-ink/60">
                  {credits} {credits === 1 ? "платена обява" : "платени обяви"}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-8 text-center text-sm text-brand-ink/60">Няма продавачи с платени обяви, които чакат качване.</p>
        )}
      </section>
    </div>
  );
}
