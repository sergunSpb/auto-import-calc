import { describe, expect, it } from 'vitest'
import { ageCategory, calcCustoms as calcCustomsAt, utilYear, type CalcInput } from './customs'

const EUR = 100 // курс для читаемых чисел
const MID_2026 = new Date(2026, 7, 3)
const DECEMBER_2026 = new Date(2026, 11, 22)

// Дата зафиксирована: от неё зависит год ставок утильсбора.
const calcCustoms = (v: CalcInput, eurRub: number, now = MID_2026) => calcCustomsAt(v, eurRub, now)

const base: CalcInput = {
  priceEur: 10000,
  engineCc: 1998,
  powerHp: 150,
  fuel: 'ice',
  age: '3to5',
  personalUse: true,
}

describe('ageCategory', () => {
  const now = new Date('2026-08-03')

  it('младше 3 лет', () => {
    expect(ageCategory('2023-09', now)).toBe('under3')
  })

  it('ровно 3 года — уже категория 3-5', () => {
    expect(ageCategory('2023-08', now)).toBe('3to5')
  })

  it('ровно 5 лет — ещё категория 3-5', () => {
    expect(ageCategory('2021-08', now)).toBe('3to5')
  })

  it('старше 5 лет', () => {
    expect(ageCategory('2021-07', now)).toBe('over5')
  })
})

describe('пошлина ЕТС', () => {
  it('до 3 лет: процент от стоимости, когда он больше минимума за куб', () => {
    // 20000 EUR: 48% = 9600 EUR > 1500cc * 5.5 = 8250 EUR
    const r = calcCustoms({ ...base, age: 'under3', priceEur: 20000, engineCc: 1500 }, EUR)
    expect(r.dutyRub).toBe(9600 * EUR)
  })

  it('до 3 лет: минимум за куб, когда процент меньше', () => {
    // 9000 EUR: 48% = 4320 < 2000cc * 3.5 = 7000
    const r = calcCustoms({ ...base, age: 'under3', priceEur: 9000, engineCc: 2000 }, EUR)
    expect(r.dutyRub).toBe(7000 * EUR)
  })

  it('3-5 лет: ставка за куб по объёму', () => {
    // 1998cc -> 2.7 EUR/cc
    const r = calcCustoms(base, EUR)
    expect(r.dutyRub).toBe(1998 * 2.7 * EUR)
  })

  it('старше 5 лет: повышенная ставка за куб', () => {
    // 3500cc -> 5.7 EUR/cc
    const r = calcCustoms({ ...base, age: 'over5', engineCc: 3500 }, EUR)
    expect(r.dutyRub).toBe(3500 * 5.7 * EUR)
  })
})

describe('утильсбор', () => {
  it('льгота физлица до 160 л.с., авто младше 3 лет', () => {
    const r = calcCustoms({ ...base, age: 'under3' }, EUR)
    expect(r.utilRub).toBe(3400)
  })

  it('льгота физлица до 160 л.с., авто старше 3 лет', () => {
    expect(calcCustoms(base, EUR).utilRub).toBe(5200)
  })

  it('свыше 160 л.с. льготы нет даже для личного пользования', () => {
    // 1998cc, 190 л.с., старше 3 лет -> коммерческая ставка 1 492 000
    const r = calcCustoms({ ...base, powerHp: 190 }, EUR)
    expect(r.utilRub).toBe(1492000)
  })

  it('льгота физлица действует до 3 л включительно', () => {
    expect(calcCustoms({ ...base, engineCc: 3000 }, EUR, DECEMBER_2026).utilRub).toBe(5200)
  })

  it('свыше 3 л льготы нет даже до 160 л.с.', () => {
    // 3001cc, 150 л.с., старше 3 лет: 217,59 × 20 000
    expect(calcCustoms({ ...base, engineCc: 3001 }, EUR, DECEMBER_2026).utilRub).toBe(4351800)
  })

  it('последовательный гибрид до 80 л.с.: объём двигателя на льготу не влияет', () => {
    const r = calcCustoms({ ...base, fuel: 'hybrid', engineCc: 3500, powerHp: 75 }, EUR, DECEMBER_2026)
    expect(r.utilRub).toBe(5200)
  })

  it('не для личного пользования — коммерческая ставка при любой мощности', () => {
    // 1998cc, 150 л.с., до 3 лет -> 800 800
    const r = calcCustoms({ ...base, age: 'under3', personalUse: false }, EUR)
    expect(r.utilRub).toBe(800800)
  })

  it('2-3 л, 350 л.с., до 3 лет', () => {
    const r = calcCustoms({ ...base, engineCc: 2998, powerHp: 350, age: 'under3' }, EUR)
    expect(r.utilRub).toBe(2834400)
  })

  it('электро до 80 л.с. с личной льготой', () => {
    const r = calcCustoms({ ...base, fuel: 'ev', engineCc: 0, powerHp: 75, age: 'under3' }, EUR)
    expect(r.utilRub).toBe(3400)
  })

  it('электро 150 л.с. — коммерческая таблица по мощности', () => {
    const r = calcCustoms({ ...base, fuel: 'ev', engineCc: 0, powerHp: 150, age: 'under3' }, EUR)
    expect(r.utilRub).toBe(1560000)
  })

  it('незаполненная ставка даёт 0 и предупреждение', () => {
    // объём > 3.5 л в тарифах не заполнен
    const r = calcCustoms({ ...base, engineCc: 4400, powerHp: 300 }, EUR)
    expect(r.utilRub).toBe(0)
    expect(r.warnings.some((w) => w.includes('утильсбора'))).toBe(true)
  })
})

describe('год ставок утильсбора', () => {
  it('до НГ 3 недели и больше — текущий год', () => {
    expect(utilYear(MID_2026)).toBe(2026)
    expect(utilYear(new Date(2026, 11, 11))).toBe(2026)
  })

  it('до НГ меньше 3 недель — следующий год', () => {
    expect(utilYear(new Date(2026, 11, 11, 0, 1))).toBe(2027)
    expect(utilYear(new Date(2026, 11, 31, 23, 59))).toBe(2027)
  })

  it('после НГ — уже наступивший год', () => {
    expect(utilYear(new Date(2027, 0, 1))).toBe(2027)
  })

  it('в конце декабря 2026 коммерческая ставка берётся на 2027 год', () => {
    // 1998cc, 190 л.с., старше 3 лет: 82,1 × 20 000
    const r = calcCustoms({ ...base, powerHp: 190 }, EUR, DECEMBER_2026)
    expect(r.utilRub).toBe(1642000)
    expect(r.notes.util).toContain('2027')
  })

  it('электро 150 л.с. до 3 лет по ставкам 2027 года', () => {
    const r = calcCustoms({ ...base, fuel: 'ev', engineCc: 0, powerHp: 150, age: 'under3' }, EUR, DECEMBER_2026)
    expect(r.utilRub).toBe(1716000)
  })

  it('льгота физлица в 2027 году не меняется', () => {
    expect(calcCustoms(base, EUR, DECEMBER_2026).utilRub).toBe(5200)
  })

  it('нет ставок на нужный год — последние известные и предупреждение', () => {
    const r = calcCustoms({ ...base, powerHp: 190 }, EUR, new Date(2027, 11, 22))
    expect(r.utilRub).toBe(1642000)
    expect(r.warnings.some((w) => w.includes('2028'))).toBe(true)
  })
})

describe('электромобиль: пошлина, акциз, НДС', () => {
  it('15% пошлина + акциз по мощности + НДС 20% с суммы', () => {
    const r = calcCustoms({ ...base, fuel: 'ev', engineCc: 0, powerHp: 200, priceEur: 20000, age: 'under3' }, EUR)
    const priceRub = 20000 * EUR
    const duty = priceRub * 0.15
    const excise = 200 * 606
    expect(r.dutyRub).toBe(duty)
    expect(r.exciseRub).toBe(excise)
    expect(r.vatRub).toBeCloseTo((priceRub + duty + excise) * 0.2, 5)
  })

  it('до 90 л.с. акциз нулевой', () => {
    const r = calcCustoms({ ...base, fuel: 'ev', engineCc: 0, powerHp: 90 }, EUR)
    expect(r.exciseRub).toBe(0)
  })
})

describe('таможенный сбор', () => {
  it('ступень по таможенной стоимости', () => {
    // 10000 EUR * 100 = 1 000 000 RUB -> 4924
    expect(calcCustoms(base, EUR).customsFeeRub).toBe(4924)
  })

  it('непроверенная ступень даёт предупреждение', () => {
    const r = calcCustoms({ ...base, priceEur: 35000 }, EUR) // 3.5 млн RUB
    expect(r.customsFeeRub).toBe(19061)
    expect(r.warnings.some((w) => w.includes('сбора'))).toBe(true)
  })
})
