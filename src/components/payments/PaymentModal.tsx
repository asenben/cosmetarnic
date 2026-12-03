"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Landmark, Wallet } from "lucide-react";
import AuthModal from "@/components/auth/AuthModal";
import BankTransferDetails, { type Transfer } from "@/components/payments/BankTransferDetails";
import { formatPrice } from "@/lib/format";

type PaymentModalProps = {
  // The paid listing as the administrator set it in "Плащания".
  fee: { title: string; description: string; price: number };
  // How many listings are free.
  limit: number;
  // The account and the seller's code for the transfer (see src/lib/payments/transferDetails.ts).
  transfer: Transfer;
  // Given where the window is only being looked at (the administrator's preview): called once it
  // has closed, in place of leaving for the seller's listings.
  onClosed?: () => void;
};

// Slides up over the "Добави обява" page, like the form for signing in, when a seller who has
// used up the free listings starts one more: it says what that listing costs and gives the bank
// account and the code to pay with. Once the seller says the transfer is made, the window closes
// and the listing can be published; the administrator checks the transfer later.
// Closing it leads to the seller's listings, since the new one cannot be published yet.
export default function PaymentModal({ fee, limit, transfer, onClosed }: PaymentModalProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  // Opened once the page is there, so that the panel is seen sliding in.
  useEffect(() => {
    const timer = setTimeout(() => setOpen(true), 150);
    return () => clearTimeout(timer);
  }, []);

  const close = () => {
    setOpen(false);
    // After the panel has slid away.
    setTimeout(() => (onClosed ? onClosed() : router.push("/profile/listings")), 400);
  };

  return (
    <AuthModal open={open} onClose={close} label={fee.title}>
      <div className="text-center">
        <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-brand-rose/10 text-brand-rose">
          <Wallet className="size-7" aria-hidden />
        </span>
        <h2 className="mt-4 text-xl font-bold text-brand-ink">{fee.title}</h2>
        <p className="mt-2 text-sm leading-6 text-brand-ink/60">
          Вече имаш {limit} безплатни {limit === 1 ? "обява" : "обяви"}. За да качиш следващата, тя трябва да бъде
          заплатена.
        </p>
      </div>

      <div className="mt-5 border-y border-black/5 py-5 text-center">
        <p className="text-4xl font-bold tracking-tight text-brand-rose">{formatPrice(fee.price)}</p>
        <p className="mt-1 text-sm text-brand-ink/60">за една обява</p>
      </div>

      {fee.description && (
        <p className="mt-4 text-sm leading-6 wrap-anywhere whitespace-pre-line text-brand-ink/80">{fee.description}</p>
      )}

      <section className="mt-5">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-brand-ink">
          <Landmark className="size-4.5 text-brand-rose" aria-hidden />
          Плащане с банков превод
        </h3>
        <BankTransferDetails transfer={transfer} />
      </section>

      <Link
        href="/profile/listings"
        onClick={(event) => {
          // In the preview the link only closes the window.
          if (!onClosed) return;
          event.preventDefault();
          close();
        }}
        className="mt-2 flex h-11 items-center justify-center rounded-xl text-sm font-semibold text-brand-ink/60 transition-colors hover:text-brand-rose"
      >
        Към моите обяви
      </Link>
    </AuthModal>
  );
}
