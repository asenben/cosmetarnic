"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Clock, Heart, MapPin, Pencil, /* Plus, */ SearchX, Trash2 } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import FiltersSidebar, { activeFilterCount } from "@/components/FiltersSidebar";
import ProductGrid from "@/components/ProductGrid";
import { noFilters, type Filters } from "@/components/SortBar";

// A "Търся" post as the page shows it: what somebody is looking for.
export type BoardRequest = {
  id: string;
  title: string;
  // The values of its categories, which the filter matches on, and their names, which are shown.
  categories: string[];
  categoryLabel: string;
  condition: "new" | "used" | "any";
  city: string;
  // The address of the product's picture, if the author added one.
  image: string | null;
  postedAgo: string;
  // The author's username.
  author: string;
  // Whether the post is the signed-in user's own.
  own: boolean;
  // Whether the signed-in user marked it with the heart.
  favorite: boolean;
};

// The label beside the name, in the colours a listing's card uses for its condition.
const conditions = {
  new: { label: "Ново", className: "bg-emerald-50 text-emerald-700" },
  used: { label: "Използвано", className: "bg-amber-100 text-amber-800" },
  any: { label: "Ново или използвано", className: "bg-zinc-100 text-zinc-700" },
};

function matches(request: BoardRequest, filters: Filters) {
  if (filters.categories.length > 0 && !request.categories.some((value) => filters.categories.includes(value))) return false;
  // Somebody who takes either condition matches both choices.
  if (filters.condition !== "all" && request.condition !== "any" && request.condition !== filters.condition) {
    return false;
  }
  if (filters.cities.length > 0 && !filters.cities.includes(request.city)) return false;
  return true;
}

const smallButton =
  "flex h-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold transition-colors disabled:cursor-default disabled:opacity-60";

type RequestCardProps = {
  request: BoardRequest;
  // Shows the author the buttons for editing and deleting their post. Only the "Търся" page in
  // the profile does; everywhere else a post is just shown.
  manageable?: boolean;
  // Called after the heart was taken off, for lists that show only the marked posts.
  onUnfavorite?: () => void;
};

// One post, as a card like a listing's: the picture, which opens the post's own page, with the
// heart on it; under it the same rows as on a listing's card: the condition with what is wanted
// under it, the category where a listing has its price, then the town and the time. The
// description, the author and the way to get in touch are on the post's page.
export function RequestCard({ request, manageable = false, onUnfavorite }: RequestCardProps) {
  const router = useRouter();
  const { requireAuth } = useAuth();
  const [favorite, setFavorite] = useState(request.favorite);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string>();
  const condition = conditions[request.condition];

  const toggleFavorite = async () => {
    // Signed-out visitors get the login form instead.
    if (!requireAuth()) return;
    const next = !favorite;
    // The heart changes at once and goes back if the server did not accept the change.
    setFavorite(next);
    try {
      const response = await fetch(`/api/requests/${request.id}/favorite`, { method: next ? "PUT" : "DELETE" });
      if (!response.ok) return setFavorite(!next);
      if (!next) onUnfavorite?.();
    } catch {
      setFavorite(!next);
    }
  };

  const remove = async () => {
    setBusy(true);
    setError(undefined);
    try {
      const response = await fetch(`/api/requests/${request.id}`, { method: "DELETE" });
      // 404 means it is gone already, e.g. deleted in another tab.
      if (response.ok || response.status === 404) return router.refresh();
      setError((await response.json()).message);
    } catch {
      setError("Не успяхме да изтрием публикацията. Опитай отново.");
    }
    setBusy(false);
  };

  return (
    // A container, so that a card two across on a phone can make room: the title gets a line of
    // its own and the buttons get smaller.
    <article className="@container relative flex flex-col overflow-hidden rounded-2xl border border-black/5 bg-white transition-shadow has-[a:hover]:shadow-lg has-[a:hover]:shadow-brand-ink/10 listview:flex-row">
      <div className="relative aspect-square shrink-0 listview:m-2.5 listview:aspect-auto listview:min-h-28 listview:w-24 listview:sm:w-36">
        {/* Only the picture opens the post; the details under it are not a link. */}
        <Link
          href={`/search/${request.id}`}
          aria-label={request.title}
          className="group/image relative block size-full overflow-hidden bg-brand-pale listview:rounded-xl"
        >
          {request.image ? (
            // The photo fills the square from its middle, with nothing empty beside it; the little that
            // does not fit above and below is seen on the page it opens.
            <Image
              src={request.image}
              alt=""
              fill
              sizes="(min-width: 1024px) 25vw, 50vw"
              className="object-cover object-center transition-transform duration-300 group-hover/image:scale-105"
            />
          ) : (
            <div className="flex size-full flex-col items-center justify-center gap-2 text-xs font-medium text-brand-ink/60">
              <Image src="/images/logo.png" alt="" width={64} height={64} className="size-16 rounded-full opacity-80" />
              <span className="@max-[13rem]:hidden listview:hidden">Няма изображение</span>
            </div>
          )}
        </Link>

        <button
          type="button"
          aria-label={favorite ? "Премахни от любими" : "Добави в любими"}
          aria-pressed={favorite}
          onClick={toggleFavorite}
          // At the top on phones and at the bottom on wider screens, as on a listing's card.
          className="absolute top-3 right-3 z-10 flex size-9 cursor-pointer items-center justify-center rounded-full bg-white text-brand-ink shadow-sm transition-colors hover:text-brand-rose sm:top-auto sm:bottom-3 listview:top-auto listview:right-1.5 listview:bottom-1.5"
        >
          <Heart className={`size-4.5 ${favorite ? "fill-red-800 text-red-800" : ""}`} aria-hidden />
        </button>
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-1.5 p-3 @max-[13rem]:gap-1 @max-[13rem]:p-2.5 listview:justify-center">
        {/* The condition with the title under it, as on a listing's card, so that a long title is
            not cut short beside the label; in the list view, where there is room, side by side. */}
        <div className="flex flex-col-reverse items-start gap-1 listview:flex-row listview:items-center listview:justify-between listview:gap-2">
          <h3
            title={request.title}
            className="max-w-full min-w-0 truncate text-sm font-semibold text-brand-ink listview:text-lg"
          >
            {request.title}
          </h3>
          <span
            className={`max-w-full shrink-0 truncate rounded-full px-2 py-0.5 text-xs font-medium ${condition.className}`}
          >
            {condition.label}
          </span>
        </div>

        <p title={request.categoryLabel} className="truncate text-sm font-semibold text-brand-rose listview:text-base">
          {request.categoryLabel}
        </p>

        <div className="flex items-center justify-between gap-2 text-xs text-brand-ink/60 @max-[13rem]:flex-col @max-[13rem]:items-start @max-[13rem]:gap-0.5">
          {/* With a pin and a clock on phones, as on a listing's card. */}
          <span className="flex max-w-full min-w-0 items-center gap-1 sm:gap-1.5">
            <MapPin className="size-3.5 shrink-0 sm:hidden" aria-hidden />
            <span className="truncate">{request.city}</span>
          </span>
          <span className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            <Clock className="size-3 sm:hidden" aria-hidden />
            {request.postedAgo}
          </span>
        </div>

        {/* The author's buttons, on the "Търся" page of the profile only. */}
        {manageable && request.own && (
          <div className="pt-1.5">
            {confirming && (
              <p role="alert" className="mb-2 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-800">
                Сигурен ли сте, че искате да изтриете тази публикация?
              </p>
            )}
            {confirming ? (
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={remove}
                  className={`${smallButton} min-w-0 flex-1 bg-red-600 text-white hover:bg-red-700 @max-[13rem]:px-1.5 @max-[13rem]:text-xs`}
                >
                  {busy ? "Изтриване…" : "Изтрий"}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirming(false)}
                  className={`${smallButton} min-w-0 flex-1 border border-black/10 text-brand-ink hover:border-brand-rose/50 @max-[13rem]:px-1.5 @max-[13rem]:text-xs`}
                >
                  Отказ
                </button>
              </div>
            ) : (
              <div className="flex gap-2">
                <Link
                  href={`/request/${request.id}`}
                  className={`${smallButton} min-w-0 flex-1 border border-brand-rose text-brand-rose hover:bg-brand-rose/10 @max-[13rem]:px-1.5 @max-[13rem]:text-xs`}
                >
                  <Pencil className="size-4 shrink-0" aria-hidden />
                  {/* On a narrow card the pencil alone says it; the word is kept for screen readers. */}
                  <span className="truncate @max-[13rem]:sr-only">Редактирай</span>
                </Link>
                <button
                  type="button"
                  aria-label="Изтрий публикацията"
                  title="Изтрий публикацията"
                  onClick={() => setConfirming(true)}
                  className={`${smallButton} border border-red-600/40 px-2.5 text-red-600 hover:bg-red-600/10`}
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </div>
            )}
            {error && (
              <p role="alert" className="mt-2 text-xs text-red-600">
                {error}
              </p>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

// The "Търся" page: everybody's posts with the same filters and views as the marketplace, less the
// price and the sorting by it, as the posts have no price. Writing a post is done from the "Добави
// търсене" button above the posts (/request). `requests` arrive newest first.
export default function RequestBoard({ requests }: { requests: BoardRequest[] }) {
  // const { requireAuth } = useAuth();
  const [filters, setFilters] = useState(noFilters);
  // Whether the filters cover the page, on the narrow screens where they are not at its side.
  const [filtersOpen, setFiltersOpen] = useState(false);

  const shown = requests.filter((request) => matches(request, filters));

  return (
    <>
      <FiltersSidebar
        filters={filters}
        onChange={setFilters}
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        price={false}
      />
      <ProductGrid
        count={shown.length}
        label="Публикации"
        countLabel={shown.length === 1 ? "Намерена публикация" : "Намерени публикации"}
        filters={{ active: activeFilterCount(filters), onOpen: () => setFiltersOpen(true) }}
        // Two posts across on phones, as the listings on "Продавалник", and four on wide screens.
        gridClassName="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4"
        // "Добави търсене" is hidden for now.
        // action={
        //   // Signed-out visitors get the login form instead.
        //   <Link
        //     href="/request"
        //     onClick={(event) => {
        //       if (!requireAuth()) event.preventDefault();
        //     }}
        //     className="flex h-9 shrink-0 items-center gap-1 rounded-lg bg-brand-rose px-2.5 text-[0.8125rem] font-semibold whitespace-nowrap text-white transition-colors hover:bg-brand sm:gap-1.5 sm:px-3 sm:text-sm"
        //   >
        //     <Plus className="size-4" aria-hidden />
        //     Добави търсене
        //   </Link>
        // }
      >
        {shown.map((request) => (
          <RequestCard key={request.id} request={request} />
        ))}

        {shown.length === 0 && (
          <div className="col-span-full flex flex-col items-center gap-3 px-4 py-16 text-center text-sm text-brand-ink/60">
            <span className="flex size-14 items-center justify-center rounded-full bg-brand-rose/10 text-brand-rose">
              <SearchX className="size-7" aria-hidden />
            </span>
            {requests.length === 0 ? (
              "Все още няма публикации в „Търся“."
            ) : (
              <>
                Няма публикации, които отговарят на избраните филтри.
                <button
                  type="button"
                  onClick={() => setFilters(noFilters)}
                  className="cursor-pointer font-semibold text-brand-rose underline underline-offset-4 transition-colors hover:text-brand"
                >
                  Изчисти филтрите
                </button>
              </>
            )}
          </div>
        )}
      </ProductGrid>
    </>
  );
}

// The marked posts on the "Любими" page. A post leaves the list as soon as its heart is taken off.
type FavoriteRequestsProps = {
  requests: BoardRequest[];
  // What to say once the last heart is taken off, when nothing else is shown on the page.
  emptyNote?: string;
};

export function FavoriteRequests({ requests, emptyNote }: FavoriteRequestsProps) {
  const [removed, setRemoved] = useState<string[]>([]);
  const shown = requests.filter(({ id }) => !removed.includes(id));
  if (shown.length === 0) {
    // Nothing was marked to begin with: the page's own note covers that.
    if (requests.length === 0 || !emptyNote) return null;
    return <p className="py-16 text-center text-sm text-brand-ink/60">{emptyNote}</p>;
  }

  return (
    <section className="mt-8">
      <h2 className="text-sm font-bold tracking-wider text-brand-ink uppercase">Търсени продукти ({shown.length})</h2>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        {shown.map((request) => (
          <RequestCard
            key={request.id}
            request={request}
            onUnfavorite={() => setRemoved((ids) => [...ids, request.id])}
          />
        ))}
      </div>
    </section>
  );
}