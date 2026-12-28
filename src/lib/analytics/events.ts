// Listas cerradas de lo que se mide. Las comparten el navegador (track.ts),
// /api/track, que rechaza cualquier otra cosa, y las rutas de métricas.

export const EVENTS = [
  'page_view',
  'section_view',
  'product_view',
  'whatsapp_click',
  'phone_click',
  'form_start',
  'generate_lead',
] as const
export type AnalyticsEvent = (typeof EVENTS)[number]

/** Eventos que guardan de dónde vino el visitante. */
export const SOURCE_EVENTS: readonly AnalyticsEvent[] = ['page_view', 'whatsapp_click', 'phone_click', 'generate_lead']

export const SOURCE_LABELS = {
  google_ads: 'Google Ads',
  google_organic: 'Google (búsqueda)',
  meta: 'Facebook e Instagram',
  social: 'Otras redes sociales',
  search_other: 'Otros buscadores',
  ai: 'Asistentes de IA',
  campaign: 'Otras campañas',
  referral: 'Otros sitios',
  direct: 'Directo o sin datos',
} as const
export type SourceKey = keyof typeof SOURCE_LABELS

/** Secciones de la página, por su id. */
export const SECTION_LABELS = {
  catalogo: 'Catálogo',
  nosotros: 'Nosotros',
  'envios-postventa': 'Envíos y postventa',
  contacto: 'Contacto',
} as const
export type SectionKey = keyof typeof SECTION_LABELS

/** Dónde está el botón de contacto: es el valor de `data-track` en el HTML. */
export const PLACE_LABELS = {
  flotante: 'Botón flotante',
  producto: 'Ficha de un producto',
  lista: 'Lista de cotización',
  contacto: 'Sección Contacto',
  envios: 'Envíos y postventa',
  menu: 'Menú del celular',
  footer: 'Pie de página',
  otro: 'Otro botón',
} as const
export type PlaceKey = keyof typeof PLACE_LABELS

export const DEVICE_LABELS = {
  mobile: 'Celular',
  desktop: 'Computadora',
  tablet: 'Tablet',
  unknown: 'Sin identificar',
} as const
export type DeviceKey = keyof typeof DEVICE_LABELS

/** Chequea contra las claves propias: "constructor" o "toString" no valen. */
export function isKeyOf<T extends object>(labels: T, value: unknown): value is keyof T {
  return typeof value === 'string' && Object.hasOwn(labels, value)
}
