import { supabase } from '@/lib/supabase'
import type { SiteMetrics } from '@/types/metricas'

export const PERIODOS = [7, 14, 30, 60, 90] as const
export type Periodo = (typeof PERIODOS)[number]

const intFmt = new Intl.NumberFormat('es-AR')
export const fmtInt = (n: number): string => intFmt.format(n)

export function fmtShare(n: number, of: number): string {
  const pct = of > 0 ? (n / of) * 100 : 0
  return pct > 0 && pct < 1 ? '<1%' : `${Math.round(pct)}%`
}

const ERROR_GENERAL = 'No pudimos traer los datos de Google Analytics. Probá de nuevo en unos minutos.'

/** Totales de visitas del sitio. Tira un Error con un mensaje listo para mostrar. */
export async function fetchMetricas(days: Periodo, signal: AbortSignal): Promise<SiteMetrics> {
  const { data } = await supabase.auth.getSession()
  const res = await fetch(`/api/admin/metrics?days=${days}`, {
    headers: { Authorization: `Bearer ${data.session?.access_token ?? ''}` },
    signal,
  })
  if (res.status === 401) throw new Error('Tu sesión venció. Cerrá sesión y volvé a entrar.')
  // Con `npm run dev` no hay /api y Vite contesta el index.html.
  if (!res.ok || !res.headers.get('Content-Type')?.includes('application/json')) throw new Error(ERROR_GENERAL)
  return (await res.json()) as SiteMetrics
}
