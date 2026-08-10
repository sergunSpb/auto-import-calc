import { describe, expect, it } from 'vitest'
import { bookmarkletHref } from './bookmarklet'
import { parseImportParams } from './importParams'

describe('parseImportParams', () => {
  it('полный набор параметров', () => {
    const f = parseImportParams(
      '?name=2021+Toyota+Camry&url=https%3A%2F%2Fwww.copart.com%2Flot%2F123&price=15250&cur=usd&ym=2021-05&cc=2487&hp=208&fuel=ice',
    )
    expect(f).toEqual({
      name: '2021 Toyota Camry',
      url: 'https://www.copart.com/lot/123',
      price: 15250,
      currency: 'USD',
      manufactured: '2021-05',
      engineCc: 2487,
      powerHp: 208,
      fuel: 'ice',
    })
  })

  it('невалидные значения отбрасываются, валидные остаются', () => {
    const f = parseImportParams('?price=-5&cur=GBP&ym=2021-13&fuel=diesel&cc=1998&url=javascript:alert(1)')
    expect(f).toEqual({ engineCc: 1998 })
  })

  it('пустая строка — null', () => {
    expect(parseImportParams('')).toBeNull()
    expect(parseImportParams('?foo=bar')).toBeNull()
  })
})

describe('bookmarkletHref', () => {
  it('подставляет адрес приложения и кодируется в javascript:', () => {
    const href = bookmarkletHref('https://example.com/calc/')
    expect(href.startsWith('javascript:')).toBe(true)
    expect(decodeURIComponent(href)).toContain("'https://example.com/calc/'")
    expect(decodeURIComponent(href)).toContain('copart.com')
    expect(decodeURIComponent(href)).toContain('bid.cars')
  })

  it('код букмарклета синтаксически валиден', () => {
    const js = decodeURIComponent(bookmarkletHref('https://x.test/').slice('javascript:'.length))
    expect(() => new Function(js)).not.toThrow()
  })
})
