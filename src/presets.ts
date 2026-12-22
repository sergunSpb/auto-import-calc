import type { Currency } from './rates'

export type Source = 'usa' | 'china' | 'korea'

export interface DeliveryPreset {
  toBorder: number
  currency: Currency
  rf: number
}

// Типовые тарифы доставки по стране покупки: до границы РФ и по РФ.
export const DELIVERY_PRESETS: Record<Source, DeliveryPreset> = {
  usa: { toBorder: 4000, currency: 'USD', rf: 80_000 },
  korea: { toBorder: 50_000, currency: 'RUB', rf: 200_000 },
  china: { toBorder: 100_000, currency: 'RUB', rf: 200_000 },
}

const USA_COMMISSION_THRESHOLD_USD = 20_000

export function usaCommissionUsd(priceUsd: number): number {
  return priceUsd > USA_COMMISSION_THRESHOLD_USD ? 1200 : 600
}

export const SOURCE_LABELS: Record<Source, string> = { usa: 'США', korea: 'Корея', china: 'Китай' }

export function sourceFromUrl(url: string): Source | null {
  if (/copart\.com|iaai\.com|bid\.cars/i.test(url)) return 'usa'
  if (/che168\.com|dongchedi\.com/i.test(url)) return 'china'
  if (/encar\.com/i.test(url)) return 'korea'
  return null
}
