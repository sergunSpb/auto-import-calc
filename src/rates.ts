export type Currency = 'EUR' | 'USD' | 'KRW' | 'CNY' | 'RUB'

export type Rates = Record<Exclude<Currency, 'RUB'>, number>

// Дефолт на случай недоступности API — обязательно обновляется курсами ЦБ при загрузке.
export const FALLBACK_RATES: Rates = { EUR: 95, USD: 82, KRW: 0.06, CNY: 11.5 }

interface CbrValute {
  Value: number
  Nominal: number
}

// Зеркало курсов ЦБ РФ с CORS — работает прямо из браузера, без бекенда.
export async function fetchCbrRates(): Promise<Rates> {
  const resp = await fetch('https://www.cbr-xml-daily.ru/daily_json.js')
  if (!resp.ok) throw new Error(`ЦБ РФ: HTTP ${resp.status}`)
  const data = (await resp.json()) as { Valute: Record<string, CbrValute> }
  const per = (code: string) => {
    const v = data.Valute[code]
    if (!v) throw new Error(`ЦБ РФ: нет курса ${code}`)
    return v.Value / v.Nominal
  }
  return { EUR: per('EUR'), USD: per('USD'), KRW: per('KRW'), CNY: per('CNY') }
}

export function toRub(amount: number, currency: Currency, rates: Rates): number {
  return currency === 'RUB' ? amount : amount * rates[currency]
}
