"use client";

import { useRouter } from "next/navigation";
import { useState, type SubmitEvent } from "react";
import { CircleCheck } from "lucide-react";
import { BANK_LIMITS, formatIban, type BankDetails, type BankErrors } from "@/lib/payments/iban";

const field =
  "h-11 w-full rounded-xl border border-black/10 bg-white px-3.5 text-sm text-brand-ink transition-colors outline-none placeholder:text-brand-ink/40 focus:border-brand-rose aria-invalid:border-red-500";

// The form in "Плащания" where the administrator sets the bank account that paid listings are
// paid to. The seller is shown it on the payment page, with a code of their own for the transfer.
export default function BankDetailsForm({ details }: { details: BankDetails }) {
  const router = useRouter();
  const [errors, setErrors] = useState<BankErrors>({});
  const [message, setMessage] = useState<string>();
  const [status, setStatus] = useState<"idle" | "saving" | "saved">("idle");

  const onSubmit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (status === "saving") return;
    const data = new FormData(event.currentTarget);
    setStatus("saving");
    setMessage(undefined);
    try {
      const response = await fetch("/api/admin/bank-details", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(data)),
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

  const input = (name: keyof BankDetails, text: string, props: Record<string, unknown> = {}) => (
    <label className="block">
      <span className="mb-1.5 flex items-baseline justify-between gap-3 text-sm font-semibold text-brand-ink">
        {text}
        {errors[name] && (
          <span role="alert" className="text-xs font-normal text-red-600">
            {errors[name]}
          </span>
        )}
      </span>
      <input
        name={name}
        defaultValue={name === "iban" ? formatIban(details.iban) : details[name]}
        aria-invalid={Boolean(errors[name])}
        className={field}
        {...props}
      />
    </label>
  );

  return (
    <form noValidate onSubmit={onSubmit} onChange={() => status === "saved" && setStatus("idle")} className="mt-5 space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        {input("recipient", "Получател", { maxLength: BANK_LIMITS.recipient, placeholder: "Име или фирма" })}
        {input("iban", "IBAN", { maxLength: 42, placeholder: "BG00 XXXX 0000 0000 0000 00", autoCapitalize: "characters" })}
        {input("bank", "Банка", { maxLength: BANK_LIMITS.bank, placeholder: "Име на банката" })}
        {input("bic", "BIC", { maxLength: 11, autoCapitalize: "characters" })}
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
            {status === "saving" ? "Запазване…" : status === "saved" ? "Данните са запазени" : "Запази данните"}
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
