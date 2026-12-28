// api/arcynox/metrics.ts
// Totales de visitas para el panel de Arcynox, la agencia que hizo el sitio. Solo
// lectura. Se autentica con "Authorization: Bearer <ARCYNOX_METRICS_TOKEN>"; sin
// esa variable la ruta queda cerrada (401). Runtime Node.js, firma Web.
import { createHash, timingSafeEqual } from 'node:crypto'
import type { AdminMetrics, SiteMetrics } from '../../src/types/metricas.js'
import { metricsResponse, privateJson } from '../_lib/metrics.js'

const sha256 = (value: string): Buffer => createHash('sha256').update(value).digest()

/** Compara los hashes en tiempo constante: ni el contenido ni el largo de la clave se filtran. */
function isAuthorized(req: Request): boolean {
  const secret = process.env.ARCYNOX_METRICS_TOKEN?.trim()
  const token = /^Bearer (\S+)$/i.exec(req.headers.get('Authorization') ?? '')?.[1]
  if (!secret || !token) return false
  return timingSafeEqual(sha256(token), sha256(secret))
}

/** Solo las visitas: los contactos, los productos y las horas quedan en el panel de Empero. */
function visitsOnly({ version, visitors, views, sessions, seconds, days, pages, sources, devices }: AdminMetrics): SiteMetrics {
  return {
    version, visitors, views, sessions, seconds, days, pages, devices,
    sources: sources.map(({ label, count }) => ({ label, count })).filter(source => source.count > 0),
  }
}

export async function GET(req: Request): Promise<Response> {
  // Siempre primero: sin la clave no se consulta la base ni se usa lo guardado.
  if (!isAuthorized(req)) return privateJson({ error: 'No autorizado' }, 401)
  return metricsResponse(req, 'arcynox/metrics', visitsOnly)
}
