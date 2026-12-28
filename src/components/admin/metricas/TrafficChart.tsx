import { useState, type PointerEvent } from 'react'
import { fmtInt } from '@/lib/metricas'
import type { MetricDay } from '@/types/metricas'

export type TrafficKey = 'views' | 'visitors'

const UNIT: Record<TrafficKey, [string, string]> = {
  views: ['visita', 'visitas'],
  visitors: ['visitante', 'visitantes'],
}

const parseDay = (date: string): Date => new Date(`${date}T00:00:00Z`)
const shortFmt = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'numeric', timeZone: 'UTC' })
const longFmt = new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })

/** Marcas del eje: números redondos y enteros que cubren el máximo. */
function axisTicks(max: number): number[] {
  const rough = Math.max(1, max / 4)
  const base = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 5, 10].map(m => m * base).find(s => s >= rough) ?? rough
  return Array.from({ length: Math.max(1, Math.ceil(max / step)) + 1 }, (_, i) => i * step)
}

/** Tráfico por día. El SVG se estira a lo ancho; los textos van en HTML para no deformarse. */
export function TrafficChart({ days, metric }: { days: MetricDay[]; metric: TrafficKey }) {
  const [hover, setHover] = useState<number | null>(null)
  const last = days.length - 1
  const ticks = axisTicks(Math.max(...days.map(d => d[metric])))
  const top = ticks[ticks.length - 1]
  const x = (i: number): number => (i / last) * 100
  const y = (n: number): number => 100 - (n / top) * 100
  const line = days.map((d, i) => `${i === 0 ? 'M' : 'L'}${x(i)} ${y(d[metric])}`).join(' ')

  // Pocas fechas, contando desde hoy hacia atrás.
  const every = Math.max(1, Math.ceil(days.length / 6))
  const labels = days.map((_, i) => i).filter(i => (last - i) % every === 0)

  const onMove = (e: PointerEvent<HTMLDivElement>): void => {
    const box = e.currentTarget.getBoundingClientRect()
    setHover(Math.min(last, Math.max(0, Math.round(((e.clientX - box.left) / box.width) * last))))
  }

  const active = hover === null ? null : days[hover]

  return (
    <>
      <div className="mt-6 flex h-[240px]" aria-hidden="true">
        <div className="relative w-10 flex-shrink-0 text-[12px] tabular-nums text-ink-500">
          {ticks.map(t => (
            <span key={t} className="absolute right-2.5 -translate-y-1/2" style={{ top: `${y(t)}%` }}>{fmtInt(t)}</span>
          ))}
        </div>
        <div
          className="relative min-w-0 flex-1 cursor-crosshair touch-pan-y"
          onPointerMove={onMove}
          onPointerDown={onMove}
          onPointerLeave={() => setHover(null)}
        >
          {ticks.map(t => (
            <div key={t} className={`absolute inset-x-0 border-t ${t === 0 ? 'border-ink-300' : 'border-ink-150'}`} style={{ top: `${y(t)}%` }} />
          ))}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible text-brand-600">
            <path d={`${line} L100 100 L0 100 Z`} fill="currentColor" fillOpacity={0.08} />
            <path d={line} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </svg>
          {active && hover !== null && (
            <>
              <div className="pointer-events-none absolute inset-y-0 border-l border-ink-400" style={{ left: `${x(hover)}%` }} />
              <div
                className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-brand-600"
                style={{ left: `${x(hover)}%`, top: `${y(active[metric])}%` }}
              />
              <div
                className="pointer-events-none absolute top-0 z-10 whitespace-nowrap rounded-xl border border-ink-200 bg-white px-3 py-2 text-[12.5px] shadow-lg"
                style={hover > last / 2 ? { right: `calc(${100 - x(hover)}% + 12px)` } : { left: `calc(${x(hover)}% + 12px)` }}
              >
                <div className="text-ink-500">{hover === last ? 'Hoy, hasta ahora' : longFmt.format(parseDay(active.date))}</div>
                <div className="font-semibold text-ink-900">{fmtInt(active[metric])} {UNIT[metric][active[metric] === 1 ? 0 : 1]}</div>
              </div>
            </>
          )}
        </div>
      </div>
      <div className="relative ml-10 mt-2.5 h-4 text-[12px] tabular-nums text-ink-500" aria-hidden="true">
        {labels.map(i => (
          <span key={i} className={`absolute whitespace-nowrap ${i === last ? '-translate-x-full' : '-translate-x-1/2'}`} style={{ left: `${x(i)}%` }}>
            {i === last ? 'Hoy' : shortFmt.format(parseDay(days[i].date))}
          </span>
        ))}
      </div>
      <details className="mt-4 text-[13px]">
        <summary className="w-fit cursor-pointer font-medium text-ink-600 hover:text-ink-900">Ver los números por día</summary>
        <div className="mt-3 max-h-64 overflow-y-auto rounded-xl border border-ink-200">
          <table className="w-full tabular-nums">
            <thead className="sticky top-0 bg-ink-50 text-left text-ink-600">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">Día</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Visitas</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Visitantes</th>
              </tr>
            </thead>
            <tbody>
              {[...days].reverse().map(d => (
                <tr key={d.date} className="border-t border-ink-150 text-ink-900">
                  <td className="px-3 py-1.5">{longFmt.format(parseDay(d.date))}</td>
                  <td className="px-3 py-1.5 text-right">{fmtInt(d.views)}</td>
                  <td className="px-3 py-1.5 text-right">{fmtInt(d.visitors)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  )
}

const WEEKDAYS = [
  [1, 'Lun', 'Lunes'], [2, 'Mar', 'Martes'], [3, 'Mié', 'Miércoles'], [4, 'Jue', 'Jueves'],
  [5, 'Vie', 'Viernes'], [6, 'Sáb', 'Sábado'], [0, 'Dom', 'Domingo'],
] as const
const averageFmt = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 })

/** Promedio y no suma: en 30 días hay días de la semana que caen cinco veces y otros cuatro. */
export function WeekdayChart({ days }: { days: MetricDay[] }) {
  const rows = WEEKDAYS.map(([weekday, short, name]) => {
    const same = days.filter(d => parseDay(d.date).getUTCDay() === weekday)
    return { short, name, average: same.reduce((n, d) => n + d.views, 0) / Math.max(1, same.length) }
  })
  const max = Math.max(1, ...rows.map(r => r.average))
  return (
    <ol className="mt-4 flex min-h-[200px] flex-1 items-stretch gap-2 sm:gap-3">
      {rows.map(({ short, name, average }) => (
        <li key={short} className="flex min-w-0 flex-1 flex-col text-center">
          <div className="flex flex-1 flex-col items-center justify-end border-b border-ink-300">
            <span className="mb-1.5 text-[13px] font-semibold tabular-nums text-ink-900">
              {averageFmt.format(average >= 10 ? Math.round(average) : average)}
            </span>
            <div className="w-full max-w-9 rounded-t bg-brand-600" style={{ height: `${(average / max) * 80}%` }} />
          </div>
          <span className="mt-2 text-[12px] text-ink-500"><span aria-hidden="true">{short}</span><span className="sr-only">{name}</span></span>
        </li>
      ))}
    </ol>
  )
}
