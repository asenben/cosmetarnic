"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CircleCheck, ShieldCheck } from "lucide-react";
import TransferRows, { type Row } from "@/components/payments/TransferRows";

export type { Row };

// What the seller is shown about paying (see src/lib/payments/transferDetails.ts): the account and
// their code, a transfer of theirs that is still being checked, or no account set yet.
export type Transfer =
  // `paymentId` is null in the administrator's preview, where nothing is written down.
  | { state: "open"; paymentId: string | null; rows: Row[] }
  | { state: "waiting"; reference: string }
  | { state: "missing" };

// The account and the code to pay with, each with a button that copies it, and the "Преведи"
// button. Once pressed, the window closes and the seller can publish the listing.
// `limit` is how many listings are free, for the line under the button.
export default function BankTransferDetails({ transfer, limit }: { transfer: Transfer; limit: number }) {
  const router = useRouter();
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>();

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
      <TransferRows rows={rows} />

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
