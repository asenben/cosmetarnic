import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Marketplace, { type MarketplaceListing } from "@/components/Marketplace";
import { NEXT_PARAM, safeNextPath } from "@/lib/auth/nextPath";
import { getCurrentUser } from "@/lib/auth/session";
import PromotedListings from "@/components/PromotedListings";
import { getListings, postedAgo, type Listing } from "@/lib/listings";
import { listingImageUrl } from "@/lib/listings/images";
import { getPromotedListings } from "@/lib/promotions";

// The layout's "<page> | <username>" pattern does not reach the page beside it, so the home page
// builds the same title itself.
export async function generateMetadata(): Promise<Metadata> {
  const owner = (await getCurrentUser())?.username ?? "Козметарник";
  return { title: { absolute: `Продавалник | ${owner}` } };
}

export default async function Home({ searchParams }: PageProps<"/">) {
  // What was typed in the search field of the navigation, if the visitor came from there.
  const { q, condition: conditionParam, [NEXT_PARAM]: nextParam } = await searchParams;
  // An emailed link that leads to a page of the account: someone signed in goes straight there;
  // anyone else gets the sign-in form first (see AuthProvider).
  const next = safeNextPath(nextParam);
  if (next && (await getCurrentUser())) redirect(next);
  const search = (Array.isArray(q) ? q[0] : q)?.trim() ?? "";
  // The condition the footer's "Нови" and "Използвани" links open the listings with.
  const condition = conditionParam === "new" || conditionParam === "used" ? conditionParam : "all";

  // The promoted listings are left out of search results, which are about what was typed.
  const [found, promoted] = await Promise.all([getListings(search), search ? [] : getPromotedListings()]);
  const toProduct = (listing: Listing) => ({
    id: listing.id,
    href: `/product/${listing.id}`,
    image: listing.images[0] && listingImageUrl(listing.images[0]),
    brand: listing.brand,
    price: listing.price,
    oldPrice: listing.oldPrice,
    city: listing.city,
    postedAgo: postedAgo(listing.createdAt),
    condition: listing.condition,
    delivery: listing.delivery,
  });
  const listings: MarketplaceListing[] = found.map((listing) => ({ ...toProduct(listing), categories: listing.categories }));

  return (
    <main className="flex flex-col flex-1 bg-zinc-50 font-sans">
      <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6">
        <div className="flex items-start gap-6">
          {/* A new search, or a link from the footer, starts with the filters cleared. The TOP
              listings stand in the listings' column, beside the filters, as wide as their cards. */}
          <Marketplace
            key={`${search}|${condition}`}
            listings={listings}
            search={search}
            condition={condition}
            top={
              promoted.length > 0 && (
                // The key keeps React from warning: the element is made here, on the server, and
                // stands among other children in ProductGrid.
                <PromotedListings key="top" items={promoted.map((listing) => ({ ...toProduct(listing), promotionId: listing.promotionId }))} />
              )
            }
          />
        </div>
      </div>
    </main>
  );
}
