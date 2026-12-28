// api/_lib/metrics.ts
// Totales de visitas desde Google Analytics 4. Los usan /api/arcynox/metrics y
// /api/admin/metrics. Hacia afuera solo salen números sumados y nombres de listas
// propias: nunca un texto que venga de Google (direcciones, campañas, referrers).
// La carpeta empieza con "_" para que Vercel no la publique como ruta.
import { JWT } from 'google-auth-library'
import type { MetricCount, MetricPeriod, SiteMetrics } from '../../src/types/metricas.js'

const HOST = 'www.empero.com.ar'
const TIME_ZONE = 'America/Argentina/Buenos_Aires'
const SCOPE = 'https://www.googleapis.com/auth/analytics.readonly'
const TIMEOUT_MS = 8_000
const CACHE_MS = 5 * 60_000
const MAX_ITEMS = 20
const ALLOWED_DAYS = ['7', '14', '30', '60', '90']

const PAGES = new Map([['/', 'Inicio']])
const OTHER_PAGES = 'Otras páginas'

const SOURCES = new Map([
  ['direct', 'Directo'],
  ['organic search', 'Búsqueda orgánica'],
  ['paid search', 'Anuncios de búsqueda'],
  ['organic social', 'Redes sociales'],
  ['paid social', 'Anuncios en redes sociales'],
  ['referral', 'Otros sitios'],
  ['email', 'Email'],
  ['ai assistant', 'Asistentes de IA'],
  ['organic video', 'Videos'],
  ['paid video', 'Anuncios en videos'],
  ['organic shopping', 'Sitios de compras'],
  ['paid shopping', 'Anuncios de compras'],
  ['display', 'Anuncios gráficos'],
  ['cross-network', 'Anuncios en varias redes'],
  ['paid other', 'Otros anuncios'],
  ['affiliates', 'Afiliados'],
  ['audio', 'Audio'],
  ['sms', 'SMS'],
  ['mobile push notifications', 'Notificaciones'],
])
const OTHER_SOURCES = 'Otros'

const DEVICES = new Map([
  ['mobile', 'Celular'],
  ['desktop', 'Computadora'],
  ['tablet', 'Tablet'],
])
const OTHER_DEVICES = 'Sin identificar'

interface Row {
  dimensionValues?: { value?: string }[]
  metricValues?: { value?: string }[]
}

interface Report {
  rows?: Row[]
  metadata?: { timeZone?: string }
}

/** Falla con un motivo escrito por nosotros: es lo único que se puede registrar. */
class MetricsError extends Error {}

/** Respuesta privada: sin caché, sin indexar y sin CORS. */
export function privateJson(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex',
    },
  })
}

/** Responde los totales del período pedido. Llamar solo después de validar el acceso. */
export async function metricsResponse(req: Request, route: string): Promise<Response> {
  const days = new URL(req.url).searchParams.getAll('days')
  if (days.length !== 1 || !ALLOWED_DAYS.includes(days[0])) {
    return privateJson({ error: 'days tiene que ser 7, 14, 30, 60 o 90' }, 400)
  }
  try {
    return privateJson(await siteMetrics(Number(days[0])))
  } catch (err) {
    // Nunca se registra el error original: puede traer la clave o la respuesta de Google.
    console.error(`${route}: ${err instanceof MetricsError ? err.message : 'error inesperado'}`)
    return privateJson({ error: 'No pudimos obtener las métricas' }, 500)
  }
}

const cache = new Map<number, { at: number; data: Promise<SiteMetrics> }>()

/** Guarda la promesa, así varios pedidos juntos hacen una sola llamada. Si falla, se borra. */
function siteMetrics(days: number): Promise<SiteMetrics> {
  const saved = cache.get(days)
  if (saved && Date.now() - saved.at < CACHE_MS) return saved.data
  const entry = { at: Date.now(), data: compute(days) }
  cache.set(days, entry)
  entry.data.catch(() => {
    if (cache.get(days) === entry) cache.delete(days)
  })
  return entry.data
}

const dayFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** "2026-12-28" corrido n días. */
function shiftDay(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

function readConfig(): { propertyId: string; email: string; key: string } {
  const propertyId = process.env.GA_PROPERTY_ID?.trim() ?? ''
  if (!/^\d+$/.test(propertyId)) throw new MetricsError('GA_PROPERTY_ID falta o no es un número')

  let account: { client_email?: unknown; private_key?: unknown } | null = null
  try {
    account = JSON.parse(process.env.GA_SERVICE_ACCOUNT_KEY ?? '')
  } catch {
    // El mensaje de JSON.parse incluye parte del texto: no se propaga.
  }
  if (typeof account?.client_email !== 'string' || typeof account.private_key !== 'string') {
    throw new MetricsError('GA_SERVICE_ACCOUNT_KEY falta o no es un JSON válido')
  }
  return {
    propertyId,
    email: account.client_email,
    // Al pegar el JSON en un panel, los saltos de línea pueden quedar escapados dos veces.
    key: account.private_key.replace(/\\n/g, '\n'),
  }
}

/** Corta la espera cuando vence el plazo, aunque la promesa no se pueda cancelar. */
function withDeadline<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const onAbort = (): void => reject(new MetricsError('Google no respondió a tiempo'))
    if (signal.aborted) return onAbort()
    signal.addEventListener('abort', onAbort, { once: true })
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', onAbort))
  })
}

async function runReports(requests: unknown[]): Promise<Report[]> {
  const { propertyId, email, key } = readConfig()
  // Un solo plazo para todo: autenticar, pedir y leer la respuesta.
  const signal = AbortSignal.timeout(TIMEOUT_MS)
  const timedOut = (): MetricsError => new MetricsError('Google no respondió a tiempo')

  let token: string | null | undefined
  try {
    const auth = new JWT({ email, key, scopes: [SCOPE] })
    token = (await withDeadline(auth.getAccessToken(), signal)).token
  } catch {
    throw signal.aborted ? timedOut() : new MetricsError('Google rechazó la cuenta de servicio')
  }
  if (!token) throw new MetricsError('Google no entregó un token')

  let body: { reports?: Report[] }
  try {
    const res = await fetch(
      `https://analyticsdata.googleapis.com/v1beta/properties/${propertyId}:batchRunReports`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ requests }),
        signal,
      },
    )
    if (!res.ok) throw new MetricsError(`Google Analytics respondió ${res.status}`)
    body = await res.json()
  } catch (err) {
    if (err instanceof MetricsError) throw err
    throw signal.aborted ? timedOut() : new MetricsError('no se pudo leer la respuesta de Google Analytics')
  }
  if (body?.reports?.length !== requests.length) throw new MetricsError('Google Analytics devolvió reportes incompletos')
  return body.reports
}

/** Entero y >= 0. Google manda los números como texto. */
function metric(row: Row | undefined, index: number): number {
  const n = Math.round(Number(row?.metricValues?.[index]?.value))
  return Number.isFinite(n) && n > 0 ? n : 0
}

function dimension(row: Row): string {
  return row.dimensionValues?.[0]?.value ?? ''
}

/** Suma las filas por nombre de la lista propia; lo que no está en ella va a `other`. */
function countBy(report: Report, names: Map<string, string>, other: string): MetricCount[] {
  const totals = new Map<string, number>()
  for (const row of report.rows ?? []) {
    const label = names.get(dimension(row).toLowerCase()) ?? other
    totals.set(label, (totals.get(label) ?? 0) + metric(row, 0))
  }
  return [...totals]
    .map(([label, count]) => ({ label, count }))
    .filter(item => item.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, MAX_ITEMS)
}

/** Buenos Aires figura con dos nombres, y el resto de las provincias tiene la misma hora. */
function isArgentina(timeZone: string): boolean {
  return timeZone.startsWith('America/Argentina/') || timeZone === 'America/Buenos_Aires'
}

async function compute(days: number): Promise<SiteMetrics> {
  const today = dayFmt.format(new Date())
  const firstDay = shiftDay(today, 1 - days)
  const current = { startDate: firstDay, endDate: today, name: 'current' }
  const previous = { startDate: shiftDay(firstDay, -days), endDate: shiftDay(firstDay, -1), name: 'previous' }

  // El tag también se carga en localhost y en el panel: eso no son visitas.
  const dimensionFilter = {
    andGroup: {
      expressions: [
        { filter: { fieldName: 'hostName', stringFilter: { matchType: 'EXACT', value: HOST } } },
        {
          notExpression: {
            filter: { fieldName: 'pagePath', stringFilter: { matchType: 'BEGINS_WITH', value: '/admin' } },
          },
        },
      ],
    },
  }
  const report = (metrics: string[], dimensions: string[], dateRanges = [current]): unknown => ({
    dateRanges,
    dimensions: dimensions.map(name => ({ name })),
    metrics: metrics.map(name => ({ name })),
    dimensionFilter,
  })

  const [totals, daily, pages, sources, devices] = await runReports([
    // Con dos períodos, Google agrega solo la dimensión "dateRange" con el nombre de cada uno.
    report(['activeUsers', 'screenPageViews', 'sessions', 'averageSessionDuration'], [], [current, previous]),
    report(['activeUsers', 'screenPageViews'], ['date']),
    report(['screenPageViews'], ['pagePath']),
    report(['sessions'], ['sessionDefaultChannelGroup']),
    report(['activeUsers'], ['deviceCategory']),
  ])

  const timeZone = totals.metadata?.timeZone
  if (timeZone && !isArgentina(timeZone)) {
    console.warn('métricas: la propiedad de GA4 no usa la zona horaria de Argentina; los días pueden quedar corridos')
  }

  const now = totals.rows?.find(row => dimension(row) === current.name)
  const before = totals.rows?.find(row => dimension(row) === previous.name)
  const period = (index: number): MetricPeriod => ({ current: metric(now, index), previous: metric(before, index) })
  const byDay = new Map(daily.rows?.map(row => [dimension(row), row]))

  return {
    version: 1,
    visitors: period(0),
    views: period(1),
    sessions: period(2),
    seconds: period(3),
    days: Array.from({ length: days }, (_, i) => {
      const date = shiftDay(firstDay, i)
      const row = byDay.get(date.replaceAll('-', ''))
      return { date, visitors: metric(row, 0), views: metric(row, 1) }
    }),
    pages: countBy(pages, PAGES, OTHER_PAGES),
    sources: countBy(sources, SOURCES, OTHER_SOURCES),
    devices: countBy(devices, DEVICES, OTHER_DEVICES),
  }
}
