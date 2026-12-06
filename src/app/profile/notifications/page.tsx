import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Bell } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/session";
import { postedAgo } from "@/lib/listings";
import { listNotifications, markNotificationsRead } from "@/lib/notifications";

export const metadata: Metadata = {
  title: "Известия",
};

// The notices the site left the user, newest first. Opening the page marks them as seen; those
// not seen before are still shown in bold this once.
export default async function ProfileNotifications() {
  const user = await getCurrentUser();
  if (!user) redirect("/");
  const notifications = await listNotifications(user.id);
  if (notifications.some(({ read }) => !read)) await markNotificationsRead(user.id);

  return (
    <div className="rounded-2xl border border-black/5 bg-white p-5 sm:p-6">
      <h1 className="text-2xl font-bold text-brand-ink sm:text-3xl">Известия</h1>
      <p className="mt-1 text-sm text-brand-ink/60">Новото около твоите обяви и профил.</p>

      {notifications.length > 0 ? (
        <ul className="mt-6 divide-y divide-black/5">
          {notifications.map(({ id, title, body, href, createdAt, read }) => {
            const content = (
              <>
                <span
                  className={`mt-1.5 size-2 shrink-0 rounded-full ${read ? "bg-transparent" : "bg-brand-rose"}`}
                  aria-label={read ? undefined : "Ново"}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className={`text-sm text-brand-ink ${read ? "font-semibold" : "font-bold"}`}>{title}</p>
                    <span className="shrink-0 text-xs text-brand-ink/60">{postedAgo(createdAt)}</span>
                  </div>
                  <p className="mt-0.5 text-sm text-brand-ink/70">{body}</p>
                </div>
              </>
            );
            const row = "-mx-2 flex items-start gap-3 rounded-xl px-2 py-3";
            return (
              <li key={id}>
                {href ? (
                  <Link href={href} className={`${row} transition-colors hover:bg-zinc-50`}>
                    {content}
                  </Link>
                ) : (
                  <div className={row}>{content}</div>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="flex flex-col items-center gap-3 py-16 text-center text-sm text-brand-ink/60">
          <span className="flex size-14 items-center justify-center rounded-full bg-brand-rose/10 text-brand-rose">
            <Bell className="size-7" aria-hidden />
          </span>
          Все още нямаш известия.
        </div>
      )}
    </div>
  );
}
