// api/track.ts
// Guarda las visitas y los clics del sitio en Supabase (`analytics_events`).
// Solo acepta valores de listas cerradas. La IP y el navegador se miran para
// frenar abusos y saber el tipo de aparato, pero no se guardan ni se registran.
// Runtime Node.js, firma Web.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import {
  EVENTS, PLACE_LABELS, SECTION_LABELS, SOURCE_EVENTS, SOURCE_LABELS, isKeyOf, type AnalyticsEvent, type DeviceKey,
} from '../src/lib/analytics/events.js'

// Sin localhost ni las vistas previas de Vercel: eso no son visitas.
const ORIGIN = 'https://www.empero.com.ar'
const MAX_BODY = 500
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const PRODUCT_ID = /^[\w-]{1,64}$/
const BOTS = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|pingdom|uptime/i

const WINDOW_MS = 60_000
const MAX_PER_WINDOW = 60
const MAX_IPS = 5_000
// En memoria: cada instancia de la función cuenta por su lado. Alcanza para frenar un abuso simple.
const hits = new Map<string, { count: number; start: number }>()

function isRateLimited(ip: string): boolean {
  const now = Date.now()
  const entry = hits.get(ip)
  if (!entry || now - entry.start > WINDOW_MS) {
    if (hits.size >= MAX_IPS) hits.clear()
    hits.set(ip, { count: 1, start: now })
    return false
  }
  entry.count++
  return entry.count > MAX_PER_WINDOW
}

const DAY_MS = 24 * 60 * 60_000
const MAX_PER_DAY = 20_000
const COUNT_EVERY_MS = 60_000
let dayCount = { at: 0, full: false }

/**
 * Tope de filas por día entre todos los visitantes. La ruta es pública y el Origin
 * se puede falsificar fuera del navegador: sin esto, alguien con muchas IP podría
 * llenar la base. Cada instancia cuenta como mucho una vez por minuto.
 */
async function isDayFull(supabase: SupabaseClient): Promise<boolean> {
  const now = Date.now()
  if (now - dayCount.at < COUNT_EVERY_MS) return dayCount.full
  const { count, error } = await supabase
    .from('analytics_events')
    .select('id', { count: 'exact', head: true })
    .gte('created_at', new Date(now - DAY_MS).toISOString())
  // Si no se puede contar, no se guarda.
  const full = error !== null || count === null || count >= MAX_PER_DAY
  if (full) console.error('track: no se guardan eventos', error ? 'no se pudo contar' : 'tope diario alcanzado')
  dayCount = { at: now, full }
  return full
}

function deviceOf(userAgent: string): DeviceKey {
  if (!userAgent) return 'unknown'
  if (/ipad|tablet/i.test(userAgent) || (/android/i.test(userAgent) && !/mobile/i.test(userAgent))) return 'tablet'
  return /mobi|iphone|android/i.test(userAgent) ? 'mobile' : 'desktop'
}

function isValidDetail(event: AnalyticsEvent, detail: unknown): boolean {
  if (event === 'section_view') return isKeyOf(SECTION_LABELS, detail)
  if (event === 'whatsapp_click' || event === 'phone_click') return isKeyOf(PLACE_LABELS, detail)
  if (event === 'product_view') return typeof detail === 'string' && PRODUCT_ID.test(detail)
  return detail === undefined
}

interface EventRow {
  event: AnalyticsEvent
  visitor_id: string
  detail: string | null
  source: string | null
}

/** Arma la fila solo con valores permitidos, o null si algo no corresponde. */
function parseEvent(text: string): EventRow | null {
  if (text.length > MAX_BODY) return null
  let body: Record<string, unknown> | null
  try {
    body = JSON.parse(text)
  } catch {
    return null
  }
  const event = EVENTS.find(name => name === body?.event)
  if (!body || !event || typeof body.visitorId !== 'string' || !UUID.test(body.visitorId)) return null
  if (!isValidDetail(event, body.detail)) return null
  const source = SOURCE_EVENTS.includes(event) ? body.source : undefined
  if (SOURCE_EVENTS.includes(event) && !isKeyOf(SOURCE_LABELS, source)) return null
  return {
    event,
    visitor_id: body.visitorId,
    detail: (body.detail as string | undefined) ?? null,
    source: (source as string | undefined) ?? null,
  }
}

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' },
  })
}

export async function POST(req: Request): Promise<Response> {
  if (req.headers.get('Origin') !== ORIGIN) return json({ error: 'Origen no permitido' }, 403)

  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'sin-ip'
  if (isRateLimited(ip)) return json({ error: 'Demasiadas solicitudes' }, 429)

  const row = parseEvent(await req.text().catch(() => ''))
  if (!row) return json({ error: 'Datos inválidos' }, 400)

  const userAgent = req.headers.get('User-Agent') ?? ''
  if (BOTS.test(userAgent)) return json({ ok: true }, 202)

  const supabaseUrl = process.env.SUPABASE_URL
  const supabaseKey = process.env.SUPABASE_SERVICE_KEY
  if (!supabaseUrl || !supabaseKey) return json({ error: 'Server misconfigured' }, 500)

  const supabase = createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false } })
  if (await isDayFull(supabase)) return json({ error: 'Medición en pausa' }, 503)
  const { error } = await supabase.from('analytics_events').insert({ ...row, device: deviceOf(userAgent) })
  if (error) {
    console.error('track: Supabase no guardó el evento', error.code)
    return json({ error: 'No se pudo guardar' }, 500)
  }
  return json({ ok: true }, 202)
}
