import { useEffect } from 'react'
import type { SectionKey } from '@/lib/analytics/events'
import { track } from '@/lib/analytics/track'

const DWELL_MS = 1000

/** Cuenta la sección una vez, cuando pasa un segundo en el centro de la pantalla. */
export function useSectionView(id: SectionKey): void {
  useEffect(() => {
    const el = document.getElementById(id)
    if (!el) return
    let timer: ReturnType<typeof setTimeout> | undefined
    // Se mide contra la línea del medio: el catálogo es más alto que la pantalla
    // y nunca llegaría a verse "al 50%". La espera evita contar las que solo pasan
    // de largo cuando el menú lleva a otra sección.
    const observer = new IntersectionObserver(([entry]) => {
      clearTimeout(timer)
      if (!entry.isIntersecting) return
      timer = setTimeout(() => {
        observer.disconnect()
        track('section_view', id)
      }, DWELL_MS)
    }, { rootMargin: '-50% 0px -50% 0px' })
    observer.observe(el)
    return () => {
      clearTimeout(timer)
      observer.disconnect()
    }
  }, [id])
}
