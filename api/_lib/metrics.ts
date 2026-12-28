// api/_lib/metrics.ts
// Totales de visitas de la medición propia (tabla `analytics_events`). Los usan
// /api/arcynox/metrics y /api/admin/metrics. Suma todo la función de Postgres
// `analytics_summary`: acá nunca llegan eventos sueltos ni números de visitante.
// La carpeta empieza con "_" para que Vercel no la publique como ruta.
import { createClient } from '@supabase/supabase-js'
import { DEVICE_LABELS, PLACE_LABELS, SECTION_LABELS, SOURCE_LABELS, isKeyOf } from '../../src/lib/analytics/events.js'
import type { AdminMetrics, MetricCount, MetricDay, MetricPeriod, SiteMetrics } from '../../src/types/metricas.js'

const TIMEOUT_MS = 8_000
const CACHE_MS = 5 * 60_000
const ALLOWED_DAYS = ['7', '14', '30', '60', '90']

interface Totals {
  visitors: number
  views: number
  sessions: number
  seconds: number
  whatsapp: number
  phone: number
  leads: number
  products: number
}

interface KeyCount {
  key: string
  count: number
}

/** Lo que devuelve `analytics_summary` (supabase-analytics.sql). */
interface Summary {
  current: Totals
  previous: Totals
  days: MetricDay[]
  did: AdminMetrics['did']
  devices: KeyCount[]
  sources: (KeyCount & { contacts: number })[]
  sections: KeyCount[]
  places: KeyCount[]
  products: MetricCount[]
  hours: { weekday: number; hour: number; count: number }[]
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
export async function metricsResponse(
  req: Request, route: string, pick: (metrics: AdminMetrics) => SiteMetrics,
): Promise<Response> {
  const days = new URL(req.url).searchParams.getAll('days')
  if (days.length !== 1 || !ALLOWED_DAYS.includes(days[0])) {
    return privateJson({ error: 'days tiene que ser 7, 14, 30, 60 o 90' }, 400)
  }
  try {
    return privateJson(pick(await siteMetrics(Number(days[0]))))
  } catch (err) {
    // Nunca se registra el error original: puede traer la clave o la dirección de la base.
    console.error(`${route}: ${err instanceof MetricsError ? err.message : 'error inesperado'}`)
    return privateJson({ error: 'No pudimos obtener las métricas' }, 500)
  }
}

const cache = new Map<number, { at: number; data: Promise<AdminMetrics> }>()

/** Guarda la promesa, así varios pedidos juntos hacen una sola consulta. Si falla, se borra. */
function siteMetrics(days: number): Promise<AdminMetrics> {
  const saved = cache.get(days)
  if (saved && Date.now() - saved.at < CACHE_MS) return saved.data
  const entry = { at: Date.now(), data: compute(days) }
  cache.set(days, entry)
  entry.data.catch(() => {
    if (cache.get(days) === entry) cache.delete(days)
  })
  return entry.data
}

async function fetchSummary(days: number): Promise<Summary> {
  const supabaseUrl = process.env.SUPABASE_URL
  const supabaseKey = process.env.SUPABASE_SERVICE_KEY
  if (!supabaseUrl || !supabaseKey) throw new MetricsError('faltan SUPABASE_URL o SUPABASE_SERVICE_KEY')

  const signal = AbortSignal.timeout(TIMEOUT_MS)
  const supabase = createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false } })
  const { data, error } = await supabase.rpc('analytics_summary', { p_days: days }).abortSignal(signal)
  if (signal.aborted) throw new MetricsError('Supabase no respondió a tiempo')
  if (error?.code === 'PGRST202') throw new MetricsError('falta correr supabase-analytics.sql en Supabase')
  if (error || !data) throw new MetricsError(`Supabase rechazó la consulta (${error?.code || 'sin código'})`)
  return data as Summary
}

const byCount = (a: MetricCount, b: MetricCount): number => b.count - a.count

/** Cambia cada clave por su nombre. Lo que no está en la lista propia no sale. */
function named<T extends KeyCount>(rows: T[], labels: Record<string, string>): (Omit<T, 'key'> & MetricCount)[] {
  return rows
    .filter(row => isKeyOf(labels, row.key))
    .map(({ key, ...row }) => ({ label: labels[key], ...row }))
    .sort(byCount)
}

async function compute(days: number): Promise<AdminMetrics> {
  const s = await fetchSummary(days)
  const period = (key: keyof Totals): MetricPeriod => ({ current: s.current[key], previous: s.previous[key] })
  const hours = Array.from({ length: 7 }, () => new Array<number>(24).fill(0))
  for (const { weekday, hour, count } of s.hours) hours[weekday - 1][hour] = count

  return {
    version: 1,
    visitors: period('visitors'),
    views: period('views'),
    sessions: period('sessions'),
    seconds: period('seconds'),
    days: s.days,
    // El sitio público es una sola página.
    pages: s.current.views > 0 ? [{ label: 'Inicio', count: s.current.views }] : [],
    sources: named(s.sources, SOURCE_LABELS),
    devices: named(s.devices, DEVICE_LABELS),
    whatsapp: period('whatsapp'),
    phone: period('phone'),
    leads: period('leads'),
    productViews: period('products'),
    did: s.did,
    sections: named(s.sections, SECTION_LABELS),
    places: named(s.places, PLACE_LABELS),
    products: s.products,
    hours,
  }
}
