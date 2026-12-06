import type { Metadata } from "next";
import { notFound } from "next/navigation";
import BankDetailsForm from "@/components/payments/BankDetailsForm";
import PromoteListing from "@/components/promotions/PromoteListing";
import PromotionPlansForm from "@/components/promotions/PromotionPlansForm";
import PromotionsList from "@/components/promotions/PromotionsList";
import { getAdmin } from "@/lib/admin";
import { formatAmount } from "@/lib/format";
import { getBankDetails } from "@/lib/payments/bankDetails";
import { getPromotionTotals, listPromotions, previewPromotionTransfers } from "@/lib/promotions";
import { getPromotionSettings } from "@/lib/promotions/plans";

export const metadata: Metadata = {
  title: "ТОП обяви",
};

const card = "rounded-2xl border border-black/5 bg-white p-5 sm:p-6";
const dateFormat = new Intl.DateTimeFormat("bg-BG", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Sofia",
});

// Paid promotion of listings: the periods and prices, the bank account they are paid to (the same
// as for paid listings), the transfers to check, and how each promotion did.
export default async function AdminPromotions() {
  if (!(await getAdmin())) notFound();
  const [settings, bank, promotions, totals, preview] = await Promise.all([
    getPromotionSettings(),
    getBankDetails(),
    listPromotions(),
    getPromotionTotals(),
    previewPromotionTransfers(),
  ]);

  return (
    <div className="space-y-4">
      <section className={card}>
        <h1 className="text-2xl font-bold text-brand-ink sm:text-3xl">ТОП обяви</h1>
        <p className="mt-1 text-sm text-brand-ink/60">
          Продавачът избира период, плаща с банков превод с уникално основание и натиска „Преведи“. Обявата излиза
          най-отгоре, в „ТОП обяви“ над всички обяви, едва когато потвърдиш превода, и слиза оттам сама в края на
          периода. Подредбата е по реда на плащане: платилият пръв стои пръв и новите не го изместват.
        </p>
        <dl className="mt-5 grid grid-cols-3 gap-3 text-center">
          {[
            { label: "Активни сега", value: String(totals.live) },
            { label: "За проверка", value: String(totals.waiting) },
            { label: "Приходи", value: formatAmount(totals.earned) },
          ].map(({ label, value }) => (
            <div key={label} className="rounded-xl bg-brand-rose/5 p-3">
              <dt className="text-xs text-brand-ink/60">{label}</dt>
              <dd className="mt-1 text-lg font-bold text-brand-ink">{value}</dd>
            </div>
          ))}
        </dl>

        {/* The button sellers see under their listing, as it is set now. It opens the same window,
            with a made-up code, and nothing is written down. */}
        {/* The words on the left and the button on the right; one under the other on phones. */}
        <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-dashed border-brand-rose/30 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-brand-ink">Преглед: така го вижда продавачът</h2>
            <p className="mt-0.5 text-xs text-brand-ink/60">
              Натисни бутона, за да видиш прозореца. Нищо не се записва.
            </p>
          </div>
          <PromoteListing listingId="" plans={settings.plans} enabled state={null} preview={preview} className="shrink-0 sm:w-56" />
        </div>

        <PromotionPlansForm settings={settings} />
      </section>

      <section className={card}>
        <h2 className="text-xl font-bold text-brand-ink">Банкова сметка</h2>
        <p className="mt-1 text-sm text-brand-ink/60">
          Същата сметка като за платените обяви в „Плащания“ – промяната тук важи и там.
        </p>
        <BankDetailsForm details={bank} />
      </section>

      <section className={card}>
        <h2 className="text-xl font-bold text-brand-ink">Преводи и статистика</h2>
        <p className="mt-1 text-sm text-brand-ink/60">
          Потърси кода (KP…) в основанието на входящите преводи: „Потвърди“, ако парите са дошли – обявата излиза
          най-отгоре веднага; „Не е платено“, ако не са. При всеки ТОП се вижда колко пъти е показана в лентата и
          колко пъти е отворена от нея.
        </p>
        <PromotionsList
          promotions={promotions.map((promotion) => ({
            id: promotion.id,
            listingId: promotion.listingId,
            listingTitle: promotion.listingTitle,
            userId: promotion.userId,
            username: promotion.username,
            reference: promotion.reference,
            days: promotion.days,
            amount: promotion.amount,
            status: promotion.status,
            claimed: promotion.claimedAt && dateFormat.format(promotion.claimedAt),
            period:
              promotion.startsAt && promotion.endsAt
                ? `${dateFormat.format(promotion.startsAt)} – ${dateFormat.format(promotion.endsAt)}`
                : null,
            live: promotion.live,
            impressions: promotion.impressions,
            clicks: promotion.clicks,
          }))}
        />
      </section>
    </div>
  );
}
