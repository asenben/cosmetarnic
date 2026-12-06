"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CircleCheck, Clock, Crown, Eye, MousePointerClick } from "lucide-react";
import AuthModal from "@/components/auth/AuthModal";
import type { Transfer } from "@/components/payments/BankTransferDetails";
import TransferRows from "@/components/payments/TransferRows";
import { formatPrice } from "@/lib/format";

export type PromotionPlanOption = { days: number; price: number };

// Where the listing's promotion stands (see getListingPromotions in src/lib/promotions), with the
// date already written out on the server.
export type PromotionState = {
  until: string | null;
  live: boolean;
  waiting: string | null;
  impressions: number;
  clicks: number;
};

type PromoteListingProps = {
  listingId: string;
  plans: PromotionPlanOption[];
  // Whether the administrator offers promotion at all just now.
  enabled: boolean;
  state: PromotionState | null;
  className?: string;
  // Given in the administrator's preview: what the window shows for each plan, by its days, with a
  // made-up code. Nothing is sent or written down then.
  preview?: Record<number, Transfer>;
};

type Step = { name: "plans" } | { name: "transfer"; transfer: Transfer } | { name: "done" };

const dayWord = (days: number) => (days === 1 ? "ден" : "дни");

// For the seller of a listing: until when it is a TOP listing, how often it has been seen and opened
// in "ТОП обяви", and the button that opens the window for paying to be at the top (or for more days).
export default function PromoteListing({ listingId, plans, enabled, state, className = "", preview }: PromoteListingProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>({ name: "plans" });
  const [days, setDays] = useState(plans[0]?.days ?? 7);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const close = () => {
    setOpen(false);
    // After the panel has slid away, so that it is not seen changing.
    setTimeout(() => {
      setStep({ name: "plans" });
      setError(undefined);
      if (!preview) router.refresh();
    }, 400);
  };

  const request = async (url: string, body?: object) => {
    setBusy(true);
    setError(undefined);
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      const result = await response.json().catch(() => ({}));
      if (response.ok) return result;
      setError(result.message ?? "Нещо се обърка. Опитай отново след малко.");
    } catch {
      setError("Нещо се обърка. Провери връзката си и опитай отново.");
    } finally {
      setBusy(false);
    }
    return null;
  };

  const choose = async () => {
    if (preview) return setStep({ name: "transfer", transfer: preview[days] ?? { state: "missing" } });
    const result = await request("/api/promotions", { listingId, days });
    if (result?.transfer) setStep({ name: "transfer", transfer: result.transfer });
  };

  const claim = async (paymentId: string | null) => {
    // In the preview the window goes on to what the seller sees after "Преведи".
    if (preview) return setStep({ name: "done" });
    if (!paymentId) return;
    if (await request(`/api/promotions/${paymentId}/claim`)) setStep({ name: "done" });
  };

  const primary =
    "flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-brand-rose text-sm font-semibold text-white transition-colors hover:bg-brand disabled:cursor-default disabled:opacity-70";

  return (
    // The button first and where the TOP stands under it, so that the buttons of listings side by
    // side stay in one line whether or not a listing has figures to show.
    <div className={`space-y-2 ${className}`}>
      {enabled && !state?.waiting && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-amber-500/60 bg-amber-50 text-sm font-semibold text-amber-800 transition-colors hover:bg-amber-100"
        >
          <Crown className="size-4 shrink-0" aria-hidden />
          <span className="truncate">{state?.until ? "Удължи ТОП" : "Изведи най-отгоре"}</span>
        </button>
      )}

      {state && (state.until || state.waiting || state.impressions > 0) && (
        <div className="space-y-1 rounded-xl bg-brand-rose/5 px-3 py-2 text-xs text-brand-ink/70">
          {state.until && (
            <p className="flex items-center gap-1.5 font-semibold text-brand-rose">
              <Crown className="size-3.5 shrink-0" aria-hidden />
              {state.live ? "ТОП обява" : "Платен ТОП"} до {state.until}
            </p>
          )}
          {state.waiting && (
            <p className="flex items-center gap-1.5 text-amber-800">
              <Clock className="size-3.5 shrink-0" aria-hidden />
              Проверяваме превода ({state.waiting})
            </p>
          )}
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="flex items-center gap-1" title="Колко пъти обявата е показана в „ТОП обяви“">
              <Eye className="size-3.5" aria-hidden />
              {state.impressions} показвания
            </span>
            <span className="flex items-center gap-1" title="Колко пъти обявата е отворена от „ТОП обяви“">
              <MousePointerClick className="size-3.5" aria-hidden />
              {state.clicks} отваряния
            </span>
          </p>
        </div>
      )}

      <AuthModal open={open} onClose={close} label="ТОП обява">
        <h2 className="px-8 text-center text-2xl font-normal tracking-[0.12em] whitespace-nowrap text-brand-rose uppercase">
          ТОП обява
        </h2>

        {step.name === "plans" && (
          <>
            <p className="mt-4 mb-4 text-center text-xs leading-5 text-brand-ink/60">
              Обявата ти ще стои най-отгоре, в „ТОП обяви“ над всички обяви, през целия период. Новите обяви не
              могат да я изместят.
            </p>
            <fieldset className="space-y-2">
              <legend className="sr-only">Период</legend>
              {plans.map((plan) => (
                <label
                  key={plan.days}
                  className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-black/10 px-4 py-3 text-sm transition-colors has-checked:border-brand-rose has-checked:bg-brand-rose/5"
                >
                  <span className="flex items-center gap-3">
                    <input
                      type="radio"
                      name="plan"
                      checked={days === plan.days}
                      onChange={() => setDays(plan.days)}
                      className="size-4 cursor-pointer accent-brand-rose"
                    />
                    <span className="font-semibold text-brand-ink">
                      {plan.days} {dayWord(plan.days)}
                    </span>
                  </span>
                  <span className="font-bold text-brand-ink">{formatPrice(plan.price)}</span>
                </label>
              ))}
            </fieldset>
            {state?.until && (
              <p className="mt-3 text-xs leading-5 text-brand-ink/60">
                Новите дни се добавят след края на сегашния ТОП ({state.until}), а обявата запазва мястото си.
              </p>
            )}
            <button type="button" disabled={busy} onClick={choose} className={`${primary} mt-4`}>
              {busy ? "Зареждане…" : "Продължи към плащане"}
            </button>
          </>
        )}

        {step.name === "transfer" && step.transfer.state === "missing" && (
          <p role="alert" className="mt-4 rounded-xl bg-red-50 p-4 text-center text-sm text-red-700">
            Плащането по банков път още не е настроено. Опитай отново по-късно.
          </p>
        )}
        {step.name === "transfer" && step.transfer.state === "waiting" && (
          <p role="status" className="mt-4 rounded-xl bg-amber-50 p-4 text-sm leading-6 text-amber-900">
            Проверяваме превода ти с основание{" "}
            <span className="font-mono font-semibold">{step.transfer.reference}</span>. Обявата излиза най-отгоре, щом го
            потвърдим – обикновено до един работен ден.
          </p>
        )}
        {step.name === "transfer" && step.transfer.state === "open" && (
          <div className="mt-4">
            <TransferRows rows={step.transfer.rows} />
            <button
              type="button"
              disabled={busy}
              onClick={() => step.transfer.state === "open" && claim(step.transfer.paymentId)}
              className={`${primary} mt-4`}
            >
              <CircleCheck className="size-4" aria-hidden />
              {busy ? "Изпращане…" : "Преведи"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setStep({ name: "plans" })}
              className="mt-2 w-full cursor-pointer text-center text-xs font-semibold text-brand-ink/60 underline underline-offset-4 hover:text-brand-rose"
            >
              Друг период
            </button>
          </div>
        )}

        {step.name === "done" && (
          <div className="mt-4 text-center">
            <CircleCheck className="mx-auto size-10 text-emerald-600" aria-hidden />
            <p className="mt-3 text-sm leading-6 text-brand-ink/80">
              Благодарим! Обявата излиза най-отгоре, щом потвърдим превода – обикновено до един работен ден.
            </p>
            <button type="button" onClick={close} className={`${primary} mt-4`}>
              Готово
            </button>
          </div>
        )}

        {error && (
          <p role="alert" className="mt-2 text-center text-xs text-red-600">
            {error}
          </p>
        )}
      </AuthModal>
    </div>
  );
}
