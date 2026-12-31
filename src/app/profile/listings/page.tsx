import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Clock, EyeOff, Package } from "lucide-react";
import ProductCard from "@/components/ProductCard";
import PromoteListing from "@/components/promotions/PromoteListing";
import ListingActions from "@/components/sell/ListingActions";
import { getCurrentUser } from "@/lib/auth/session";
import { getUserListings, postedAgo } from "@/lib/listings";
import { listingImageUrl } from "@/lib/listings/images";
import { getListingPromotions, promotionState } from "@/lib/promotions";
import { getPromotionSettings } from "@/lib/promotions/plans";

export const metadata: Metadata = {
  title: "Моите обяви",
};

// The user's own listings, each card with the buttons for editing and deleting under it.
export default async function ProfileListings() {
  const user = await getCurrentUser();
  if (!user) redirect("/");
  const listings = await getUserListings(user.id);
  const [promotions, promotion] = await Promise.all([
    getListingPromotions(listings.map(({ id }) => id)),
    getPromotionSettings(),
  ]);

  return (
    <div className="rounded-2xl border border-black/5 bg-white p-5 sm:p-6">
      <h1 className="text-2xl font-bold text-brand-ink sm:text-3xl">Моите обяви</h1>
      <p className="mt-1 text-sm text-brand-ink/60">Обявите, които си публикувал.</p>

      {listings.length > 0 ? (
        // Two across on phones, four on wide screens.
        <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
          {listings.map((listing) => (
            <div key={listing.id}>
              {/* A listing others do not see says so, and why, above its card. */}
              {listing.status === "awaiting_payment" && (
                <p className="mb-2 flex items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800">
                  <Clock className="size-3.5 shrink-0" aria-hidden />
                  Чака потвърждение на плащането
                </p>
              )}
              {listing.status === "archived" && (
                <p className="mb-2 flex items-center gap-1.5 rounded-lg bg-zinc-100 px-2.5 py-1.5 text-xs font-semibold text-zinc-600">
                  <EyeOff className="size-3.5 shrink-0" aria-hidden />
                  Скрита – плащането не е потвърдено
                </p>
              )}
              <ProductCard
                id={listing.id}
                href={`/product/${listing.id}`}
                image={listing.images[0] && listingImageUrl(listing.images[0])}
                brand={listing.brand}
                price={listing.price}
                oldPrice={listing.oldPrice}
                city={listing.city}
                postedAgo={postedAgo(listing.createdAt)}
                condition={listing.condition}
                delivery={listing.delivery}
              />
              <ListingActions id={listing.id} className="mt-2" />
              {/* Only a listing on sale can be made TOP. */}
              {listing.status === "active" && (
                <PromoteListing
                  listingId={listing.id}
                  plans={promotion.plans}
                  enabled={promotion.enabled}
                  state={promotionState(promotions.get(listing.id))}
                  className="mt-2"
                />
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 py-16 text-center text-sm text-brand-ink/60">
          <span className="flex size-14 items-center justify-center rounded-full bg-brand-rose/10 text-brand-rose">
            <Package className="size-7" aria-hidden />
          </span>
          Все още нямаш обяви.
        </div>
      )}
    </div>
  );
}
