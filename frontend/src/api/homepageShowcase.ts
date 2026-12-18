import { adminRequest } from './admin.ts'
import { apiUrl, type ProductCardResponse } from './catalog.ts'

/** Homepage areas whose products ADMIN picks (Admin > Trưng bày trang chủ). */
export const SHOWCASE_SECTIONS = ['GALLERY', 'NEW_ARRIVALS'] as const
export type ShowcaseSection = (typeof SHOWCASE_SECTIONS)[number]
export const SHOWCASE_LABEL: Record<ShowcaseSection, string> = { GALLERY: 'Gallery', NEW_ARRIVALS: 'New Arrivals' }
export const SHOWCASE_MAX = 8

export type ShowcaseView = { gallery: ProductCardResponse[]; newArrivals: ProductCardResponse[] }

export type AdminShowcaseItem = { product: ProductCardResponse; status: string; visible: boolean }
export type AdminShowcase = { maxItems: number; gallery: AdminShowcaseItem[]; newArrivals: AdminShowcaseItem[] }

function isCard(value: unknown): value is ProductCardResponse {
  if (typeof value !== 'object' || value === null) return false
  const v = value as Record<string, unknown>
  return typeof v.id === 'number' && typeof v.name === 'string' && typeof v.slug === 'string'
}

/** Public: the products ADMIN picked, already filtered to ones a guest can open. Empty = nothing picked. */
export async function getShowcase(signal?: AbortSignal): Promise<ShowcaseView> {
  const response = await fetch(apiUrl('/api/homepage/showcase'), { headers: { Accept: 'application/json' }, signal })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  const body: unknown = await response.json()
  const list = (key: string) => {
    const raw = typeof body === 'object' && body !== null ? (body as Record<string, unknown>)[key] : null
    return Array.isArray(raw) ? raw.filter(isCard) : []
  }
  return { gallery: list('gallery'), newArrivals: list('newArrivals') }
}

export function getAdminShowcase(token: string, signal?: AbortSignal): Promise<AdminShowcase> {
  return adminRequest('/api/admin/homepage/showcase', { method: 'GET', token, signal, ok: [200] })
}

export function saveShowcase(token: string, section: ShowcaseSection, productIds: number[]): Promise<AdminShowcaseItem[]> {
  return adminRequest(`/api/admin/homepage/showcase/${section}`, {
    method: 'PUT',
    token,
    body: { productIds },
    ok: [200],
  })
}
