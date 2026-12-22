import { describe, expect, it } from 'vitest'
import { DELIVERY_PRESETS, sourceFromUrl, usaCommissionUsd } from './presets'

describe('sourceFromUrl', () => {
  it('США: copart, iaai, bid.cars', () => {
    expect(sourceFromUrl('https://www.copart.com/lot/123')).toBe('usa')
    expect(sourceFromUrl('https://www.iaai.com/VehicleDetail/123')).toBe('usa')
    expect(sourceFromUrl('https://bid.cars/en/lot/0-41234567-2019-toyota-camry')).toBe('usa')
  })

  it('Китай: che168, dongchedi', () => {
    expect(sourceFromUrl('https://www.che168.com/dealer/470979/12345.html')).toBe('china')
    expect(sourceFromUrl('https://www.dongchedi.com/usedcar/123')).toBe('china')
  })

  it('Корея: encar', () => {
    expect(sourceFromUrl('https://fem.encar.com/cars/detail/41900761')).toBe('korea')
  })

  it('неизвестный сайт — null', () => {
    expect(sourceFromUrl('https://auto.ru/cars/123')).toBeNull()
    expect(sourceFromUrl('')).toBeNull()
  })
})

describe('usaCommissionUsd', () => {
  it('до 20 000 USD включительно — 600', () => {
    expect(usaCommissionUsd(15_000)).toBe(600)
    expect(usaCommissionUsd(20_000)).toBe(600)
  })

  it('дороже 20 000 USD — 1200', () => {
    expect(usaCommissionUsd(20_001)).toBe(1200)
  })
})

describe('DELIVERY_PRESETS', () => {
  it('США: 4000 USD до границы, 80 тыс. по РФ', () => {
    expect(DELIVERY_PRESETS.usa).toEqual({ toBorder: 4000, currency: 'USD', rf: 80_000 })
  })

  it('Корея: 50 тыс. ₽ до границы, 200 тыс. по РФ', () => {
    expect(DELIVERY_PRESETS.korea).toEqual({ toBorder: 50_000, currency: 'RUB', rf: 200_000 })
  })

  it('Китай: 100 тыс. ₽ до границы, 200 тыс. по РФ', () => {
    expect(DELIVERY_PRESETS.china).toEqual({ toBorder: 100_000, currency: 'RUB', rf: 200_000 })
  })
})
