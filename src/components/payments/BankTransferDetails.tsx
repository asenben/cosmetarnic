"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, CircleCheck, Copy, ShieldCheck } from "lucide-react";

export type Row = {
  label: string;
  value: string;
  // What the copy button puts on the clipboard, when it is not the value as shown: the IBAN
  // without its spaces, the amount without the euro sign.
  copy?: string;
  // The code for the transfer's description, by which the transfer is told apart.
  highlight?: boolean;
};

// What the seller is shown about paying (see src/lib/payments/transferDetails.ts): the account and
// their code, a transfer of theirs that is still being checked, or no account set yet.
export type Transfer =
  // `paymentId` is null in the administrator's preview, where nothing is written down.
  | { state: "open"; paymentId: string | null; rows: Row[] }
  | { state: "waiting"; reference: string }
  | { state: "missing" };

// The account and the code to pay with, each with a button that copies it, and the "Платих"
// button. Once pressed, the window closes and the seller can publish the listing.
// `limit` is how many listings are free, for the line under the button.
export default function BankTransferDetails({ transfer, limit }: { transfer: Transfer; limit: number }) {
  const router = useRouter();
  const [copied, setCopied] = useState<string>();
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>();

  const copy = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      setTimeout(() => setCopied((current) => (current === label ? undefined : current)), 2000);
    } catch {}
  };

  if (transfer.state === "missing") {
    return (
      <p role="alert" className="rounded-xl bg-red-50 p-4 text-center text-sm text-red-700">
        Плащането по банков път още не е настроено. Опитай отново по-късно.
      </p>
    );
  }
  if (transfer.state === "waiting") {
    return (
      <p role="status" className="rounded-xl bg-amber-50 p-4 text-sm leading-6 text-amber-900">
        Проверяваме превода ти с основание <span className="font-mono font-semibold">{transfer.reference}</span>. Ще
        можеш да платиш следваща обява, щом го потвърдим – обикновено до един работен ден.
      </p>
    );
  }
  const { paymentId, rows } = transfer;

  const claim = async () => {
    // Nothing is written down from the administrator's preview.
    if (!paymentId) return setError("Това е само преглед: тук продавачът потвърждава, че е платил.");
    setSending(true);
    setError(undefined);
    try {
      const response = await fetch("/api/payments/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: paymentId }),
      });
      if (response.ok) {
        router.push("/sell?paid=1");
        return;
      }
      const result = await response.json().catch(() => ({}));
      setError(result.message ?? "Нещо се обърка. Опитай отново след малко.");
    } catch {
      setError("Нещо се обърка. Провери връзката си и опитай отново.");
    }
    setSending(false);
  };

  return (
    <div>
      {/* One line per detail: what it is on the left, the value on the right. Only what is typed
          into the bank's form by hand (the IBAN, the amount and the code) has a copy button. */}
      <dl className="divide-y divide-black/5 rounded-xl border border-black/5 text-sm">
        {rows.map(({ label, value, copy: text, highlight }) => (
          <div
            key={label}
            className={`flex min-h-10 items-center justify-between gap-3 py-1 pr-1 pl-3 ${highlight ? "bg-brand-rose/5" : ""}`}
          >
            <dt className="shrink-0 text-brand-ink/60">{label}</dt>
            <dd className="flex min-w-0 items-center gap-0.5 text-right">
              <span
                className={`font-semibold wrap-anywhere ${highlight ? "font-mono tracking-wider text-brand-rose" : "text-brand-ink"}`}
              >
                {value}
              </span>
              {text !== undefined || highlight ? (
                <button
                  type="button"
                  onClick={() => copy(label, text ?? value)}
                  aria-label={`Копирай ${label}`}
                  className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-brand-ink/50 transition-colors hover:bg-brand-rose/10 hover:text-brand-rose"
                >
                  {copied === label ? (
                    <Check className="size-3.5 text-emerald-600" aria-hidden />
                  ) : (
                    <Copy className="size-3.5" aria-hidden />
                  )}
                </button>
              ) : (
                // Keeps the values in line with those that have a button.
                <span className="size-2 shrink-0" aria-hidden />
              )}
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-xs leading-5 text-brand-ink/60">
        Напиши кода в полето „Основание“ на превода – по него разпознаваме плащането ти.
      </p>

      <button
        type="button"
        disabled={sending}
        onClick={claim}
        className="mt-4 flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-brand-rose text-sm font-semibold text-white transition-colors hover:bg-brand disabled:cursor-default disabled:opacity-70"
      >
        <CircleCheck className="size-4" aria-hidden />
        {sending ? "Изпращане…" : "Преведи"}
      </button>
      {error && (
        <p role="alert" className="mt-2 text-center text-xs text-red-600">
          {error}
        </p>
      )}
      {/* The shield sits in the line, before the first word, rather than beside the whole text. */}
      <p className="mt-2 text-center text-xs leading-5 text-brand-ink/50">
        <ShieldCheck className="mr-1 inline-block size-3.5 -translate-y-px align-middle text-emerald-600" aria-hidden />
        Еднократно плащане за всяка нова обява след края на безплатния лимит {limit}/{limit}
      </p>
    </div>
  );
}
