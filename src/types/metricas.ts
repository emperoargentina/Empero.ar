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

/** Lo que recibe el panel de Arcynox: totales ya sumados, nunca datos de personas. */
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

/** Contactos que dejó cada fuente: WhatsApp, teléfono y formulario. */
export interface SourceCount extends MetricCount {
  contacts: number
}

/** Lo que ve /admin/metricas: lo mismo, más los contactos y el uso del sitio. */
export interface AdminMetrics extends SiteMetrics {
  sources: SourceCount[]
  whatsapp: MetricPeriod
  phone: MetricPeriod
  leads: MetricPeriod
  productViews: MetricPeriod
  /** Visitantes distintos que hicieron cada cosa. */
  did: { visitors: number; product: number; form: number; contact: number }
  sections: MetricCount[]
  places: MetricCount[]
  products: MetricCount[]
  /** Visitas por hora: 7 filas (lunes a domingo) de 24. */
  hours: number[][]
}
