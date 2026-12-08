// Settings, channels and pick lists (docs/12 §4).
import { z } from 'zod';
import { calendarDate, cents, density, id, LIMITS, name, note, pct, short } from './common';

export const business = z.object({
  name: z.string().trim().max(LIMITS.name), trade: z.string().trim().max(LIMITS.name), phone: short, email: z.string().trim().max(LIMITS.name),
  city: z.string().trim().max(LIMITS.name), quoteValidDays: z.number().int().min(0).max(365), footer: note,
});
export const settingsView = z.object({
  kwhPriceCents: z.number().int(), failurePct: z.number(), purgePct: z.number(), minMarginPct: z.number(), formulaMarginPct: z.number(),
  business, lastBackupOn: calendarDate.nullable(), costAvgPurchases: z.number().int(),
});
export const channelView = z.object({ id, name: z.string(), commissionPct: z.number(), position: z.number().int() });
/** `tareGrams`: brands only, the weight of their empty spool saved by weighSpool (ronda-4 §2.7). */
export const catalogEntry = z.object({
  name: z.string(), hex: z.string().nullable().optional(), tareGrams: z.number().int().nullable().optional(), /** Expense categories (ronda 9): a purchase of material or equipment. */ isMaterialPurchase: z.boolean().optional(),
  /** Materials (ronda 10 §2.3): g/cm³; null = without density (the same grams in another material). */
  density: z.number().nullable().optional(),
});
/** PUT /settings/material-density: the density of a material of the list (added to it when it is not there). */
export const materialDensityInput = z.object({ material: short.min(1), density: density.nullable() }).strict();
export const catalogs = z.object({
  materials: z.array(catalogEntry), colors: z.array(catalogEntry), brands: z.array(catalogEntry),
  customerTypes: z.array(catalogEntry), expenseCategories: z.array(catalogEntry),
});
export const settingsOutput = z.object({ settings: settingsView, channels: z.array(channelView), catalogs });

export const updateSettingsInput = z.object({
  kwhPriceCents: cents(10_000_000).optional(), failurePct: pct.optional(), purgePct: pct.optional(), minMarginPct: pct.optional(), formulaMarginPct: pct.optional(),
  /** Purchases with cost that form the cost per gram of a filament (docs/04 §1). */
  costAvgPurchases: z.number().int().min(1).max(10).optional(),
  business: business.partial().optional(),
}).strict();
export const addChannelInput = z.object({ name, commissionPct: pct });
export const updateChannelInput = z.object({ name: name.optional(), commissionPct: pct.optional(), position: z.number().int().min(0).max(1000).optional() });

export type SettingsView = z.infer<typeof settingsView>;
export type ChannelView = z.infer<typeof channelView>;
export type Catalogs = z.infer<typeof catalogs>;
export type SettingsOutput = z.infer<typeof settingsOutput>;
export type UpdateSettingsInput = z.infer<typeof updateSettingsInput>;
export type AddChannelInput = z.infer<typeof addChannelInput>;
export type UpdateChannelInput = z.infer<typeof updateChannelInput>;
export type MaterialDensityInput = z.infer<typeof materialDensityInput>;
