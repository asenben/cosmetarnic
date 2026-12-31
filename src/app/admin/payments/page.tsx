import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import BankDetailsForm from "@/components/payments/BankDetailsForm";
import BankPaymentsList from "@/components/payments/BankPaymentsList";
import PaymentPreview from "@/components/payments/PaymentPreview";
import UpgradePlanForm from "@/components/payments/UpgradePlanForm";
import { getAdmin } from "@/lib/admin";
import { getBankDetails } from "@/lib/payments/bankDetails";
import { formatAmount } from "@/lib/format";
import { getBankPaymentTotals, listBankPayments } from "@/lib/payments/bankTransfer";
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
  const [fee, bank, transfers, sellers, preview, totals] = await Promise.all([
    getListingFee(),
    getBankDetails(),
    listBankPayments(),
    listPaidSellers(),
    previewTransfer(),
    getBankPaymentTotals(),
  ]);

  return (
    <div className="space-y-4">
      <section className={card}>
        <h1 className="text-2xl font-bold text-brand-ink sm:text-3xl">Плащания</h1>
        <p className="mt-1 text-sm text-brand-ink/60">
          Платени обяви. Когато продавач има толкова обяви, колкото са безплатните, и започне да качва следващата,
          вижда прозорец с цената и банковата сметка, по която да я плати.
        </p>
        <dl className="mt-5 grid grid-cols-3 gap-3 text-center">
          {[
            { label: "За проверка", value: String(totals.waiting) },
            { label: "Платени, некачени", value: String(totals.credits) },
            { label: "Приходи", value: formatAmount(totals.earned) },
          ].map(({ label, value }) => (
            <div key={label} className="rounded-xl bg-brand-rose/5 p-3">
              <dt className="text-xs text-brand-ink/60">{label}</dt>
              <dd className="mt-1 text-lg font-bold text-brand-ink">{value}</dd>
            </div>
          ))}
        </dl>

        {/* The same as in "ТОП обяви": the words on the left and the button on the right; one under
            the other on phones. */}
        <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-dashed border-brand-rose/30 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-brand-ink">Преглед: така го вижда продавачът</h2>
            <p className="mt-0.5 text-xs text-brand-ink/60">
              Прозорецът след безплатните обяви, с измислен код. Нищо не се записва.
            </p>
          </div>
          <div className="shrink-0 sm:w-56">
            <PaymentPreview fee={{ title: fee.title }} limit={fee.freeListings} transfer={preview} />
          </div>
        </div>

        <UpgradePlanForm fee={fee} />
      </section>

      <section className={card}>
        <h2 className="text-xl font-bold text-brand-ink">Банкова сметка</h2>
        <p className="mt-1 text-sm text-brand-ink/60">
          Сметката, която продавачът вижда, за да плати. Към нея получава и свой код, който пише в основанието на
          превода. Щом натисне „Преведи“, може да попълни обявата, но тя става видима за всички чак когато потвърдиш
          превода.
        </p>
        <BankDetailsForm details={bank} />
      </section>

      <section className={card}>
        <h2 className="text-xl font-bold text-brand-ink">Преводи</h2>
        <p className="mt-1 text-sm text-brand-ink/60">
          Преводите, за които продавачите казват, че са платили. Потърси кода в основанието на входящите преводи в
          банката: „Потвърди“, ако парите са дошли – тогава обявата става видима; „Не е платено“, ако не са – тогава
          остава скрита. Продавачът получава известие и в двата случая.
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
          Платената обява се добавя, щом продавачът натисне „Преведи“. Може да се добави или махне и ръчно от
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
