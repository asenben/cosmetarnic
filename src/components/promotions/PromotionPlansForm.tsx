"use client";

import { useRouter } from "next/navigation";
import { useState, type SubmitEvent } from "react";
import { CircleCheck } from "lucide-react";
import type { PlanErrors, PromotionSettings } from "@/lib/promotions/plans";

const field =
  "h-11 w-full rounded-xl border border-black/10 bg-white px-3.5 text-sm text-brand-ink transition-colors outline-none focus:border-brand-rose aria-invalid:border-red-500";

// The form in "ТОП обяви" where the administrator sets whether promotion is offered, and the
// three periods with their prices.
export default function PromotionPlansForm({ settings }: { settings: PromotionSettings }) {
  const router = useRouter();
  const [errors, setErrors] = useState<PlanErrors>({});
  const [message, setMessage] = useState<string>();
  const [status, setStatus] = useState<"idle" | "saving" | "saved">("idle");

  const onSubmit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (status === "saving") return;
    const data = new FormData(event.currentTarget);
    setStatus("saving");
    setMessage(undefined);
    try {
      const response = await fetch("/api/admin/promotion-plans", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...Object.fromEntries(data), enabled: data.get("enabled") === "on" }),
      });
      if (response.ok) {
        setErrors({});
        setStatus("saved");
        router.refresh();
        return;
      }
      const result = await response.json().catch(() => ({}));
      setErrors(result.errors ?? {});
      setMessage(result.message ?? "Нещо се обърка. Опитай отново след малко.");
    } catch {
      setMessage("Нещо се обърка. Провери връзката си и опитай отново.");
    }
    setStatus("idle");
  };

  const label = (text: string, error?: string) => (
    <span className="mb-1.5 flex items-baseline justify-between gap-3 text-sm font-semibold text-brand-ink">
      {text}
      {error && (
        <span role="alert" className="text-xs font-normal text-red-600">
          {error}
        </span>
      )}
    </span>
  );

  return (
    <form noValidate onSubmit={onSubmit} onChange={() => status === "saved" && setStatus("idle")} className="mt-5 space-y-5">
      <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-brand-rose/5 p-4">
        <input
          type="checkbox"
          name="enabled"
          defaultChecked={settings.enabled}
          className="mt-0.5 size-4 shrink-0 cursor-pointer accent-brand-rose"
        />
        <span className="text-sm">
          <span className="block font-semibold text-brand-ink">ТОП обявите са включени</span>
          <span className="block text-brand-ink/60">
            Докато е изключено, продавачите не виждат бутона „Изведи най-отгоре“. Вече платените остават най-отгоре до края на периода си.
          </span>
        </span>
      </label>

      <div className="space-y-3">
        {settings.plans.map((plan, index) => (
          <div key={index} className="grid grid-cols-2 gap-4">
            <label className="block">
              {label(`Период ${index + 1}, в дни`, errors[`days${index}`])}
              <input
                name={`days${index}`}
                inputMode="numeric"
                defaultValue={plan.days}
                aria-invalid={Boolean(errors[`days${index}`])}
                className={field}
              />
            </label>
            <label className="block">
              {label("Цена, в евро", errors[`price${index}`])}
              <input
                name={`price${index}`}
                inputMode="decimal"
                defaultValue={plan.price.toFixed(2).replace(".", ",")}
                aria-invalid={Boolean(errors[`price${index}`])}
                className={field}
              />
            </label>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={status === "saving"}
          className={`flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl px-6 text-sm font-semibold text-white transition-colors disabled:cursor-default disabled:opacity-60 ${
            status === "saved" ? "bg-emerald-600" : "bg-brand-rose hover:bg-brand"
          }`}
        >
          {status === "saved" && <CircleCheck className="size-4" aria-hidden />}
          <span role="status">
            {status === "saving" ? "Запазване…" : status === "saved" ? "Промените са запазени" : "Запази промените"}
          </span>
        </button>
        {message && (
          <p role="alert" className="text-sm text-red-600">
            {message}
          </p>
        )}
      </div>
    </form>
  );
}
