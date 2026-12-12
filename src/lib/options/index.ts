import { cache } from "react";
import { sql } from "@/lib/db";

// The parts of the search filters besides the categories: the towns, and the range of the price
// slider the administrator sets from the panel.
//
// The towns are not set up in advance: a seller types their own town in the profile, and each town
// typed for the first time joins the list by itself (recordCity). The list is what the filters
// offer and what the administrator sees in "Категории", where a town can still be added, renamed,
// moved or removed by hand. One town is one entry, however its letters' case or spacing is typed.

export type City = { id: string; name: string };
export type PriceRange = { min: number; max: number };

// Used until the administrator sets a range, and if the stored one is ever unusable.
const DEFAULT_PRICE_RANGE: PriceRange = { min: 0, max: 500 };
const PRICE_LIMIT = 100000;
const ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Every town in the order the site offers them. Asked once per request.
export const getCities = cache(async (): Promise<City[]> => {
  const rows = await sql`select id, name from cities order by position, name`;
  return rows.map((row) => ({ id: row.id, name: row.name }));
});

// The ends of the price slider in the filters. Its top end means "and above".
export const getPriceRange = cache(async (): Promise<PriceRange> => {
  const [row] = await sql`select value from settings where key = 'price_range'`;
  const min = Number(row?.value?.min);
  const max = Number(row?.value?.max);
  return Number.isFinite(min) && Number.isFinite(max) && min >= 0 && max > min ? { min, max } : DEFAULT_PRICE_RANGE;
});

export type OptionResult = { ok: true } | { ok: false; message: string };

const NO_CITY: OptionResult = { ok: false, message: "Градът не е намерен." };

export const CITY_MAX = 40;
// Letters of any alphabet, with spaces, hyphens, dots and apostrophes between them: "Велико Търново",
// "Банско", "с. Лозен", "Sofia". Digits and other signs are not part of a town's name.
const CITY_PATTERN = /^\p{L}[\p{L}\p{M} .'’-]*$/u;

// A town as it is kept: the space around it dropped, runs of spaces made one, and the first letter
// a capital ("  стара   Загора " → "Стара Загора"). The rest is left as typed.
export function cityName(input: unknown): { name: string } | { message: string } {
  const trimmed = (typeof input === "string" ? input : "").trim().replace(/\s+/g, " ");
  const name = trimmed.charAt(0).toLocaleUpperCase("bg-BG") + trimmed.slice(1);
  if (name.length < 2 || name.length > CITY_MAX) return { message: `Името на града трябва да е от 2 до ${CITY_MAX} знака.` };
  if (!CITY_PATTERN.test(name)) return { message: "Името на града може да съдържа само букви, интервали и тирета." };
  return { name };
}

// Puts a town a seller typed on the list, unless it is there already in any letter case, and
// answers how the list writes it, so the profile and its listings use the same spelling as the
// filters. `name` is one cityName has already checked.
export async function recordCity(name: string): Promise<string> {
  // The unique index on lower(name) (see schema.ts) keeps two sellers saving the same new town at
  // the same moment from adding it twice.
  await sql`
    insert into cities (name, position)
    values (${name}, (select coalesce(max(position), 0) + 1 from cities))
    on conflict ((lower(name))) do nothing`;
  const [stored] = await sql`select name from cities where lower(name) = lower(${name})`;
  return (stored?.name as string | undefined) ?? name;
}

export async function addCity(input: unknown): Promise<OptionResult> {
  const checked = cityName(input);
  if ("message" in checked) return { ok: false, message: checked.message };

  const [same] = await sql`select 1 from cities where lower(name) = lower(${checked.name}) limit 1`;
  if (same) return { ok: false, message: "Този град вече е в списъка." };
  await sql`
    insert into cities (name, position)
    values (${checked.name}, (select coalesce(max(position), 0) + 1 from cities))`;
  return { ok: true };
}

// Changes how a town is written, e.g. to correct a seller's spelling. The profiles, listings and
// "Търся" posts in that town take the new spelling too, so that the filter still finds them and
// the old spelling is not put back on the list the next time one of those sellers saves.
export async function renameCity(id: string, input: unknown): Promise<OptionResult> {
  if (!ID_PATTERN.test(id)) return NO_CITY;
  const checked = cityName(input);
  if ("message" in checked) return { ok: false, message: checked.message };

  const [same] = await sql`select 1 from cities where lower(name) = lower(${checked.name}) and id <> ${id} limit 1`;
  if (same) return { ok: false, message: "Този град вече е в списъка." };
  const [old] = await sql`select name from cities where id = ${id}`;
  if (!old) return NO_CITY;
  await sql`update cities set name = ${checked.name} where id = ${id}`;
  await sql`update users set city = ${checked.name} where lower(city) = lower(${old.name})`;
  await sql`update listings set city = ${checked.name} where lower(city) = lower(${old.name})`;
  await sql`update requests set city = ${checked.name} where lower(city) = lower(${old.name})`;
  return { ok: true };
}

// Moves a town one place up or down in the order the site offers them.
export async function moveCity(id: string, direction: unknown): Promise<OptionResult> {
  if (direction !== "up" && direction !== "down") return { ok: false, message: "Невалидна заявка." };
  const order = (await sql`select id from cities order by position, name`).map((row) => row.id as string);
  const from = order.indexOf(id);
  if (from < 0) return NO_CITY;
  const to = from + (direction === "up" ? -1 : 1);
  // Already first or last: there is nowhere to move it, which is not an error.
  if (to < 0 || to >= order.length) return { ok: true };

  [order[from], order[to]] = [order[to], order[from]];
  await sql`
    update cities c set position = placed.position
    from unnest(${order}::uuid[]) with ordinality as placed (id, position)
    where c.id = placed.id`;
  return { ok: true };
}

// Takes a town out of the list that is offered. Whatever was published in it stays as it is; if a
// seller in that town saves their profile again, it comes back on the list.
export async function deleteCity(id: string): Promise<OptionResult> {
  if (!ID_PATTERN.test(id)) return NO_CITY;
  const removed = await sql`delete from cities where id = ${id} returning id`;
  return removed.length > 0 ? { ok: true } : NO_CITY;
}

export async function setPriceRange(input: Record<string, unknown>): Promise<OptionResult> {
  const min = Number(input.min);
  const max = Number(input.max);
  if (!Number.isInteger(min) || !Number.isInteger(max)) return { ok: false, message: "Въведи цели числа." };
  if (min < 0) return { ok: false, message: "Долната граница не може да е под 0." };
  if (max <= min) return { ok: false, message: "Горната граница трябва да е по-голяма от долната." };
  if (max > PRICE_LIMIT) return { ok: false, message: `Горната граница може да е най-много ${PRICE_LIMIT}.` };

  await sql`
    insert into settings (key, value) values ('price_range', ${JSON.stringify({ min, max })}::jsonb)
    on conflict (key) do update set value = excluded.value`;
  return { ok: true };
}
