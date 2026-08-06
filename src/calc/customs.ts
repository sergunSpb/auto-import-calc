import tariffsJson from '../tariffs/tariffs-2026-01.json'

// 'ice' — бензин/дизель/параллельный гибрид; 'hybrid' — последовательный гибрид (EREV); 'ev' — электро.
export type Fuel = 'ice' | 'hybrid' | 'ev'
export type AgeCat = 'under3' | '3to5' | 'over5'

export interface CalcInput {
  priceEur: number
  engineCc: number
  powerHp: number
  fuel: Fuel
  age: AgeCat
  personalUse: boolean
}

export interface CalcResult {
  dutyRub: number
  exciseRub: number
  vatRub: number
  utilRub: number
  customsFeeRub: number
  warnings: string[]
}

interface PriceBracket {
  maxPriceEur: number | null
  pct: number
  minPerCc: number
}

interface CcBracket {
  maxCc: number | null
  perCc: number
}

interface UtilRow {
  maxHp: number | null
  under3: number | null
  over3: number | null
}

interface IceUtilGroup {
  maxCc: number | null
  rows: UtilRow[] | null
}

interface FeeBracket {
  maxValueRub: number | null
  fee: number
  verified: boolean
}

interface RateBracket {
  maxHp: number | null
  rate: number
  verified: boolean
}

interface Tariffs {
  version: string
  ets: { under3: PriceBracket[]; age3to5: CcBracket[]; over5: CcBracket[] }
  util: {
    privileged: { maxPowerHpIce: number; maxPowerHpEv: number; under3: number; over3: number }
    commercialIce: IceUtilGroup[]
    commercialEv: UtilRow[]
  }
  customsFee: FeeBracket[]
  ev: { dutyPct: number; excisePerHp: RateBracket[] }
  vatPct: number
}

export const tariffs = tariffsJson as Tariffs

const MONTHS_3Y = 36
const MONTHS_5Y = 60

// manufactured — "YYYY-MM" (месяц выпуска/первой регистрации).
export function ageCategory(manufactured: string, now = new Date()): AgeCat {
  const [y, m] = manufactured.split('-').map(Number)
  const months = (now.getFullYear() - y) * 12 + (now.getMonth() + 1 - m)
  if (months < MONTHS_3Y) return 'under3'
  if (months <= MONTHS_5Y) return '3to5'
  return 'over5'
}

function bracket<T, K extends keyof T>(list: T[], key: K, value: number): T {
  const hit = list.find((b) => b[key] === null || value <= (b[key] as number))
  return hit ?? list[list.length - 1]
}

// Пошлина ЕТС для физлица, в евро.
function etsDutyEur(v: CalcInput): number {
  if (v.age === 'under3') {
    const b = bracket(tariffs.ets.under3, 'maxPriceEur', v.priceEur)
    return Math.max(v.priceEur * b.pct, v.engineCc * b.minPerCc)
  }
  const table = v.age === '3to5' ? tariffs.ets.age3to5 : tariffs.ets.over5
  return v.engineCc * bracket(table, 'maxCc', v.engineCc).perCc
}

function utilFee(v: CalcInput, warnings: string[]): number {
  const p = tariffs.util.privileged
  const maxHp = v.fuel === 'ice' ? p.maxPowerHpIce : p.maxPowerHpEv
  if (v.personalUse && v.powerHp <= maxHp) {
    return v.age === 'under3' ? p.under3 : p.over3
  }

  let row: UtilRow | null
  if (v.fuel === 'ice') {
    const group = bracket(tariffs.util.commercialIce, 'maxCc', v.engineCc)
    row = group.rows && bracket(group.rows, 'maxHp', v.powerHp)
  } else {
    row = bracket(tariffs.util.commercialEv, 'maxHp', v.powerHp)
  }

  const amount = row && (v.age === 'under3' ? row.under3 : row.over3)
  if (amount == null) {
    warnings.push('Ставка утильсбора для этого объёма/мощности не заполнена в тарифах — сумма не учтена, уточните вручную.')
    return 0
  }
  return amount
}

function customsFee(valueRub: number, warnings: string[]): number {
  const b = bracket(tariffs.customsFee, 'maxValueRub', valueRub)
  if (!b.verified) warnings.push('Ставка таможенного сбора для этой стоимости не сверена с НПА.')
  return b.fee
}

function evExcise(powerHp: number, warnings: string[]): number {
  const b = bracket(tariffs.ev.excisePerHp, 'maxHp', powerHp)
  if (!b.verified) warnings.push('Ставка акциза не сверена с НПА 2026 года.')
  return powerHp * b.rate
}

export function calcCustoms(v: CalcInput, eurRub: number): CalcResult {
  const warnings: string[] = []
  const priceRub = v.priceEur * eurRub
  let dutyRub: number
  let exciseRub = 0
  let vatRub = 0

  if (v.fuel === 'ev') {
    dutyRub = priceRub * tariffs.ev.dutyPct
    exciseRub = evExcise(v.powerHp, warnings)
    vatRub = (priceRub + dutyRub + exciseRub) * tariffs.vatPct
  } else {
    dutyRub = etsDutyEur(v) * eurRub
  }

  return {
    dutyRub,
    exciseRub,
    vatRub,
    utilRub: utilFee(v, warnings),
    customsFeeRub: customsFee(priceRub, warnings),
    warnings,
  }
}
