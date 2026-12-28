import { useEffect, useState } from 'react'
import {
  AlertTriangle, Bot, CalendarDays, ChartColumn, CircleHelp, Eye, Files, Laptop, Link2, Loader2, Mail,
  Megaphone, MonitorSmartphone, MousePointer2, MousePointerClick, RefreshCw, Route, Search, Share2,
  Smartphone, Tablet, Timer, Users, type LucideIcon,
} from 'lucide-react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { BarList, Card, Delta, Stat } from '@/components/admin/metricas/parts'
import { TrafficChart, WeekdayChart, type TrafficKey } from '@/components/admin/metricas/TrafficChart'
import { PERIODOS, fetchMetricas, fmtInt, type Periodo } from '@/lib/metricas'
import type { SiteMetrics } from '@/types/metricas'

interface Pedido {
  days: Periodo
}

interface Resultado {
  pedido: Pedido
  data?: SiteMetrics
  error?: string
}

const TRAFFIC_TABS: { key: TrafficKey; label: string }[] = [
  { key: 'views', label: 'Visitas de página' },
  { key: 'visitors', label: 'Visitantes' },
]

const SOURCE_ICONS: Record<string, LucideIcon> = {
  'Directo': MousePointerClick,
  'Búsqueda orgánica': Search,
  'Anuncios de búsqueda': Megaphone,
  'Redes sociales': Share2,
  'Anuncios en redes sociales': Megaphone,
  'Otros sitios': Link2,
  'Email': Mail,
  'Asistentes de IA': Bot,
  'Otros': CircleHelp,
}

const DEVICE_ICONS: Record<string, LucideIcon> = {
  'Celular': Smartphone,
  'Computadora': Laptop,
  'Tablet': Tablet,
  'Sin identificar': CircleHelp,
}

function duration(seconds: number): string {
  return seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${seconds % 60} s`
}

export function Metricas() {
  const [pedido, setPedido] = useState<Pedido>({ days: 30 })
  const [resultado, setResultado] = useState<Resultado | null>(null)
  const [metric, setMetric] = useState<TrafficKey>('views')

  useEffect(() => {
    const controller = new AbortController()
    fetchMetricas(pedido.days, controller.signal)
      .then(data => { if (!controller.signal.aborted) setResultado({ pedido, data }) })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return
        // TypeError es lo que tira fetch cuando no hay conexión.
        const error = err instanceof Error && !(err instanceof TypeError) ? err.message : 'No hay conexión. Revisá internet y probá de nuevo.'
        setResultado({ pedido, error })
      })
    return () => controller.abort()
  }, [pedido])

  const loading = resultado?.pedido !== pedido
  const data = resultado?.data

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink-900 tracking-tight flex items-center gap-2.5">
            <ChartColumn className="w-6 h-6 text-brand-600" aria-hidden="true" />
            Métricas
          </h1>
          <p className="text-sm text-ink-500 mt-1">Visitas del sitio, según Google Analytics.</p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={String(pedido.days)} onValueChange={v => setPedido({ days: Number(v) as Periodo })}>
            <SelectTrigger aria-label="Período" className="h-10 w-[170px] rounded-xl border-ink-200 bg-white text-ink-900 shadow-none">
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="end">
              {PERIODOS.map(n => <SelectItem key={n} value={String(n)}>Últimos {n} días</SelectItem>)}
            </SelectContent>
          </Select>
          <button
            type="button"
            onClick={() => setPedido({ days: pedido.days })}
            disabled={loading}
            aria-label="Actualizar"
            title="Actualizar"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-ink-200 bg-white text-ink-600 hover:bg-ink-100 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          </button>
        </div>
      </div>

      {!resultado && (
        <div className="flex h-60 items-center justify-center" role="status">
          <Loader2 className="w-6 h-6 animate-spin text-brand-600" aria-hidden="true" />
          <span className="sr-only">Cargando métricas</span>
        </div>
      )}

      {resultado?.error && (
        <div role="alert" className={`flex flex-col items-center rounded-2xl border border-dashed border-ink-300 bg-white/60 px-6 py-16 text-center ${loading ? 'opacity-50' : ''}`}>
          <AlertTriangle className="mb-3 h-8 w-8 text-ink-400" aria-hidden="true" />
          <p className="text-sm font-semibold text-ink-900">No se pueden mostrar las métricas</p>
          <p className="mt-1 max-w-sm text-[13px] text-ink-500">{resultado.error}</p>
        </div>
      )}

      {resultado && data && (
        <div aria-busy={loading} className={`flex flex-col gap-4 transition-opacity ${loading ? 'opacity-50' : ''}`}>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <Stat icon={Users} label="Visitantes" value={fmtInt(data.visitors.current)} detail="Personas distintas que entraron" period={data.visitors} />
            <Stat icon={Eye} label="Visitas de página" value={fmtInt(data.views.current)} detail="Veces que se abrió una página" period={data.views} />
            <Stat icon={MousePointer2} label="Sesiones" value={fmtInt(data.sessions.current)} detail="Veces que alguien usó el sitio" period={data.sessions} />
            <Stat icon={Timer} label="Tiempo en el sitio" value={duration(data.seconds.current)} detail="Promedio por sesión" period={data.seconds} />
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,2.1fr)_minmax(0,1fr)]">
            <Card
              icon={Eye}
              title="Evolución del tráfico"
              action={
                <div role="group" aria-label="Qué mostrar" className="flex rounded-xl bg-ink-100 p-1">
                  {TRAFFIC_TABS.map(tab => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setMetric(tab.key)}
                      aria-pressed={metric === tab.key}
                      className={`rounded-lg px-3 py-1.5 text-[13px] font-medium cursor-pointer transition-colors ${
                        metric === tab.key ? 'bg-brand-600 text-white' : 'text-ink-600 hover:text-ink-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              }
            >
              <p className="mt-3 flex flex-wrap items-center gap-x-2 text-[13px] text-ink-500">
                Últimos {resultado.pedido.days} días:
                <strong className="font-semibold text-ink-900">{fmtInt(data[metric].current)}</strong>
                <Delta {...data[metric]} /> contra los {resultado.pedido.days} anteriores
              </p>
              <TrafficChart days={data.days} metric={metric} />
            </Card>
            <Card icon={CalendarDays} title="Qué día de la semana entran" hint="Promedio de visitas de página por día.">
              <WeekdayChart days={data.days} />
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
            <Card icon={Route} title="De dónde vienen" hint="Sesiones según cómo llegaron al sitio.">
              <BarList items={data.sources} icons={SOURCE_ICONS} />
            </Card>
            <Card icon={MonitorSmartphone} title="Desde qué aparato entran" hint="Visitantes por tipo de dispositivo.">
              <BarList items={data.devices} icons={DEVICE_ICONS} />
            </Card>
            <Card icon={Files} title="Páginas más visitadas" hint="El sitio es de una sola página: casi todo es Inicio." className="lg:col-span-2 xl:col-span-1">
              <BarList items={data.pages} />
            </Card>
          </div>
        </div>
      )}
    </div>
  )
}
