import { z } from 'zod';
import rawSnapshot from '../../data/processed/turkey_macro_snapshot_v1.json';
import type { CityId } from '../types/index.ts';

const CityConfigSchema = z.object({
  name: z.string(),
  costMultiplier: z.number().positive(),
  baseRentTL: z.number().nonnegative(),
  salaryMultiplier: z.number().positive(),
});

const MacroSnapshotSchema = z.object({
  version: z.string(),
  classification: z.literal('calibrated_synthetic_reference'),
  macroDefaults: z.object({
    monthlyInflation: z.number().min(0).max(0.5),
    policyRateAnnual: z.number().min(0).max(2),
    monthlyDepositRate: z.number().min(0).max(0.5),
    monthlyConsumerLoanRate: z.number().min(0).max(0.5),
    creditCardMonthlyRate: z.number().min(0).max(0.5),
    creditCardLateRate: z.number().min(0).max(0.5),
  }),
  cities: z.record(
    z.enum(['istanbul', 'ankara', 'izmir', 'bursa', 'antalya', 'eskisehir', 'zonguldak']),
    CityConfigSchema
  ),
});

export type MacroSnapshot = z.infer<typeof MacroSnapshotSchema>;

export const ECONOMIC_SNAPSHOT: MacroSnapshot = MacroSnapshotSchema.parse(rawSnapshot);

export function getCityConfig(city: CityId): z.infer<typeof CityConfigSchema> {
  const cfg = ECONOMIC_SNAPSHOT.cities[city];
  if (!cfg) {
    throw new Error(`Bilinmeyen şehir: ${city}`);
  }
  return cfg;
}
