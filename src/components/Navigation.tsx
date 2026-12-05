"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { Heart, User } from "lucide-react";
import AddMenu from "@/components/AddMenu";
import { useAuth } from "@/components/auth/AuthProvider";
import { useFavoriteCount } from "@/components/FavoritesProvider";
import MessagesMenu from "@/components/messages/MessagesMenu";
import SearchBox from "@/components/SearchBox";
import UserMenu from "@/components/UserMenu";

const links = [
  { href: "/", label: "Продавалник" },
  { href: "/search", label: "Търся" },
];

const iconButton =
  "flex size-10 shrink-0 items-center justify-center rounded-full text-brand-ink transition-colors hover:bg-brand/10 hover:text-brand";

export default function Navigation() {
  const pathname = usePathname();
  const { isLoggedIn, openLogin, requireAuth } = useAuth();
  const favoriteCount = useFavoriteCount();
  const onItemPage = pathname.startsWith("/product/") || /^\/search\/[^/]+$/.test(pathname);
  // Whether a link of the navigation leads to the page that is open, or to one under it.
  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
  // Links to account-only pages open the login form instead of navigating when signed out.
  const guardLink = (event: MouseEvent) => {
    if (!requireAuth()) event.preventDefault();
  };
  const listRef = useRef<HTMLUListElement>(null);
  const indicatorRef = useRef<HTMLLIElement>(null);
  // The tab on phones that was just tapped, and on which page: the pink slides to it at once,
  // without waiting for the new page. Once that page is open, the address marks the tab anyway.
  const [tapped, setTapped] = useState<{ href: string; on: string }>();
  const tabIndex = links.findIndex(({ href }) => (tapped?.on === pathname ? tapped.href === href : isActive(href)));

  useEffect(() => {
    const list = listRef.current;
    const indicator = indicatorRef.current;
    if (!list || !indicator) return;

    const place = () => {
      const active = list.querySelector<HTMLElement>('[aria-current="page"]');
      if (!active || active.offsetWidth === 0) {
        indicator.style.opacity = "0";
        return;
      }
      // Appear in place instead of sliding in from wherever it was while hidden.
      const wasHidden = indicator.style.opacity !== "1";
      if (wasHidden) indicator.style.transition = "none";
      indicator.style.translate = `${active.offsetLeft}px 0`;
      indicator.style.width = `${active.offsetWidth}px`;
      indicator.style.opacity = "1";
      if (wasHidden) {
        void indicator.offsetWidth;
        indicator.style.transition = "";
      }
    };

    place();
    const observer = new ResizeObserver(place);
    observer.observe(list);
    return () => observer.disconnect();
  }, [pathname]);

  return (
    <header className="bg-zinc-50 pt-3">
      {/* Phones: the logo with the account's buttons across from it, and the search field under them. */}
      <div className="px-4 md:hidden">
        {/* The logo, and across from it the messages, the favourites and the account. */}
        <div className="flex items-center justify-between gap-3">
          <Link href="/" aria-label="Начало" className="shrink-0">
            <Image src="/images/logo.png" alt="Cosmetarnic" width={44} height={44} priority className="size-11 rounded-full object-cover" />
          </Link>

          <div className="flex items-center gap-1">
            <MessagesMenu ring="ring-zinc-50" />
            <Link
              href="/profile/favorites"
              aria-label={favoriteCount > 0 ? `Любими (${favoriteCount})` : "Любими"}
              onClick={guardLink}
              className={`${iconButton} relative`}
            >
              <Heart className="size-5.5" aria-hidden />
              {favoriteCount > 0 && (
                <span
                  aria-hidden
                  className="absolute top-0 right-0 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-brand-rose px-1 text-[0.6875rem] leading-none font-bold text-white ring-2 ring-zinc-50"
                >
                  {favoriteCount > 99 ? "99+" : favoriteCount}
                </span>
              )}
            </Link>
            {isLoggedIn ? (
              <UserMenu />
            ) : (
              <button
                type="button"
                aria-label="Вход"
                aria-haspopup="dialog"
                onClick={openLogin}
                className={`${iconButton} cursor-pointer`}
              >
                <User className="size-5.5" aria-hidden />
              </button>
            )}
            {/* The round plus button: a listing, or a "Търся" post. */}
            <AddMenu className="ml-1.5" />
          </div>
        </div>
        {/* Not on the page of one listing or one "Търся" post: there the photo comes first. */}
        {!onItemPage && <SearchBox className="mt-3 block" wide />}
        {/* "Продавалник" and "Търся" as the two halves of one white bar, as tall as the buttons
            above the listings ("Филтри", the sorting). One pink background slides inside it, under
            the open half. */}
        <nav aria-label="Основна навигация" className="mt-3">
          <ul className="relative grid h-9 grid-cols-2 rounded-lg border border-black/10 bg-white p-0.5">
            <li
              aria-hidden
              style={{ translate: tabIndex === 1 ? "100% 0" : "0 0" }}
              className={`pointer-events-none absolute inset-y-0.5 left-0.5 w-[calc(50%-0.125rem)] rounded-md bg-brand-rose/10 transition-[translate,opacity] duration-300 ease-out motion-reduce:transition-none ${
                tabIndex === -1 ? "opacity-0" : "opacity-100"
              }`}
            />
            {links.map(({ href, label }, index) => (
              <li key={href} className="relative">
                <Link
                  href={href}
                  aria-current={isActive(href) ? "page" : undefined}
                  onClick={() => setTapped({ href, on: pathname })}
                  // No frame around the half after a tap, neither the browser's nor one of our own;
                  // reached with the keyboard, its word is underlined to show where the focus is.
                  className={`flex size-full items-center justify-center rounded-md text-[0.8125rem] font-semibold transition-colors duration-300 outline-none [-webkit-tap-highlight-color:transparent] focus-visible:underline focus-visible:underline-offset-4 ${
                    index === tabIndex ? "text-brand-rose" : "text-brand-ink hover:text-brand-rose"
                  }`}
                >
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      <div className="mx-auto hidden max-w-7xl px-4 sm:px-6 md:block">
        <nav
          aria-label="Основна навигация"
          className="flex h-18 items-center gap-3 rounded-2xl border border-black/5 bg-white px-4 sm:gap-6 sm:px-5"
        >
          <Link href="/" aria-label="Начало" className="shrink-0">
            <Image
              src="/images/logo.png"
              alt="Cosmetarnic"
              width={48}
              height={48}
              priority
              className="size-12 rounded-full object-cover"
            />
          </Link>

          <div className="hidden flex-auto justify-center md:flex">
            <ul ref={listRef} className="relative flex gap-6">
              {links.map(({ href, label }) => {
                const active = isActive(href);
                return (
                  <li key={href} className="flex">
                    <Link
                      href={href}
                      aria-current={active ? "page" : undefined}
                      className={`flex items-center py-1.5 text-sm font-semibold transition-colors hover:text-brand-rose ${
                        active ? "text-brand-rose" : "text-brand-ink"
                      }`}
                    >
                      {label}
                    </Link>
                  </li>
                );
              })}
              <li
                ref={indicatorRef}
                aria-hidden
                className="pointer-events-none absolute bottom-0 left-0 h-0.5 bg-brand-rose opacity-0 transition-[translate,width,opacity] duration-300 ease-out motion-reduce:transition-none"
              />
            </ul>
          </div>

          <SearchBox />

          {/* The same buttons as on phones: the messages, then the favourites. */}
          <div className="flex items-center gap-1 md:grow md:justify-center">
            <MessagesMenu className="hidden sm:block" />
            <Link
              href="/profile/favorites"
              aria-label={favoriteCount > 0 ? `Любими (${favoriteCount})` : "Любими"}
              onClick={guardLink}
              className={`${iconButton} relative hidden sm:flex`}
            >
              <Heart className="size-5.5" aria-hidden />
              {/* How many listings carry the user's heart. */}
              {favoriteCount > 0 && (
                <span
                  aria-hidden
                  className="absolute top-0 right-0 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-brand-rose px-1 text-[0.6875rem] leading-none font-bold text-white ring-2 ring-white"
                >
                  {favoriteCount > 99 ? "99+" : favoriteCount}
                </span>
              )}
            </Link>
            <span className="mx-2 hidden h-6 w-px bg-brand-ink/15 sm:block" aria-hidden />
            {isLoggedIn ? (
              <UserMenu />
            ) : (
              <button
                type="button"
                aria-label="Вход"
                aria-haspopup="dialog"
                onClick={openLogin}
                className={`${iconButton} cursor-pointer`}
              >
                <User className="size-5.5" aria-hidden />
              </button>
            )}
          </div>

          {/* The round plus button, as on phones. */}
          <AddMenu />
        </nav>
      </div>
    </header>
  );
}