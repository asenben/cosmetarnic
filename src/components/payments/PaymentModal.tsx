"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import AuthModal from "@/components/auth/AuthModal";
import BankTransferDetails, { type Transfer } from "@/components/payments/BankTransferDetails";

type PaymentModalProps = {
  // The paid listing as the administrator set it in "Плащания"; its title names the window for
  // screen readers.
  fee: { title: string };
  // How many listings are free.
  limit: number;
  // The account and the seller's code for the transfer (see src/lib/payments/transferDetails.ts).
  transfer: Transfer;
  // Given where the window is only being looked at (the administrator's preview): called once it
  // has closed, in place of leaving for the seller's listings.
  onClosed?: () => void;
};

// Slides up over the "Добави обява" page, like the form for signing in, when a seller who has
// used up the free listings starts one more: it says why, and gives the bank account, the amount
// and the code to pay with, and little else, so that it fits without scrolling. Once the seller
// says the transfer is made, the window closes and the listing can be published; the
// administrator checks the transfer later.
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
      {/* The same look as the "Вход" heading of the sign-in window (AuthHeader): thin spaced
          capitals. Its sides are a little narrower, still clear of the close button, so that it
          stays on one line. */}
      <h2 className="px-8 text-center text-2xl font-normal tracking-[0.12em] whitespace-nowrap text-brand-rose uppercase">
        Банков превод
      </h2>
      <p className="mt-4 mb-4 text-center text-xs leading-5 text-brand-ink/60">
        Използва безплатните си {limit} {limit === 1 ? "обява" : "обяви"}. За да качиш още, плати следващата.
      </p>
      <BankTransferDetails transfer={transfer} limit={limit} />
    </AuthModal>
  );
}
