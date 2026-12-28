import { useState } from 'react'
import { fmtInt } from '@/lib/metricas'

const DAYS = [
  ['Lun', 'Lunes'], ['Mar', 'Martes'], ['Mié', 'Miércoles'], ['Jue', 'Jueves'],
  ['Vie', 'Viernes'], ['Sáb', 'Sábado'], ['Dom', 'Domingo'],
] as const

interface Cell {
  day: number
  hour: number
}

function describe({ day, hour }: Cell, count: number): string {
  return `${DAYS[day][1]} de ${hour} a ${hour + 1} h: ${fmtInt(count)} ${count === 1 ? 'visita' : 'visitas'}`
}

/** Visitas por día de la semana y hora. Un solo color: más intenso, más visitas. */
export function HoursChart({ hours }: { hours: number[][] }) {
  const [hover, setHover] = useState<Cell | null>(null)
  const cells = hours.flatMap((row, day) => row.map((count, hour) => ({ day, hour, count })))
  const peak = cells.reduce((best, cell) => (cell.count > best.count ? cell : best))
  if (peak.count === 0) return <p className="py-8 text-center text-[13px] text-ink-500">Todavía no hay visitas en este período.</p>

  return (
    <>
      <p className="mt-3 text-[13px] text-ink-500">
        {hover
          ? <strong className="font-semibold text-ink-900">{describe(hover, hours[hover.day][hover.hour])}</strong>
          : <>Más movimiento: <strong className="font-semibold text-ink-900">{describe(peak, peak.count)}</strong></>}
      </p>
      <table className="mt-4 w-full table-fixed border-separate border-spacing-[2px]" onPointerLeave={() => setHover(null)}>
        <caption className="sr-only">Visitas por día de la semana y hora</caption>
        <thead>
          <tr>
            <td className="w-8" />
            {hours[0].map((_, hour) => (
              <th key={hour} scope="col" className="h-5 p-0 text-left text-[11px] font-normal text-ink-500">
                <span className="sr-only">{hour} h</span>
                {hour % 6 === 0 && <span aria-hidden="true" className="block w-0 whitespace-nowrap">{hour} h</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {hours.map((row, day) => (
            <tr key={DAYS[day][0]}>
              <th scope="row" className="p-0 text-left text-[12px] font-normal text-ink-500">
                <span aria-hidden="true">{DAYS[day][0]}</span><span className="sr-only">{DAYS[day][1]}</span>
              </th>
              {row.map((count, hour) => (
                <td
                  key={hour}
                  onPointerEnter={() => setHover({ day, hour })}
                  onPointerDown={() => setHover({ day, hour })}
                  className={`relative h-6 overflow-hidden rounded-[3px] bg-ink-100 p-0 ${hover?.day === day && hover.hour === hour ? 'outline outline-2 outline-ink-900' : ''}`}
                >
                  {count > 0 && <span className="absolute inset-0 bg-brand-600" style={{ opacity: 0.15 + 0.85 * (count / peak.count) }} />}
                  <span className="sr-only">{count}</span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}
