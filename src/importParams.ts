import type { Fuel } from './calc/customs'
import type { Currency } from './rates'

// Поля, которые букмарклет передаёт калькулятору через query string.
export interface ImportedFields {
  name?: string
  url?: string
  price?: number
  currency?: Currency
  manufactured?: string
  engineCc?: number
  powerHp?: number
  fuel?: Fuel
}

const CURRENCIES: Currency[] = ['EUR', 'USD', 'KRW', 'CNY', 'RUB']
const FUELS: Fuel[] = ['ice', 'hybrid', 'ev']

function posNum(v: string | null): number | undefined {
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? n : undefined
}

export function parseImportParams(search: string): ImportedFields | null {
  const p = new URLSearchParams(search)
  const f: ImportedFields = {}

  const name = p.get('name')?.trim()
  if (name) f.name = name.slice(0, 120)
  const url = p.get('url')?.trim()
  if (url && /^https?:\/\//.test(url)) f.url = url
  f.price = posNum(p.get('price'))
  const cur = p.get('cur')?.toUpperCase() as Currency
  if (CURRENCIES.includes(cur)) f.currency = cur
  const ym = p.get('ym')
  if (ym && /^\d{4}-(0[1-9]|1[0-2])$/.test(ym)) f.manufactured = ym
  f.engineCc = posNum(p.get('cc'))
  f.powerHp = posNum(p.get('hp'))
  const fuel = p.get('fuel') as Fuel
  if (FUELS.includes(fuel)) f.fuel = fuel

  const clean = Object.fromEntries(Object.entries(f).filter(([, v]) => v !== undefined)) as ImportedFields
  return Object.keys(clean).length > 0 ? clean : null
}
