import { cache } from "react";
import { sql } from "@/lib/db";

// The periods a listing can be promoted for and what each costs. The administrator edits them in
// "ТОП обяви", and they are kept as one value in the settings table under 'promotion_plans'.
export type PromotionPlan = { days: number; price: number };

export type PromotionSettings = {
  // While off, sellers are not offered promotion; promotions already paid for run to their end.
  enabled: boolean;
  plans: PromotionPlan[];
};

export const DEFAULT_PROMOTION: PromotionSettings = {
  enabled: true,
  plans: [
    { days: 7, price: 1 },
    { days: 14, price: 2 },
    { days: 30, price: 3 },
  ],
};

export const PLAN_COUNT = DEFAULT_PROMOTION.plans.length;
export const PLAN_LIMITS = { days: 365, price: 1000 };

export const getPromotionSettings = cache(async (): Promise<PromotionSettings> => {
  const [row] = await sql`select value from settings where key = 'promotion_plans'`;
  const stored = (row?.value ?? {}) as Partial<PromotionSettings>;
  return {
    enabled: stored.enabled ?? DEFAULT_PROMOTION.enabled,
    plans: stored.plans?.length === PLAN_COUNT ? stored.plans : DEFAULT_PROMOTION.plans,
  };
});

// The errors of the form, by field name: "days0", "price0", "days1" and so on.
export type PlanErrors = Record<string, string>;
export type PlanResult = { ok: true } | { ok: false; errors: PlanErrors };

// Saves the administrator's changes. Each plan needs a whole number of days and a price of at
// least a cent: there is no free promotion.
export async function setPromotionSettings(input: Record<string, unknown>): Promise<PlanResult> {
  const number = (value: unknown) => Number(typeof value === "string" ? value.replace(",", ".") : value);
  const errors: PlanErrors = {};
  const plans: PromotionPlan[] = [];

  for (let index = 0; index < PLAN_COUNT; index++) {
    const days = number(input[`days${index}`]);
    const price = Math.round(number(input[`price${index}`]) * 100) / 100;
    if (!Number.isInteger(days) || days < 1 || days > PLAN_LIMITS.days) {
      errors[`days${index}`] = `От 1 до ${PLAN_LIMITS.days} дни.`;
    }
    if (!(price >= 0.01 && price <= PLAN_LIMITS.price)) {
      errors[`price${index}`] = `От 0,01 до ${PLAN_LIMITS.price} €.`;
    }
    plans.push({ days, price });
  }
  if (new Set(plans.map(({ days }) => days)).size !== plans.length && Object.keys(errors).length === 0) {
    errors.days0 = "Периодите трябва да са различни.";
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };

  const settings: PromotionSettings = { enabled: input.enabled === true, plans: plans.sort((a, b) => a.days - b.days) };
  await sql`
    insert into settings (key, value) values ('promotion_plans', ${JSON.stringify(settings)}::jsonb)
    on conflict (key) do update set value = excluded.value`;
  return { ok: true };
}
