import { useEffect, useState } from 'react'
import { getShowcase, type ShowcaseView } from '../../api/homepageShowcase.ts'

/**
 * ADMIN-picked Gallery / New Arrivals products. null while loading; on error both lists are empty so HomePage
 * can fall back to catalog newest products.
 */
export function useShowcase(): ShowcaseView | null {
  const [view, setView] = useState<ShowcaseView | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    getShowcase(controller.signal)
      .then(setView)
      .catch((caught: unknown) => {
        if (!(caught instanceof Error && caught.name === 'AbortError')) setView({ gallery: [], newArrivals: [] })
      })
    return () => controller.abort()
  }, [])
  return view
}
