import { describe, expect, it } from 'vitest'
import fixture from './__fixtures__/encar-vehicle.json'
import { extractEncarId, mapEncarVehicle } from './encar'

describe('extractEncarId', () => {
  it('ссылка нового сайта fem.encar.com', () => {
    expect(extractEncarId('https://fem.encar.com/cars/detail/41900761?pageid=fc_carsearch')).toBe('41900761')
  })

  it('ссылка старого сайта с carid', () => {
    expect(extractEncarId('http://www.encar.com/dc/dc_cardetailview.do?method=kor&carid=41900761')).toBe('41900761')
  })

  it('чужая ссылка — null', () => {
    expect(extractEncarId('https://www.copart.com/lot/12345')).toBeNull()
  })
})

describe('mapEncarVehicle', () => {
  const listing = mapEncarVehicle(fixture)

  it('имя из производителя, модели и комплектации', () => {
    expect(listing.name).toBe('Genesis G80 3.3 GDI AWD')
  })

  it('цена из манвонов в воны', () => {
    expect(listing.priceKrw).toBe(19_700_000)
  })

  it('дата выпуска YYYY-MM', () => {
    expect(listing.manufactured).toBe('2017-01')
  })

  it('объём, топливо, пробег', () => {
    expect(listing.engineCc).toBe(3342)
    expect(listing.fuel).toBe('ice')
    expect(listing.mileageKm).toBe(54889)
  })

  it('электро определяется по fuelName', () => {
    const ev = mapEncarVehicle({ ...fixture, spec: { ...fixture.spec, fuelName: '전기' } })
    expect(ev.fuel).toBe('ev')
  })
})
