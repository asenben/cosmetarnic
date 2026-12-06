"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";

// How many notices the signed-in user has not seen, for the number beside "Известия". Brought up
// to date on every page, e.g. after "Известия" was opened.
export function useUnreadNotifications() {
  const pathname = usePathname();
  const { isLoggedIn } = useAuth();
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!isLoggedIn) return;
    let current = true;
    fetch("/api/notifications/unread")
      .then((response) => (response.ok ? response.json() : null))
      .then((loaded: { count: number } | null) => {
        if (current && loaded) setCount(loaded.count);
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [isLoggedIn, pathname]);

  return isLoggedIn ? count : 0;
}

export function UnreadBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span
      aria-label={`${count} нови`}
      className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-brand-rose px-1.5 text-xs font-bold text-white"
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}
