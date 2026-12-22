import tariffsJson from '../tariffs/tariffs-2026-01.json'
import util2027Json from '../tariffs/util-2027-01.json'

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

// Человекочитаемые пояснения, как получилась каждая сумма.
export interface CalcNotes {
  duty: string
  excise?: string
  vat?: string
  util: string
  customsFee: string
}

export interface CalcResult {
  dutyRub: number
  exciseRub: number
  vatRub: number
  utilRub: number
  customsFeeRub: number
  notes: CalcNotes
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

interface UtilTariffs {
  privileged: { maxPowerHpIce: number; maxEngineCcIce: number; maxPowerHpEv: number; under3: number; over3: number }
  commercialIce: IceUtilGroup[]
  commercialEv: UtilRow[]
}

interface Tariffs {
  version: string
  ets: { under3: PriceBracket[]; age3to5: CcBracket[]; over5: CcBracket[] }
  util: UtilTariffs
  customsFee: FeeBracket[]
  ev: { dutyPct: number; excisePerHp: RateBracket[] }
  vatPct: number
}

export const tariffs = tariffsJson as Tariffs

const LATEST_UTIL_YEAR = 2027
const UTIL_BY_YEAR: Record<number, UtilTariffs> = { 2026: tariffs.util, [LATEST_UTIL_YEAR]: util2027Json }

const NEXT_YEAR_UTIL_DAYS = 21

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

// Авто, купленное под конец года, растаможат уже после НГ — поэтому берём ставки следующего года.
export function utilYear(now: Date): number {
  const year = now.getFullYear()
  return now > new Date(year + 1, 0, 1 - NEXT_YEAR_UTIL_DAYS) ? year + 1 : year
}

function bracket<T, K extends keyof T>(list: T[], key: K, value: number): T {
  const hit = list.find((b) => b[key] === null || value <= (b[key] as number))
  return hit ?? list[list.length - 1]
}

const nf = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 })

const AGE_NOTE: Record<AgeCat, string> = { under3: 'до 3 лет', '3to5': '3–5 лет', over5: 'старше 5 лет' }

// Пошлина ЕТС для физлица, в евро.
function etsDutyEur(v: CalcInput): { eur: number; note: string } {
  if (v.age === 'under3') {
    const b = bracket(tariffs.ets.under3, 'maxPriceEur', v.priceEur)
    const byPct = v.priceEur * b.pct
    const byCc = v.engineCc * b.minPerCc
    return byPct >= byCc
      ? { eur: byPct, note: `${b.pct * 100}% × ${nf.format(v.priceEur)} € = ${nf.format(byPct)} €` }
      : { eur: byCc, note: `минимум ${b.minPerCc} €/см³ × ${nf.format(v.engineCc)} см³ = ${nf.format(byCc)} €` }
  }
  const table = v.age === '3to5' ? tariffs.ets.age3to5 : tariffs.ets.over5
  const perCc = bracket(table, 'maxCc', v.engineCc).perCc
  const eur = v.engineCc * perCc
  return { eur, note: `${nf.format(v.engineCc)} см³ × ${perCc} €/см³ = ${nf.format(eur)} €` }
}

const CC_GROUP_NOTE: Record<string, string> = {
  '1000': 'до 1 л',
  '2000': '1–2 л',
  '3000': '2–3 л',
  '3500': '3–3,5 л',
  null: 'свыше 3,5 л',
}

function utilFee(v: CalcInput, now: Date, warnings: string[]): { rub: number; note: string } {
  const year = utilYear(now)
  const ratesYear = UTIL_BY_YEAR[year] ? year : LATEST_UTIL_YEAR
  if (ratesYear !== year) warnings.push(`Нет ставок утильсбора на ${year} год — взяты ставки ${ratesYear} года.`)
  const util = UTIL_BY_YEAR[ratesYear]
  const p = util.privileged
  const isIce = v.fuel === 'ice'
  const maxHp = isIce ? p.maxPowerHpIce : p.maxPowerHpEv
  const ageNote = v.age === 'under3' ? 'авто до 3 лет' : 'авто старше 3 лет'
  const isEngineEligible = !isIce || v.engineCc <= p.maxEngineCcIce
  if (v.personalUse && v.powerHp <= maxHp && isEngineEligible) {
    return {
      rub: v.age === 'under3' ? p.under3 : p.over3,
      note: `ставки ${ratesYear} г., льгота физлица: до ${maxHp} л.с., ${ageNote}`,
    }
  }

  let row: UtilRow | null
  let groupNote: string
  if (isIce) {
    const group = bracket(util.commercialIce, 'maxCc', v.engineCc)
    row = group.rows && bracket(group.rows, 'maxHp', v.powerHp)
    groupNote = `ДВС ${CC_GROUP_NOTE[String(group.maxCc)]}`
  } else {
    row = bracket(util.commercialEv, 'maxHp', v.powerHp)
    groupNote = 'электро/гибрид'
  }

  const amount = row && (v.age === 'under3' ? row.under3 : row.over3)
  if (amount == null) {
    warnings.push('Ставка утильсбора для этого объёма/мощности не заполнена в тарифах — сумма не учтена, уточните вручную.')
    return { rub: 0, note: 'ставка не заполнена' }
  }
  const hpNote = row!.maxHp == null ? 'свыше 500 л.с.' : `до ${row!.maxHp} л.с.`
  return { rub: amount, note: `ставки ${ratesYear} г., коммерческая: ${groupNote}, ${hpNote}, ${ageNote}` }
}

function customsFee(valueRub: number, warnings: string[]): { rub: number; note: string } {
  const b = bracket(tariffs.customsFee, 'maxValueRub', valueRub)
  if (!b.verified) warnings.push('Ставка таможенного сбора для этой стоимости не сверена с НПА.')
  const note =
    b.maxValueRub == null
      ? 'сбор за оформление: стоимость свыше 10 млн ₽'
      : `сбор за оформление: стоимость до ${nf.format(b.maxValueRub)} ₽`
  return { rub: b.fee, note }
}

function evExcise(powerHp: number, warnings: string[]): { rub: number; note: string } {
  const b = bracket(tariffs.ev.excisePerHp, 'maxHp', powerHp)
  if (!b.verified) warnings.push('Ставка акциза не сверена с НПА 2026 года.')
  return { rub: powerHp * b.rate, note: `${powerHp} л.с. × ${b.rate} ₽/л.с.` }
}

export function calcCustoms(v: CalcInput, eurRub: number, now = new Date()): CalcResult {
  const warnings: string[] = []
  const priceRub = v.priceEur * eurRub
  const notes = {} as CalcNotes
  let dutyRub: number
  let exciseRub = 0
  let vatRub = 0

  if (v.fuel === 'ev') {
    dutyRub = priceRub * tariffs.ev.dutyPct
    notes.duty = `${tariffs.ev.dutyPct * 100}% × ${nf.format(priceRub)} ₽ (электромобиль)`
    const excise = evExcise(v.powerHp, warnings)
    exciseRub = excise.rub
    notes.excise = excise.note
    vatRub = (priceRub + dutyRub + exciseRub) * tariffs.vatPct
    notes.vat = `${tariffs.vatPct * 100}% × ${nf.format(priceRub + dutyRub + exciseRub)} ₽ (цена + пошлина + акциз)`
  } else {
    const duty = etsDutyEur(v)
    dutyRub = duty.eur * eurRub
    notes.duty = `${duty.note} × курс ${eurRub.toFixed(2)} ₽/€ (${AGE_NOTE[v.age]})`
  }

  const util = utilFee(v, now, warnings)
  const fee = customsFee(priceRub, warnings)
  notes.util = util.note
  notes.customsFee = fee.note

  return { dutyRub, exciseRub, vatRub, utilRub: util.rub, customsFeeRub: fee.rub, notes, warnings }
}
