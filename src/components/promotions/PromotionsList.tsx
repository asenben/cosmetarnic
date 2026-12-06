"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Eye, MousePointerClick } from "lucide-react";
import { formatPrice } from "@/lib/format";

type Promotion = {
  id: string;
  listingId: string | null;
  listingTitle: string;
  userId: string | null;
  username: string;
  reference: string;
  days: number;
  amount: number;
  status: "pending" | "claimed" | "paid" | "unpaid";
  // Already written out on the server in Sofia's time.
  claimed: string | null;
  period: string | null;
  // Whether it is in the strip right now.
  live: boolean;
  impressions: number;
  clicks: number;
};

const badges = {
  claimed: { label: "За проверка", className: "bg-amber-100 text-amber-800" },
  paid: { label: "Платено", className: "bg-emerald-50 text-emerald-700" },
  unpaid: { label: "Не е платено", className: "bg-red-50 text-red-700" },
};

const button =
  "h-8 cursor-pointer rounded-lg border px-3 text-xs font-semibold transition-colors disabled:cursor-default disabled:opacity-60";

// The promotions sellers say they have paid for, in "ТОП обяви", for the administrator to check
// against the bank, with how often each was seen and opened while it ran.
export default function PromotionsList({ promotions }: { promotions: Promotion[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();

  const decide = async ({ id, reference, username }: Promotion, paid: boolean) => {
    const question = paid
      ? `Потвърждаваш ли, че преводът с основание ${reference} от ${username} е получен? Обявата излиза най-отгоре веднага, а продавачът получава разписка по имейл.`
      : `Преводът с основание ${reference} от ${username} не е получен? Обявата няма да излезе най-отгоре.`;
    if (!window.confirm(question)) return;
    setBusy(id);
    setError(undefined);
    try {
      const response = await fetch(`/api/admin/promotions/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paid }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        setError(result.message ?? "Нещо се обърка. Опитай отново след малко.");
      }
      router.refresh();
    } catch {
      setError("Нещо се обърка. Провери връзката си и опитай отново.");
    }
    setBusy(undefined);
  };

  if (promotions.length === 0) {
    return <p className="py-8 text-center text-sm text-brand-ink/60">Още няма заявени ТОП обяви.</p>;
  }

  return (
    <>
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-600">
          {error}
        </p>
      )}
      <ul className="mt-3 divide-y divide-black/5">
        {promotions.map((promotion) => {
          const { id, listingId, listingTitle, userId, username, reference, days, amount, status } = promotion;
          const badge = status === "pending" ? undefined : badges[status];
          return (
            <li key={id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-3 text-sm">
              <div className="min-w-0 space-y-0.5">
                <p className="truncate">
                  {listingId ? (
                    <Link href={`/product/${listingId}`} className="font-semibold text-brand-ink hover:text-brand-rose">
                      {listingTitle}
                    </Link>
                  ) : (
                    <span className="font-semibold text-brand-ink/60">{listingTitle} (изтрита обява)</span>
                  )}
                  {" · "}
                  {userId ? (
                    <Link href={`/admin/users/${userId}`} className="text-brand-rose hover:underline">
                      {username}
                    </Link>
                  ) : (
                    <span className="text-brand-ink/60">{username}</span>
                  )}
                </p>
                <p className="text-brand-ink/60">
                  <span className="font-mono font-semibold text-brand-ink">{reference}</span> ·{" "}
                  <span className="font-bold text-brand-ink">{formatPrice(amount)}</span> · {days}{" "}
                  {days === 1 ? "ден" : "дни"}
                  {promotion.claimed && <> · {promotion.claimed}</>}
                </p>
                {promotion.period && (
                  <p className="flex flex-wrap items-center gap-x-3 text-xs text-brand-ink/60">
                    <span className={promotion.live ? "font-semibold text-emerald-700" : ""}>
                      {promotion.live ? "Активна: " : ""}
                      {promotion.period}
                    </span>
                    <span className="flex items-center gap-1">
                      <Eye className="size-3.5" aria-hidden />
                      {promotion.impressions}
                    </span>
                    <span className="flex items-center gap-1">
                      <MousePointerClick className="size-3.5" aria-hidden />
                      {promotion.clicks}
                    </span>
                  </p>
                )}
              </div>
              <span className="flex shrink-0 flex-wrap items-center gap-2">
                {badge && (
                  <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${badge.className}`}>{badge.label}</span>
                )}
                {(status === "claimed" || status === "unpaid") && (
                  <button
                    type="button"
                    disabled={busy !== undefined}
                    onClick={() => decide(promotion, true)}
                    className={`${button} border-emerald-600 text-emerald-700 hover:bg-emerald-50`}
                  >
                    {busy === id ? "…" : "Потвърди"}
                  </button>
                )}
                {status === "claimed" && (
                  <button
                    type="button"
                    disabled={busy !== undefined}
                    onClick={() => decide(promotion, false)}
                    className={`${button} border-red-300 text-red-700 hover:bg-red-50`}
                  >
                    Не е платено
                  </button>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </>
  );
}
