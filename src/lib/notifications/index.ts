import { sql } from "@/lib/db";

// Notices the site leaves a user about their own things, listed in "Известия" on the profile.
// Unlike messages they come from nobody and are not answered.

export type Notification = {
  id: string;
  title: string;
  body: string;
  // Where the notice leads, e.g. the listing it is about; null when nowhere.
  href: string | null;
  createdAt: Date;
  // Whether the user has seen it: "Известия" was opened after it came.
  read: boolean;
};

export async function addNotification(userId: string, notice: { title: string; body: string; href?: string | null }) {
  await sql`
    insert into notifications (user_id, title, body, href)
    values (${userId}, ${notice.title}, ${notice.body}, ${notice.href ?? null})`;
}

// The user's latest notices, newest first.
export async function listNotifications(userId: string, limit = 100): Promise<Notification[]> {
  const rows = await sql`
    select id, title, body, href, created_at, read_at from notifications
    where user_id = ${userId} order by created_at desc limit ${limit}`;
  return rows.map((row) => ({
    id: row.id as string,
    title: row.title as string,
    body: row.body as string,
    href: (row.href as string | null) ?? null,
    createdAt: new Date(row.created_at),
    read: row.read_at !== null,
  }));
}

// Marks all of the user's notices as seen, once they have been shown.
export async function markNotificationsRead(userId: string) {
  await sql`update notifications set read_at = now() where user_id = ${userId} and read_at is null`;
}

// How many notices the user has not seen yet, for the number beside "Известия".
export async function countUnreadNotifications(userId: string) {
  const [row] = await sql`
    select count(*)::int as count from notifications where user_id = ${userId} and read_at is null`;
  return row.count as number;
}
