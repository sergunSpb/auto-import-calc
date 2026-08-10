// Yandex Cloud Function: прокси к api.encar.com c CORS для SPA.
// Деплой: см. README, раздел «Прокси Encar».
// Путь /v1/readside/vehicle/{id} может приехать в event.path, event.url или ?path= —
// зависит от способа вызова (прямой HTTP, API Gateway), поэтому ищем его по шаблону.

const VEHICLE_PATH = /\/v1\/readside\/vehicle\/\d+/

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
}

export async function handler(event) {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: CORS }
  }

  const candidates = [event.queryStringParameters?.path, event.path, event.url]
  const path = candidates.map((c) => String(c ?? '').match(VEHICLE_PATH)?.[0]).find(Boolean)
  if (!path) {
    return { statusCode: 400, headers: CORS, body: JSON.stringify({ error: 'bad path' }) }
  }

  const resp = await fetch(`https://api.encar.com${path}`, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36',
      Referer: 'https://fem.encar.com/',
    },
  })

  return {
    statusCode: resp.status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
    body: await resp.text(),
  }
}
