import type { ReactNode } from 'react'
import { ArrowDown, ArrowUp, Minus, type LucideIcon } from 'lucide-react'
import { fmtInt, fmtShare } from '@/lib/metricas'
import type { MetricCount, MetricPeriod } from '@/types/metricas'

const CARD = 'bg-white rounded-2xl border border-ink-200 min-w-0'

/** Variación contra el período anterior: flecha y porcentaje, nunca solo el color. */
export function Delta({ current, previous }: MetricPeriod) {
  if (current === previous) {
    return (
      <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-ink-500">
        <Minus className="w-3.5 h-3.5" aria-hidden="true" /> 0%
      </span>
    )
  }
  const up = current > previous
  const Arrow = up ? ArrowUp : ArrowDown
  return (
    <span className={`inline-flex items-center gap-1 text-[13px] font-semibold tabular-nums ${up ? 'text-emerald-700' : 'text-brand-600'}`}>
      <Arrow className="w-3.5 h-3.5" strokeWidth={2.5} aria-hidden="true" />
      <span className="sr-only">{up ? 'Subió' : 'Bajó'}</span>
      {previous === 0 ? 'nuevo' : `${fmtInt(Math.round((Math.abs(current - previous) / previous) * 100))}%`}
    </span>
  )
}

export function Stat({ icon: Icon, label, value, detail, period }: {
  icon: LucideIcon
  label: string
  value: string
  detail: string
  period: MetricPeriod
}) {
  return (
    <div className={`${CARD} flex flex-col p-4 sm:p-5`}>
      <div className="flex items-center gap-2.5">
        <Icon className="w-[18px] h-[18px] flex-shrink-0 text-brand-600" aria-hidden="true" />
        <span className="text-[13px] font-medium leading-tight text-ink-600">{label}</span>
      </div>
      <div className="mt-3 flex flex-wrap items-end gap-x-3 gap-y-1.5">
        <span className="text-[26px] sm:text-[28px] font-bold leading-none tracking-tight tabular-nums text-ink-900">{value}</span>
        <Delta {...period} />
      </div>
      <p className="mt-2 text-[13px] leading-snug text-ink-500">{detail}</p>
    </div>
  )
}

export function Card({ icon: Icon, title, hint, action, className = '', children }: {
  icon: LucideIcon
  title: string
  hint?: string
  action?: ReactNode
  className?: string
  children: ReactNode
}) {
  return (
    <section className={`${CARD} flex flex-col p-5 ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2.5 font-sans text-[15px] font-semibold text-ink-900">
            <Icon className="w-[18px] h-[18px] flex-shrink-0 text-brand-600" aria-hidden="true" />
            {title}
          </h2>
          {hint && <p className="mt-1 text-[13px] leading-snug text-ink-500">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

interface BarItem extends MetricCount {
  /** Aclaración debajo de la barra. */
  note?: string
}

/** Lista con barra: nombre, cantidad y qué parte es de `total` (por defecto, la suma). */
export function BarList({ items, icons, total, empty = 'Todavía no hay visitas en este período.' }: {
  items: BarItem[]
  icons?: Record<string, LucideIcon>
  total?: number
  empty?: string
}) {
  if (items.length === 0) return <p className="py-8 text-center text-[13px] text-ink-500">{empty}</p>
  const whole = total ?? items.reduce((n, item) => n + item.count, 0)
  const max = Math.max(1, total ?? items[0].count)
  return (
    <ul className="mt-4 flex flex-col gap-4">
      {items.map(({ label, count, note }) => {
        const Icon = icons?.[label]
        return (
          <li key={label} className="flex items-center gap-3">
            {Icon && <Icon className="w-5 h-5 flex-shrink-0 text-ink-500" strokeWidth={1.8} aria-hidden="true" />}
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 text-ink-900">{label}</span>
                <span className="flex-shrink-0 tabular-nums">
                  <span className="font-semibold text-ink-900">{fmtInt(count)}</span>
                  <span className="ml-2 inline-block w-9 text-right text-[13px] text-ink-500">{fmtShare(count, whole)}</span>
                </span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-ink-100">
                <div className="h-full rounded-full bg-brand-600" style={{ width: `${count > 0 ? Math.max(1, (count / max) * 100) : 0}%` }} />
              </div>
              {note && <p className="mt-1 text-[12px] text-ink-500">{note}</p>}
            </div>
          </li>
        )
      })}
    </ul>
  )
}
