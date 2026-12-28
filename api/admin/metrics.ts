// api/admin/metrics.ts
// Totales de visitas y contactos para la vista Métricas del panel.
// Se autentica con la sesión de Supabase del admin (igual que /api/upload): la
// clave de Arcynox nunca llega al navegador. Runtime Node.js, firma Web.
import { createClient } from '@supabase/supabase-js'
import { metricsResponse, privateJson } from '../_lib/metrics.js'

export async function GET(req: Request): Promise<Response> {
  const token = /^Bearer (\S+)$/i.exec(req.headers.get('Authorization') ?? '')?.[1]
  if (!token) return privateJson({ error: 'No autenticado' }, 401)

  const supabaseUrl = process.env.SUPABASE_URL
  const supabaseKey = process.env.SUPABASE_SERVICE_KEY
  if (!supabaseUrl || !supabaseKey) return privateJson({ error: 'Server misconfigured' }, 500)

  const supabase = createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false } })
  const { data, error } = await supabase.auth.getUser(token)
  if (error || !data.user) return privateJson({ error: 'Sesión inválida' }, 401)

  return metricsResponse(req, 'admin/metrics', metrics => metrics)
}
