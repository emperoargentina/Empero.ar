import { SOURCE_EVENTS, SOURCE_LABELS, isKeyOf, type AnalyticsEvent, type SourceKey } from './events'

// Medición propia del sitio: manda a /api/track qué pasó, un número de visitante
// al azar y de qué tipo de lugar vino. Nunca manda lo que se escribe en el
// formulario, direcciones ni campañas. Si algo falla, el sitio sigue igual.

const VISITOR_KEY = 'empero_visitor'
const SOURCE_KEY = 'empero_source'
const SOURCE_MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000

const SEARCH_ENGINES = /(^|\.)(bing|yahoo|duckduckgo|ecosia|yandex|search\.brave)\./
const META = /(^|\.)(facebook|fb|instagram|messenger)\.(com|me)$/
const SOCIAL = /(^|\.)(tiktok|x|twitter|linkedin|youtube|pinterest)\.com$|(^|\.)(t\.co|lnkd\.in)$/
const AI_ASSISTANTS = /(^|\.)(chatgpt\.com|openai\.com|perplexity\.ai|gemini\.google\.com|copilot\.microsoft\.com|claude\.ai)$/

function referrerHost(): string {
  try {
    return new URL(document.referrer).hostname.toLowerCase().replace(/^www\./, '')
  } catch {
    return ''
  }
}

/** De dónde vino esta visita, siempre como una opción de la lista cerrada. */
function landingSource(): SourceKey {
  const params = new URLSearchParams(window.location.search)
  const utm = (params.get('utm_source') ?? '').trim().toLowerCase()
  const paid = /^(cpc|ppc|paid|paidsearch)$/i.test(params.get('utm_medium') ?? '')

  if (['gclid', 'gbraid', 'wbraid', 'gad_source', 'gad_campaignid'].some(k => params.has(k))) return 'google_ads'
  if (utm === 'google' && paid) return 'google_ads'
  if (/^(facebook|fb|instagram|ig|meta|messenger)$/.test(utm) || params.has('fbclid')) return 'meta'
  if (AI_ASSISTANTS.test(utm)) return 'ai'
  if (utm) return 'campaign'

  const host = referrerHost()
  const own = window.location.hostname.toLowerCase().replace(/^www\./, '')
  if (!host || host === own || host.endsWith(`.${own}`)) return 'direct'
  // Gemini va antes que Google: también termina en google.com.
  if (AI_ASSISTANTS.test(host)) return 'ai'
  if (/^google\.[a-z.]+$/.test(host) || host === 'com.google.android.googlequicksearchbox') return 'google_organic'
  if (SEARCH_ENGINES.test(host)) return 'search_other'
  if (META.test(host)) return 'meta'
  if (SOCIAL.test(host)) return 'social'
  return 'referral'
}

/** La última fuente que no fue directa: volver escribiendo la dirección no borra el anuncio que lo trajo. */
function savedSource(): SourceKey {
  try {
    const saved = JSON.parse(localStorage.getItem(SOURCE_KEY) ?? 'null') as { s?: unknown; t?: unknown } | null
    if (isKeyOf(SOURCE_LABELS, saved?.s) && Date.now() - Number(saved.t) < SOURCE_MAX_AGE_MS) return saved.s
  } catch {
    // Un valor roto cuenta como directo.
  }
  return 'direct'
}

function visitorId(): string {
  let id = localStorage.getItem(VISITOR_KEY)
  if (!id) {
    id = crypto.randomUUID()
    localStorage.setItem(VISITOR_KEY, id)
  }
  return id
}

export function track(event: AnalyticsEvent, detail?: string): void {
  try {
    if (navigator.webdriver) return
    let source: SourceKey | undefined
    if (event === 'page_view') {
      source = landingSource()
      if (source !== 'direct') localStorage.setItem(SOURCE_KEY, JSON.stringify({ s: source, t: Date.now() }))
    } else if (SOURCE_EVENTS.includes(event)) {
      source = savedSource()
    }
    const body = JSON.stringify({ event, visitorId: visitorId(), detail, source })
    // sendBeacon llega aunque el clic saque a la persona del sitio.
    if (!navigator.sendBeacon?.('/api/track', body)) {
      fetch('/api/track', { method: 'POST', body, keepalive: true }).catch(() => {})
    }
  } catch {
    // Sin localStorage (modo privado estricto) no se mide.
  }
}

function onLinkClick(e: MouseEvent): void {
  // auxclick también salta con el botón derecho: solo cuenta el del medio.
  if (e.type === 'auxclick' && e.button !== 1) return
  const link = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>('a[href]') : null
  if (!link) return
  const event = link.protocol === 'tel:' ? 'phone_click' : link.hostname === 'wa.me' ? 'whatsapp_click' : null
  if (event) track(event, link.closest<HTMLElement>('[data-track]')?.dataset.track ?? 'otro')
}

let pageViewSent = false

/** Cuenta la visita (una por carga) y escucha los clics a WhatsApp y teléfono. */
export function startTracking(): () => void {
  if (!pageViewSent) {
    pageViewSent = true
    track('page_view')
  }
  // En captura: cuenta aunque un componente frene la propagación.
  document.addEventListener('click', onLinkClick, true)
  document.addEventListener('auxclick', onLinkClick, true)
  return () => {
    document.removeEventListener('click', onLinkClick, true)
    document.removeEventListener('auxclick', onLinkClick, true)
  }
}
