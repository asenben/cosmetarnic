"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Crown } from "lucide-react";
import ProductCard, { type Product } from "@/components/ProductCard";

export type PromotedProduct = Product & { promotionId: string };

// Tells the server about cards seen in the strip or opened from it (see /api/promotions/events).
// A beacon still goes out when the click leaves the page.
function send(kind: "impression" | "click", ids: string[]) {
  const body = JSON.stringify({ kind, ids });
  if (!navigator.sendBeacon?.("/api/promotions/events", body)) {
    fetch("/api/promotions/events", { method: "POST", body, keepalive: true }).catch(() => {});
  }
}

// "ТОП обяви": the listings whose sellers paid to be at the top, in one row above all the listings,
// scrolled sideways (by swiping on phones, with the arrows on wider screens). The one paid for first
// is first; newer listings never push them down. A card counts as seen once half of it has been on
// the screen, once per visit of the page, for the sellers' figures.
export default function PromotedListings({ items }: { items: PromotedProduct[] }) {
  const scroller = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ start: true, end: false });

  useEffect(() => {
    const list = scroller.current;
    if (!list) return;
    const seen = new Set<string>();
    let pending: string[] = [];
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Cards that come into view together go in one request.
    const flush = () => {
      if (pending.length > 0) send("impression", pending);
      pending = [];
    };
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = (entry.target as HTMLElement).dataset.promotion;
          if (!entry.isIntersecting || !id || seen.has(id)) continue;
          seen.add(id);
          pending.push(id);
          observer.unobserve(entry.target);
        }
        clearTimeout(timer);
        timer = setTimeout(flush, 500);
      },
      { threshold: 0.5 },
    );
    list.querySelectorAll("[data-promotion]").forEach((card) => observer.observe(card));
    return () => {
      observer.disconnect();
      clearTimeout(timer);
      flush();
    };
  }, [items]);

  const updateEdges = () => {
    const list = scroller.current;
    if (!list) return;
    setEdges({ start: list.scrollLeft <= 4, end: list.scrollLeft + list.clientWidth >= list.scrollWidth - 4 });
  };
  useEffect(updateEdges, [items]);

  const scrollBy = (direction: 1 | -1) => {
    const list = scroller.current;
    if (list) list.scrollBy({ left: direction * list.clientWidth * 0.8, behavior: "smooth" });
  };

  const arrow =
    "hidden size-9 cursor-pointer items-center justify-center rounded-lg border border-black/5 bg-white text-brand-ink transition-colors hover:text-brand-rose disabled:cursor-default disabled:opacity-40 disabled:hover:text-brand-ink sm:flex";

  return (
    <section aria-labelledby="promoted-heading" className="mb-6">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id="promoted-heading" className="flex items-center gap-2 text-base font-bold text-brand-ink sm:text-lg">
          <span className="flex size-8 items-center justify-center rounded-lg bg-brand-rose/10 text-brand-rose">
            <Crown className="size-4.5" aria-hidden />
          </span>
          ТОП обяви
        </h2>
        <div className="flex gap-2">
          <button type="button" aria-label="Назад" disabled={edges.start} onClick={() => scrollBy(-1)} className={arrow}>
            <ChevronLeft className="size-5" aria-hidden />
          </button>
          <button type="button" aria-label="Напред" disabled={edges.end} onClick={() => scrollBy(1)} className={arrow}>
            <ChevronRight className="size-5" aria-hidden />
          </button>
        </div>
      </div>

      {/* Pulled out to the page's edges on phones, so that a card cut off at the side shows there is more. */}
      <ul
        ref={scroller}
        onScroll={updateEdges}
        className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:scroll-px-0 sm:gap-4 sm:px-0 [&::-webkit-scrollbar]:hidden"
      >
        {items.map(({ promotionId, ...product }) => (
          <li
            key={promotionId}
            data-promotion={promotionId}
            // Only the picture is a link (see ProductCard); a click on it is counted as opening the listing.
            onClickCapture={(event) => {
              if ((event.target as HTMLElement).closest("a")) send("click", [promotionId]);
            }}
            className="relative w-40 shrink-0 snap-start sm:w-52 lg:w-56"
          >
            <span className="pointer-events-none absolute top-2.5 left-2.5 z-10 flex items-center gap-1 rounded-full bg-brand-rose px-2 py-0.5 text-[0.6875rem] font-bold text-white shadow-sm">
              <Crown className="size-3" aria-hidden />
              ТОП
            </span>
            <ProductCard {...product} />
          </li>
        ))}
      </ul>
    </section>
  );
}
