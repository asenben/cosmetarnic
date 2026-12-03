"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatPrice } from "@/lib/format";

type Payment = {
  id: string;
  userId: string | null;
  username: string;
  // The listing it paid for, once published.
  listingId: string | null;
  reference: string;
  amount: number;
  status: "pending" | "claimed" | "paid" | "unpaid";
  // When the seller said it was made, already written out on the server in Sofia's time.
  date: string;
};

const badges = {
  claimed: { label: "За проверка", className: "bg-amber-100 text-amber-800" },
  paid: { label: "Платено", className: "bg-emerald-50 text-emerald-700" },
  unpaid: { label: "Не е платено", className: "bg-red-50 text-red-700" },
};

const button =
  "h-8 cursor-pointer rounded-lg border px-3 text-xs font-semibold transition-colors disabled:cursor-default disabled:opacity-60";

// The transfers sellers say they have made, in "Плащания", for the administrator to check against
// the bank. A transfer marked as unpaid by mistake can still be confirmed when its money comes.
export default function BankPaymentsList({ payments }: { payments: Payment[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();

  const decide = async ({ id, reference, username }: Payment, paid: boolean) => {
    const question = paid
      ? `Потвърждаваш ли, че преводът с основание ${reference} от ${username} е получен?`
      : `Преводът с основание ${reference} от ${username} не е получен? Обявата, платена с него, ще бъде скрита.`;
    if (!window.confirm(question)) return;
    setBusy(id);
    setError(undefined);
    try {
      const response = await fetch(`/api/admin/bank-payments/${id}`, {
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

  if (payments.length === 0) {
    return <p className="py-8 text-center text-sm text-brand-ink/60">Още няма преводи.</p>;
  }

  return (
    <>
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-600">
          {error}
        </p>
      )}
      <ul className="mt-3 divide-y divide-black/5">
        {payments.map((payment) => {
          const { id, userId, username, listingId, reference, amount, status, date } = payment;
          const badge = status === "pending" ? undefined : badges[status];
          return (
            <li key={id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-3 text-sm">
              <div className="min-w-0">
                {userId ? (
                  <Link href={`/admin/users/${userId}`} className="truncate font-semibold text-brand-rose hover:underline">
                    {username}
                  </Link>
                ) : (
                  <span className="truncate font-semibold text-brand-ink/60">{username} (изтрит профил)</span>
                )}
                <p className="text-brand-ink/60">
                  <span className="font-mono font-semibold text-brand-ink">{reference}</span> ·{" "}
                  <span className="font-bold text-brand-ink">{formatPrice(amount)}</span> · {date}
                  {listingId && (
                    <>
                      {" · "}
                      <Link href={`/product/${listingId}`} className="text-brand-rose hover:underline">
                        обявата
                      </Link>
                    </>
                  )}
                </p>
              </div>
              <span className="flex shrink-0 flex-wrap items-center gap-2">
                {badge && (
                  <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${badge.className}`}>{badge.label}</span>
                )}
                {status !== "paid" && userId && (
                  <button
                    type="button"
                    disabled={busy !== undefined}
                    onClick={() => decide(payment, true)}
                    className={`${button} border-emerald-600 text-emerald-700 hover:bg-emerald-50`}
                  >
                    {busy === id ? "…" : "Потвърди"}
                  </button>
                )}
                {status === "claimed" && userId && (
                  <button
                    type="button"
                    disabled={busy !== undefined}
                    onClick={() => decide(payment, false)}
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
