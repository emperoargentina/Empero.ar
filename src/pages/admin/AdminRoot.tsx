import { useEffect, useState } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { AdminLogin } from './AdminLogin'
import { AdminPanel } from './AdminPanel'
import { Dashboard } from './views/Dashboard'
import { Products } from './views/Products'
import { ProductForm } from './views/ProductForm'
import { FamilyForm } from './views/FamilyForm'
import { Destacados } from './views/Destacados'
import { Consultas } from './views/Consultas'
import { Metricas } from './views/Metricas'

export function AdminRoot() {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setLoading(false)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((_, s) => {
      setSession(s)
    })
    return () => listener.subscription.unsubscribe()
  }, [])

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-[#C3151B] border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  if (!session) return <AdminLogin />

  return (
    <Routes>
      <Route element={<AdminPanel session={session} />}>
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<Dashboard />} />
        <Route path="productos" element={<Products />} />
        <Route path="productos/nuevo" element={<ProductForm />} />
        <Route path="productos/:id" element={<ProductForm />} />
        <Route path="familias/:id" element={<FamilyForm />} />
        <Route path="destacados" element={<Destacados />} />
        <Route path="consultas" element={<Consultas />} />
        <Route path="metricas" element={<Metricas />} />
      </Route>
    </Routes>
  )
}
