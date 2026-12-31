import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight, Clock, Eye, EyeOff, ShieldCheck } from "lucide-react";
import ProductGallery from "@/components/ProductGallery";
import ProductSidebar from "@/components/ProductSidebar";
import ReportButton from "@/components/ReportButton";
import PromoteListing from "@/components/promotions/PromoteListing";
import ListingActions from "@/components/sell/ListingActions";
import { getListingPromotions, promotionState } from "@/lib/promotions";
import { getPromotionSettings } from "@/lib/promotions/plans";
import { getCategories, type Category } from "@/lib/categories";
import type { ProductDetails } from "@/data/product";
import { avatarUrl } from "@/lib/auth/avatar";
import { getCurrentUser } from "@/lib/auth/session";
import { getListingTitle, postedAgo, viewerKey, viewListing, type Listing, type ListingStatus } from "@/lib/listings";
import { listingImageUrl } from "@/lib/listings/images";

const monthAndYear = new Intl.DateTimeFormat("bg-BG", { month: "long", year: "numeric" });

// A published listing in the shape the page was built around.
function toProduct(listing: Listing, categories: Category[]): ProductDetails {
  const labels = categories.filter(({ value }) => listing.categories.includes(value)).map(({ label }) => label);
  return {
    id: listing.id,
    number: listing.number,
    brand: listing.brand,
    price: listing.price,
    oldPrice: listing.oldPrice,
    city: listing.city,
    postedAgo: postedAgo(listing.createdAt),
    condition: listing.condition,
    delivery: listing.delivery,
    images: listing.images.map(listingImageUrl),
    title: listing.title,
    categories: ["Красота и козметика", ...(labels.length > 0 ? [labels.join(", ")] : [])],
    sellerProfile: {
      id: listing.userId,
      name: listing.seller.username,
      handle: listing.seller.username,
      memberSince: monthAndYear.format(listing.seller.createdAt).replace(" г.", ""),
      listings: listing.seller.listings,
      avatar: avatarUrl(listing.seller.avatar) ?? undefined,
    },
    color: listing.color,
    phone: listing.phone,
    descriptionHtml: listing.description,
    views: listing.views,
  };
}

function HiddenNotice({ status, own }: { status: ListingStatus; own: boolean }) {
  const waiting = status === "awaiting_payment";
  return (
    <section
      role="status"
      className={`flex gap-3 rounded-2xl border p-4 text-sm leading-5 ${
        waiting ? "border-amber-200 bg-amber-50 text-amber-900" : "border-zinc-200 bg-zinc-100 text-zinc-700"
      }`}
    >
      {waiting ? (
        <Clock className="mt-0.5 size-5 shrink-0" aria-hidden />
      ) : (
        <EyeOff className="mt-0.5 size-5 shrink-0" aria-hidden />
      )}
      <p>
        <strong className="block font-semibold">
          {waiting ? "Чака потвърждение на плащането" : "Скрита – плащането не е потвърдено"}
        </strong>
        {waiting
          ? own
            ? "Обявата е запазена, но още не се вижда от другите. Ще стане видима в „Продавалник“, щом потвърдим превода."
            : "Видима е само за продавача, докато потвърдиш превода в „Плащания“."
          : own
            ? "Не открихме превода за тази обява, затова не се вижда от другите. Щом преводът пристигне, ще я покажем."
            : "Преводът е отбелязан като неплатен в „Плащания“."}
      </p>
    </section>
  );
}

export async function generateMetadata({ params }: PageProps<"/product/[id]">): Promise<Metadata> {
  const title = await getListingTitle((await params).id);
  return title ? { title } : {};
}

export default async function ProductPage({ params }: PageProps<"/product/[id]">) {
  const { id } = await params;
  const [requestHeaders, user] = await Promise.all([headers(), getCurrentUser()]);
  // The first address in the list is the visitor's own; the rest are the proxies on the way.
  const address = requestHeaders.get("x-forwarded-for")?.split(",")[0].trim() ?? "";
  const listing = await viewListing(id, {
    key: viewerKey(address, requestHeaders.get("user-agent") ?? ""),
    userId: user?.id,
    admin: user?.role === "admin",
  });
  if (!listing) notFound();
  const own = user?.id === listing.userId;
  // A listing that is not on sale, e.g. one waiting for its transfer to be confirmed, is there
  // only for its seller and the administrator.
  if (listing.status !== "active" && !own && user?.role !== "admin") notFound();
  const product = toProduct(listing, await getCategories());
  // Only the seller is shown the promotion of their listing, and only of one on sale.
  const [promotion, promoted] =
    own && listing.status === "active"
      ? await Promise.all([getPromotionSettings(), getListingPromotions([listing.id])])
      : [null, null];

  return (
    <main className="flex flex-col flex-1 bg-zinc-50 font-sans">
      <div className="mx-auto w-full max-w-7xl px-4 py-5 sm:px-6">
        {/* Left out on phones, where it wraps over several lines and pushes the photo down. */}
        <nav aria-label="Навигационна пътека" className="hidden md:block">
          <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-brand-ink/60">
            <li>
              <Link href="/" className="transition-colors hover:text-brand-rose">
                Начало
              </Link>
            </li>
            {product.categories.map((category) => (
              <li key={category} className="flex items-center gap-1.5">
                <ChevronRight className="size-4" aria-hidden />
                {category}
              </li>
            ))}
            <li className="flex items-center gap-1.5 font-medium text-brand-ink" aria-current="page">
              <ChevronRight className="size-4" aria-hidden />
              {product.brand} {product.title}
            </li>
          </ol>
        </nav>

        {/* Wide screens: the photo with the description under it on the left, the details on the
            right. Phones: one column in the order photo, details, description, so the name and
            the price come straight after the photo. */}
        <div className="grid grid-cols-1 gap-6 md:mt-4 lg:grid-cols-[minmax(0,1fr)_26rem] lg:gap-8">
          <div className="contents lg:block lg:space-y-6">
            <div className="order-1 min-w-0 lg:order-0">
              <ProductGallery
                images={product.images}
                alt={product.title}
              />
            </div>

            <section className="order-3 min-w-0 rounded-2xl border border-black/5 bg-white p-4 sm:p-5 lg:order-0">
              <h2 className="text-sm font-bold tracking-wider text-brand-ink uppercase">Описание</h2>
              {/* Cleaned when the listing was saved (see src/lib/listings/description.ts). */}
              <div
                className="rich-text mt-3 text-base wrap-break-word text-brand-ink/80"
                dangerouslySetInnerHTML={{ __html: product.descriptionHtml }}
              />

              <div className="mt-6 flex items-center justify-between gap-4 border-t border-black/5 pt-4 text-xs text-brand-ink/60">
                <span>ID: {product.number}</span>
                <span className="flex items-center gap-1.5">
                  <Eye className="size-4" aria-hidden />
                  <span className="sr-only">Преглеждания:</span>
                  {product.views}
                </span>
                {/* Nobody reports their own listing. */}
                {user?.id === listing.userId ? <span /> : <ReportButton listingId={listing.id} />}
              </div>
            </section>
          </div>

          <div className="order-2 min-w-0 space-y-5 lg:order-0">
            {/* Why a listing is hidden, for the seller and the administrator, the only ones who see it. */}
            {listing.status !== "active" && <HiddenNotice status={listing.status} own={own} />}
            {/* The buttons for editing and deleting the listing: for the seller, and for an
                administrator on anybody's listing, with the way to the seller's profile. */}
            {own ? (
              <section className="rounded-2xl border border-black/5 bg-white p-5">
                <h2 className="text-base font-bold text-brand-ink">Това е твоя обява</h2>
                <ListingActions id={listing.id} afterDelete="/profile/listings" className="mt-3" />
                {promotion && (
                  <PromoteListing
                    listingId={listing.id}
                    plans={promotion.plans}
                    enabled={promotion.enabled}
                    state={promotionState(promoted?.get(listing.id))}
                    className="mt-2"
                  />
                )}
              </section>
            ) : (
              user?.role === "admin" && (
                <section className="rounded-2xl border border-brand-rose/30 bg-white p-5">
                  <h2 className="flex items-center gap-2 text-base font-bold text-brand-ink">
                    <ShieldCheck className="size-5 text-brand-rose" aria-hidden />
                    Администратор
                  </h2>
                  <p className="mt-1 text-sm text-brand-ink/60">
                    Обява на{" "}
                    <Link href={`/admin/users/${listing.userId}`} className="font-semibold text-brand-rose hover:underline">
                      {listing.seller.username}
                    </Link>
                  </p>
                  <ListingActions id={listing.id} afterDelete="/admin/listings" askSold={false} className="mt-3" />
                </section>
              )
            )}
            <ProductSidebar product={product} />
          </div>
        </div>
      </div>
    </main>
  );
}
