export interface MetricPeriod {
  current: number
  previous: number
}

export interface MetricCount {
  label: string
  count: number
}

export interface MetricDay {
  /** YYYY-MM-DD, día de Argentina. */
  date: string
  visitors: number
  views: number
}

/** Totales de visitas ya sumados: nunca incluye datos de personas. */
export interface SiteMetrics {
  version: 1
  visitors: MetricPeriod
  views: MetricPeriod
  sessions: MetricPeriod
  seconds: MetricPeriod
  days: MetricDay[]
  pages: MetricCount[]
  sources: MetricCount[]
  devices: MetricCount[]
}
