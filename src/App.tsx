import { useEffect, useMemo, useState } from 'react'
import { bookmarkletHref } from './bookmarklet'
import { ageCategory, calcCustoms, tariffs, type Fuel } from './calc/customs'
import { parseImportParams } from './importParams'
import { extractEncarId, fetchEncarListing } from './parsers/encar'
import { DELIVERY_PRESETS, SOURCE_LABELS, sourceFromUrl, usaCommissionUsd, type Source } from './presets'
import { FALLBACK_RATES, fetchCbrRates, toRub, type Currency, type Rates } from './rates'
import './App.css'

interface Form {
  name: string
  url: string
  source: Source | null // страна покупки; null — не определена
  price: number
  currency: Currency
  manufactured: string // YYYY-MM
  engineCc: number
  powerHp: number
  fuel: Fuel
  personalUse: boolean
  deliveryToBorder: number
  deliveryToBorderCurrency: Currency
  deliveryRf: number
  paperwork: number // СБКТС + ЭПТС + брокер + СВХ
  commission: number // комиссия компании-посредника, ₽; для США считается автоматически
  other: number
}

interface Offer {
  form: Form
  totalRub: number
  savedAt: string
}

const DEFAULT_FORM: Form = {
  name: '',
  url: '',
  source: 'usa',
  price: 15000,
  currency: 'USD',
  manufactured: '2022-06',
  engineCc: 1998,
  powerHp: 150,
  fuel: 'ice',
  personalUse: true,
  deliveryToBorder: DELIVERY_PRESETS.usa.toBorder,
  deliveryToBorderCurrency: DELIVERY_PRESETS.usa.currency,
  deliveryRf: DELIVERY_PRESETS.usa.rf,
  paperwork: 110000,
  commission: 0,
  other: 0,
}

function withDeliveryPreset(f: Form, source: Source | null): Form {
  if (!source) return f
  const p = DELIVERY_PRESETS[source]
  return { ...f, source, deliveryToBorder: p.toBorder, deliveryToBorderCurrency: p.currency, deliveryRf: p.rf }
}

const OFFERS_KEY = 'offers'
const AGE_LABELS = { under3: 'младше 3 лет', '3to5': '3–5 лет', over5: 'старше 5 лет' } as const

const fmt = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 })
const rub = (n: number) => `${fmt.format(Math.round(n))} ₽`

// Пустое поле вместо 0 — иначе ноль в контролируемом number-инпуте не даёт стереть себя.
const blankZero = (n: number) => (n === 0 ? '' : n)

const MONTHS = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек']
const THIS_YEAR = new Date().getFullYear()
const YEARS = Array.from({ length: 31 }, (_, i) => String(THIS_YEAR - i))

function loadOffers(): Offer[] {
  try {
    const offers = JSON.parse(localStorage.getItem(OFFERS_KEY) ?? '[]') as (Offer & {
      form: Form & { sbkts?: number; brokerSvh?: number }
    })[]
    // миграция сохранённых до объединения полей СБКТС и брокера в одно и до появления страны покупки
    return offers.map((o) => ({
      ...o,
      form: {
        ...o.form,
        source: o.form.source ?? sourceFromUrl(o.form.url),
        paperwork: o.form.paperwork ?? (o.form.sbkts ?? 0) + (o.form.brokerSvh ?? 0),
        commission: o.form.commission ?? 0,
      },
    }))
  } catch {
    return []
  }
}

function useBreakdown(form: Form, rates: Rates) {
  return useMemo(() => {
    const age = ageCategory(form.manufactured)
    const priceRub = toRub(form.price, form.currency, rates)
    const priceEur = priceRub / rates.EUR
    const calc = calcCustoms(
      {
        priceEur,
        engineCc: form.fuel === 'ev' ? 0 : form.engineCc,
        powerHp: form.powerHp,
        fuel: form.fuel,
        age,
        personalUse: form.personalUse,
      },
      rates.EUR,
    )
    const deliveryToBorderRub = toRub(form.deliveryToBorder, form.deliveryToBorderCurrency, rates)
    const priceUsd = form.currency === 'USD' ? form.price : priceRub / rates.USD
    const commissionUsd = form.source === 'usa' ? usaCommissionUsd(priceUsd) : null
    const commissionRub = commissionUsd === null ? form.commission : toRub(commissionUsd, 'USD', rates)
    const totalRub =
      priceRub +
      calc.dutyRub +
      calc.exciseRub +
      calc.vatRub +
      calc.utilRub +
      calc.customsFeeRub +
      deliveryToBorderRub +
      form.deliveryRf +
      form.paperwork +
      commissionRub +
      form.other
    return { age, priceRub, deliveryToBorderRub, commissionUsd, commissionRub, totalRub, ...calc }
  }, [form, rates])
}

export default function App() {
  const [form, setForm] = useState<Form>(DEFAULT_FORM)
  const [rates, setRates] = useState<Rates>(FALLBACK_RATES)
  const [ratesStatus, setRatesStatus] = useState('курсы: загрузка…')
  const [offers, setOffers] = useState<Offer[]>(loadOffers)
  const [urlStatus, setUrlStatus] = useState<{ kind: 'idle' | 'loading' | 'ok' | 'error'; text?: string }>({
    kind: 'idle',
  })
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    const imported = parseImportParams(window.location.search)
    if (imported) {
      setForm((f) => withDeliveryPreset({ ...f, ...imported }, sourceFromUrl(imported.url ?? '')))
      setUrlStatus({
        kind: 'ok',
        text: 'Данные загружены из букмарклета — проверьте поля, особенно мощность и цену.',
      })
      window.history.replaceState(null, '', window.location.pathname)
    }
  }, [])

  useEffect(() => {
    fetchCbrRates()
      .then((r) => {
        setRates(r)
        setRatesStatus(`курс ЦБ: € ${r.EUR.toFixed(2)} · $ ${r.USD.toFixed(2)} · ₩ ${r.KRW.toFixed(3)} · ¥ ${r.CNY.toFixed(2)}`)
      })
      .catch(() => setRatesStatus('курсы ЦБ недоступны — используются примерные значения'))
  }, [])

  const b = useBreakdown(form, rates)

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => ({ ...f, [key]: value }))
  const num = (key: keyof Form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    set(key, Number(e.target.value) as never)

  const saveOffer = () => {
    const name = form.name.trim() || `${form.fuel === 'ev' ? 'EV' : `${form.engineCc} см³`}, ${form.manufactured}`
    const next = [...offers, { form: { ...form, name }, totalRub: b.totalRub, savedAt: new Date().toISOString() }]
      .sort((a, z) => a.totalRub - z.totalRub)
    setOffers(next)
    localStorage.setItem(OFFERS_KEY, JSON.stringify(next))
  }

  const loadFromUrl = async () => {
    setUrlStatus({ kind: 'loading' })
    try {
      const l = await fetchEncarListing(form.url)
      setForm((f) =>
        withDeliveryPreset(
          {
            ...f,
            name: l.name,
            price: l.priceKrw,
            currency: 'KRW',
            manufactured: l.manufactured,
            engineCc: l.engineCc,
            fuel: l.fuel,
          },
          'korea',
        ),
      )
      setUrlStatus({
        kind: 'ok',
        text: `Загружено: ${l.name}, пробег ${fmt.format(l.mileageKm)} км. Мощность (л.с.) Encar не отдаёт — проверьте вручную.`,
      })
    } catch (e) {
      setUrlStatus({ kind: 'error', text: e instanceof Error ? e.message : 'Не удалось загрузить объявление' })
    }
  }

  const removeOffer = (i: number) => {
    const next = offers.filter((_, idx) => idx !== i)
    setOffers(next)
    localStorage.setItem(OFFERS_KEY, JSON.stringify(next))
  }

  return (
    <main>
      <header>
        <h1>Авто из США / Кореи / Китая — цена под ключ</h1>
        <p className="muted">
          Тарифы {tariffs.version} · {ratesStatus}
        </p>
      </header>

      <div className="layout">
        <section className="card">
          <h2>Автомобиль</h2>
          <label>
            Название / заметка
            <input value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="Kia K5, лот #123" />
          </label>
          <label>
            Ссылка на объявление
            <span className="url-row">
              <input value={form.url} onChange={(e) => set('url', e.target.value)} placeholder="https://encar.com/…" />
              <button
                type="button"
                onClick={loadFromUrl}
                disabled={urlStatus.kind === 'loading' || !extractEncarId(form.url)}
              >
                {urlStatus.kind === 'loading' ? 'Загрузка…' : 'Загрузить'}
              </button>
            </span>
          </label>
          {urlStatus.text && (
            <p className={urlStatus.kind === 'error' ? 'warning' : 'muted small'}>{urlStatus.text}</p>
          )}
          <div className="row">
            <label>
              Цена
              <input type="number" min="0" placeholder="0" value={blankZero(form.price)} onChange={num('price')} />
            </label>
            <label>
              Валюта
              <select value={form.currency} onChange={(e) => set('currency', e.target.value as Currency)}>
                <option>USD</option>
                <option>EUR</option>
                <option>KRW</option>
                <option>CNY</option>
                <option>RUB</option>
              </select>
            </label>
            <label>
              Год выпуска
              <select
                value={form.manufactured.slice(0, 4)}
                onChange={(e) => set('manufactured', `${e.target.value}-${form.manufactured.slice(5, 7)}`)}
              >
                {YEARS.map((y) => (
                  <option key={y}>{y}</option>
                ))}
              </select>
            </label>
            <label>
              Месяц
              <select
                value={form.manufactured.slice(5, 7)}
                onChange={(e) => set('manufactured', `${form.manufactured.slice(0, 4)}-${e.target.value}`)}
              >
                {MONTHS.map((m, i) => (
                  <option key={m} value={String(i + 1).padStart(2, '0')}>
                    {m}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="row">
            <label>
              Двигатель
              <select value={form.fuel} onChange={(e) => set('fuel', e.target.value as Fuel)}>
                <option value="ice">Бензин / дизель / гибрид</option>
                <option value="hybrid">Последовательный гибрид</option>
                <option value="ev">Электро</option>
              </select>
            </label>
            {form.fuel !== 'ev' && (
              <label>
                Объём, см³
                <input type="number" min="0" placeholder="0" value={blankZero(form.engineCc)} onChange={num('engineCc')} />
              </label>
            )}
            <label>
              Мощность, л.с.
              <input type="number" min="0" placeholder="0" value={blankZero(form.powerHp)} onChange={num('powerHp')} />
            </label>
          </div>
          <label className="check">
            <input type="checkbox" checked={form.personalUse} onChange={(e) => set('personalUse', e.target.checked)} />
            Для личного пользования (льготный утильсбор до 160 л.с. и до 3 л, для электро/гибрида — до 80 л.с.)
          </label>

          <h2>Доставка и оформление</h2>
          <p className="presets">
            <span className="muted small">Пресеты доставки:</span>
            {(Object.keys(DELIVERY_PRESETS) as Source[]).map((s) => (
              <button key={s} type="button" className="link" onClick={() => setForm((f) => withDeliveryPreset(f, s))}>
                {SOURCE_LABELS[s]}
              </button>
            ))}
          </p>
          <div className="row">
            <label>
              До границы РФ
              <input type="number" min="0" placeholder="0" value={blankZero(form.deliveryToBorder)} onChange={num('deliveryToBorder')} />
            </label>
            <label>
              Валюта
              <select
                value={form.deliveryToBorderCurrency}
                onChange={(e) => set('deliveryToBorderCurrency', e.target.value as Currency)}
              >
                <option>USD</option>
                <option>EUR</option>
                <option>KRW</option>
                <option>CNY</option>
                <option>RUB</option>
              </select>
            </label>
            <label>
              По РФ, ₽
              <input type="number" min="0" placeholder="0" value={blankZero(form.deliveryRf)} onChange={num('deliveryRf')} />
            </label>
          </div>
          <div className="row">
            <label>
              СБКТС + ЭПТС + брокер, ₽
              <input type="number" min="0" placeholder="0" value={blankZero(form.paperwork)} onChange={num('paperwork')} />
            </label>
            <label>
              Комиссия компании, {b.commissionUsd === null ? '₽' : '$ (США, авто)'}
              <input
                type="number"
                min="0"
                placeholder="0"
                disabled={b.commissionUsd !== null}
                value={blankZero(b.commissionUsd ?? form.commission)}
                onChange={num('commission')}
              />
            </label>
            <label>
              Прочее, ₽
              <input type="number" min="0" placeholder="0" value={blankZero(form.other)} onChange={num('other')} />
            </label>
          </div>
        </section>

        <section className="card result">
          <h2>Расчёт · {AGE_LABELS[b.age]}</h2>
          <dl>
            <div>
              <dt>
                Автомобиль
                {form.currency !== 'RUB' && (
                  <span className="note">{`${fmt.format(form.price)} ${form.currency} по курсу ЦБ`}</span>
                )}
              </dt>
              <dd>{rub(b.priceRub)}</dd>
            </div>
            <div title={b.notes.duty}>
              <dt>Пошлина<span className="note">{b.notes.duty}</span></dt>
              <dd>{rub(b.dutyRub)}</dd>
            </div>
            {b.exciseRub > 0 && (
              <div title={b.notes.excise}>
                <dt>Акциз<span className="note">{b.notes.excise}</span></dt>
                <dd>{rub(b.exciseRub)}</dd>
              </div>
            )}
            {b.vatRub > 0 && (
              <div title={b.notes.vat}>
                <dt>НДС<span className="note">{b.notes.vat}</span></dt>
                <dd>{rub(b.vatRub)}</dd>
              </div>
            )}
            <div title={b.notes.util}>
              <dt>Утильсбор<span className="note">{b.notes.util}</span></dt>
              <dd>{rub(b.utilRub)}</dd>
            </div>
            <div title={b.notes.customsFee}>
              <dt>Таможенный сбор<span className="note">{b.notes.customsFee}</span></dt>
              <dd>{rub(b.customsFeeRub)}</dd>
            </div>
            <div>
              <dt>
                Доставка до границы
                {form.deliveryToBorderCurrency !== 'RUB' && (
                  <span className="note">{`${fmt.format(form.deliveryToBorder)} ${form.deliveryToBorderCurrency} по курсу ЦБ`}</span>
                )}
              </dt>
              <dd>{rub(b.deliveryToBorderRub)}</dd>
            </div>
            <div><dt>Доставка по РФ</dt><dd>{rub(form.deliveryRf)}</dd></div>
            <div>
              <dt>Оформление<span className="note">СБКТС, ЭПТС, брокер, СВХ</span></dt>
              <dd>{rub(form.paperwork)}</dd>
            </div>
            {b.commissionRub > 0 && (
              <div>
                <dt>
                  Комиссия компании
                  {b.commissionUsd !== null && (
                    <span className="note">{`${fmt.format(b.commissionUsd)} USD по курсу ЦБ`}</span>
                  )}
                </dt>
                <dd>{rub(b.commissionRub)}</dd>
              </div>
            )}
            {form.other > 0 && <div><dt>Прочее</dt><dd>{rub(form.other)}</dd></div>}
          </dl>
          <p className="total">Итого: {rub(b.totalRub)}</p>
          {b.warnings.map((w) => (
            <p key={w} className="warning">⚠ {w}</p>
          ))}
          <button type="button" onClick={saveOffer}>Сохранить в сравнение</button>
          <p className="muted small">
            Расчёт предварительный, для физлица. Ставки требуют сверки с таможенным брокером.
          </p>
        </section>
      </div>

      <section className="card">
        <h2>Букмарклет: Copart · IAAI · bid.cars · che168</h2>
        <p className="muted small">
          Способ 1: перетащите кнопку в панель закладок (в Chrome панель включается Cmd+Shift+B / Ctrl+Shift+B).
        </p>
        <p className="bookmarklet-row">
          <a
            className="bookmarklet"
            // React блокирует javascript:-ссылки в href, поэтому атрибут ставится через ref
            ref={(el) => el?.setAttribute('href', bookmarkletHref(window.location.origin + window.location.pathname))}
            onClick={(e) => e.preventDefault()}
          >
            → В калькулятор
          </a>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(bookmarkletHref(window.location.origin + window.location.pathname))
              setCopied(true)
            }}
          >
            {copied ? 'Скопировано ✓' : 'Скопировать код'}
          </button>
        </p>
        <p className="muted small">
          Способ 2: нажмите «Скопировать код», затем в браузере создайте закладку вручную (Закладки → Менеджер
          закладок → Добавить закладку): имя любое, в поле «URL» вставьте скопированное. Если после вставки в начале
          пропало «javascript:» — допишите его руками. На странице объявления нажмите закладку — данные подставятся
          в калькулятор. Encar загружается по ссылке, букмарклет для него не нужен.
        </p>
      </section>

      {offers.length > 0 && (
        <section className="card">
          <h2>Сравнение предложений</h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>#</th><th>Название</th><th>Ссылка</th><th>Итого под ключ</th><th></th></tr>
              </thead>
              <tbody>
                {offers.map((o, i) => (
                  <tr key={o.savedAt} className={i === 0 ? 'best' : undefined}>
                    <td>{i + 1}</td>
                    <td>{o.form.name}</td>
                    <td>{o.form.url && <a href={o.form.url} target="_blank" rel="noreferrer">объявление</a>}</td>
                    <td>{rub(o.totalRub)}</td>
                    <td>
                      <button type="button" className="link" onClick={() => setForm(o.form)}>открыть</button>
                      <button type="button" className="link danger" onClick={() => removeOffer(i)}>удалить</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <div className="sticky-total">
        <span>Итого под ключ</span>
        <span>{rub(b.totalRub)}</span>
      </div>
    </main>
  )
}
