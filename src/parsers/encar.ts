import type { Fuel } from '../calc/customs'

export interface EncarListing {
  name: string
  priceKrw: number
  manufactured: string // YYYY-MM
  engineCc: number
  fuel: Fuel
  mileageKm: number
}

interface EncarVehicle {
  category: {
    manufacturerEnglishName: string
    modelGroupEnglishName: string
    gradeEnglishName: string | null
    yearMonth: string // "201701"
  }
  advertisement: { price: number } // в манвонах (10 000 KRW)
  spec: { displacement: number; fuelName: string; mileage: number }
}

const KRW_PER_MANWON = 10000

// fem.encar.com/cars/detail/41900761, www.encar.com/dc/dc_cardetailview.do?...carid=41900761
export function extractEncarId(url: string): string | null {
  const m = url.match(/encar\.com\/cars\/detail\/(\d+)/) ?? url.match(/[?&]carid=(\d+)/i)
  return m?.[1] ?? null
}

// Мощности в API нет — пользователь заполняет руками.
export function mapEncarVehicle(v: EncarVehicle): EncarListing {
  const c = v.category
  const ym = c.yearMonth
  const fuel = v.spec.fuelName
  return {
    name: [c.manufacturerEnglishName, c.modelGroupEnglishName, c.gradeEnglishName].filter(Boolean).join(' '),
    priceKrw: v.advertisement.price * KRW_PER_MANWON,
    manufactured: `${ym.slice(0, 4)}-${ym.slice(4, 6)}`,
    engineCc: v.spec.displacement,
    // "전기" — электро; "가솔린+전기" и прочие гибриды считаем как ДВС, тип пользователь уточняет сам
    fuel: fuel === '전기' ? 'ev' : 'ice',
    mileageKm: v.spec.mileage,
  }
}

// Dev: vite-прокси /api/encar -> api.encar.com (путь как есть).
// Prod: функция Yandex Cloud из VITE_ENCAR_PROXY — прямой вызов не принимает
// путь после id функции, поэтому путь передаётся query-параметром ?path=.
const PROXY_BASE: string | undefined = import.meta.env.VITE_ENCAR_PROXY

export async function fetchEncarListing(url: string): Promise<EncarListing> {
  const id = extractEncarId(url)
  if (!id) throw new Error('Не удалось извлечь id объявления из ссылки Encar')
  const path = `/v1/readside/vehicle/${id}`
  const target = PROXY_BASE ? `${PROXY_BASE}?path=${encodeURIComponent(path)}` : `/api/encar${path}`
  const resp = await fetch(target)
  if (!resp.ok) throw new Error(`Encar: HTTP ${resp.status}`)
  return mapEncarVehicle((await resp.json()) as EncarVehicle)
}
