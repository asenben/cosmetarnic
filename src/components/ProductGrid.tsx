"use client";

import { useId, useState, type KeyboardEvent, type ReactNode } from "react";
import { Check, ChevronDown, LayoutGrid, List, SlidersHorizontal } from "lucide-react";

const sortOptions = [
  { value: "newest", label: "Най-нови" },
  { value: "price-asc", label: "Ниска към висока" },
  { value: "price-desc", label: "Висока към ниска" },
] as const;

export type SortOrder = (typeof sortOptions)[number]["value"];

const views = [
  { value: "grid", label: "Изглед мрежа", icon: LayoutGrid },
  { value: "list", label: "Изглед списък", icon: List },
] as const;

type View = (typeof views)[number]["value"];

type ProductGridProps = {
  count?: number;
  // The sorting is by price, so it is left out for what has none, like the "Търся" posts.
  sort?: SortOrder;
  onSortChange?: (sort: SortOrder) => void;
  // What the grid holds, for screen readers, and the words before the count. Both are about
  // listings unless a page shows something else in the grid.
  label?: string;
  countLabel?: string;
  // The classes that lay the cards out in the grid view, for cards of another shape than a listing's.
  gridClassName?: string;
  // Shows the "Филтри" button on narrow screens, where the filters are not at the side: how
  // many filters are on, and what opens them.
  filters?: { active: number; onOpen: () => void };
  // A button of the page's own, at the start of the controls on the right.
  action?: ReactNode;
  // Something shown above the controls in the same column, e.g. the TOP listings.
  before?: ReactNode;
  children?: ReactNode;
};

type SortDropdownProps = {
  value: SortOrder;
  onChange: (value: SortOrder) => void;
};

function SortDropdown({ value, onChange }: SortDropdownProps) {
  const id = useId();
  const selectedIndex = sortOptions.findIndex((option) => option.value === value);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(selectedIndex);

  const openList = () => {
    setActiveIndex(selectedIndex);
    setOpen(true);
  };

  const select = (index: number) => {
    onChange(sortOptions[index].value);
    setOpen(false);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const last = sortOptions.length - 1;
    switch (event.key) {
      case "ArrowDown":
      case "ArrowUp": {
        event.preventDefault();
        if (!open) return openList();
        const step = event.key === "ArrowDown" ? 1 : -1;
        setActiveIndex((index) => Math.min(last, Math.max(0, index + step)));
        break;
      }
      case "Home":
      case "End":
        if (!open) return;
        event.preventDefault();
        setActiveIndex(event.key === "Home" ? 0 : last);
        break;
      case "Enter":
      case " ":
        event.preventDefault();
        if (open) select(activeIndex);
        else openList();
        break;
      case "Escape":
        if (open) {
          event.preventDefault();
          setOpen(false);
        }
        break;
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        role="combobox"
        aria-label="Подреждане"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-activedescendant={open ? `${id}-${activeIndex}` : undefined}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={onKeyDown}
        onBlur={() => setOpen(false)}
        className={`flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border bg-white pr-2 pl-2.5 text-[0.8125rem] font-medium whitespace-nowrap sm:gap-2 sm:pr-2.5 sm:pl-3 sm:text-sm text-brand-ink transition-colors outline-none focus-visible:border-brand-rose ${
          open ? "border-brand-rose" : "border-black/10 hover:border-brand-rose/50"
        }`}
      >
        {sortOptions[selectedIndex].label}
        <ChevronDown
          className={`size-4 text-brand-ink/60 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
          aria-hidden
        />
      </button>

      <ul
        id={`${id}-list`}
        role="listbox"
        aria-label="Подреждане"
        className={`absolute right-0 z-20 mt-2 min-w-full origin-top-right rounded-xl border border-black/5 bg-white p-1 shadow-lg shadow-brand-ink/10 transition duration-150 ease-out motion-reduce:transition-none ${
          open ? "visible scale-100 opacity-100" : "invisible scale-95 opacity-0"
        }`}
      >
        {sortOptions.map((option, index) => {
          const selected = index === selectedIndex;
          return (
            <li
              key={option.value}
              id={`${id}-${index}`}
              role="option"
              aria-selected={selected}
              // Keep focus on the button so its blur doesn't close the list before the click lands.
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => select(index)}
              className={`flex cursor-pointer items-center justify-between gap-4 rounded-lg px-3 py-2 text-sm whitespace-nowrap ${
                selected ? "font-semibold text-brand-rose" : "text-brand-ink"
              } ${index === activeIndex ? "bg-brand-rose/10" : ""}`}
            >
              {option.label}
              <Check className={`size-4 ${selected ? "" : "invisible"}`} aria-hidden />
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default function ProductGrid({
  count = 0,
  sort,
  onSortChange,
  label = "Обяви",
  countLabel = count === 1 ? "Намерена обява" : "Намерени обяви",
  // One card across on phones, two from there up, three on wide screens.
  gridClassName = "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3",
  filters,
  action,
  before,
  children,
}: ProductGridProps) {
  const [view, setView] = useState<View>("grid");
  // Without the order on the right, as on the "Търся" page, the middle would leave the main button
  // pressed against "Филтри"; it goes to the right end instead.
  const actionAtEnd = !sort;

  return (
    <section aria-label={label} className="min-w-0 flex-1">
      {before}
      {/* Below wide screens the main button (e.g. "Качи обява") stands in the middle, between
          "Филтри" on the left and the order on the right; without the order, at the right end. On
          wide screens, with the filters at the side, it goes back beside the order. */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4 lg:flex lg:justify-between">
        <div className="flex items-center gap-3 justify-self-start">
          {filters && (
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={filters.onOpen}
              className="flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-brand-rose/10 px-2.5 text-[0.8125rem] font-semibold whitespace-nowrap text-brand-rose transition-colors hover:bg-brand-rose/20 sm:gap-2 sm:px-3 sm:text-sm lg:hidden"
            >
              <SlidersHorizontal className="size-4" aria-hidden />
              Филтри
              {filters.active > 0 && (
                <span className="flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-brand-rose px-1 text-[0.6875rem] leading-none font-bold text-white">
                  {filters.active}
                </span>
              )}
            </button>
          )}
          {/* The count has no room beside the buttons until the filters move to the side. */}
          {/* As big as the "ТОП обяви" heading above it (PromotedListings). */}
          <p className={`items-center gap-2 text-base font-bold whitespace-nowrap text-brand-ink sm:text-lg ${filters ? "hidden lg:flex" : "flex"}`}>
            {countLabel}
            <span className="min-w-7 rounded-full bg-brand-rose/10 px-2.5 py-0.5 text-center text-sm font-semibold text-brand-rose tabular-nums">
              {count}
            </span>
          </p>
        </div>

        {!actionAtEnd && <div className="justify-self-center lg:ml-auto">{action}</div>}

        <div className="col-start-3 flex items-center gap-2 justify-self-end sm:gap-3">
          {actionAtEnd && action}
          {sort && onSortChange && <SortDropdown value={sort} onChange={onSortChange} />}

          {/* Phones show the cards one way only. */}
          <div role="group" aria-label="Изглед" className="hidden items-center gap-1 sm:flex">
            {views.map(({ value, label, icon: Icon }) => (
              <button
                key={value}
                type="button"
                aria-label={label}
                aria-pressed={view === value}
                onClick={() => setView(value)}
                className={`flex size-9 cursor-pointer items-center justify-center rounded-lg transition-colors ${
                  view === value
                    ? "bg-brand-rose/10 text-brand-rose"
                    : "text-brand-ink/50 hover:text-brand-rose"
                }`}
              >
                <Icon className="size-4.5" aria-hidden />
              </button>
            ))}
          </div>
        </div>
      </div>

      <div
        // The cards read this to lay themselves out as rows in the list view.
        data-view={view}
        className={`mt-4 ${
          view === "grid" ? gridClassName : "flex flex-col gap-4"
        }`}
      >
        {children}
      </div>
    </section>
  );
}
