"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

export type Row = {
  label: string;
  value: string;
  // What the copy button puts on the clipboard, when it is not the value as shown: the IBAN
  // without its spaces, the amount without the euro sign.
  copy?: string;
  // The code for the transfer's description, by which the transfer is told apart.
  highlight?: boolean;
};

// The account, the amount and the code to pay with, one line each, with a button that copies what
// is typed into the bank's form by hand (the IBAN, the amount and the code). Used for paying for a
// listing (BankTransferDetails) and for a promotion (PromoteListing).
export default function TransferRows({ rows }: { rows: Row[] }) {
  const [copied, setCopied] = useState<string>();

  const copy = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      setTimeout(() => setCopied((current) => (current === label ? undefined : current)), 2000);
    } catch {}
  };

  return (
    <>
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
    </>
  );
}
