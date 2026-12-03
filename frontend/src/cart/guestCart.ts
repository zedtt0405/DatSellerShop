import { CartApiError, type CartItemResponse, type CartProductSummary, type CartResponse } from '../api/cart.ts'
import type { ColorSummary, SizeSummary } from '../api/catalog.ts'

export const GUEST_CART_STORAGE_KEY = 'datsellershop_guest_cart_v1'

export type GuestCartMeta = {
  sku: string
  product: CartProductSummary
  size: SizeSummary | null
  color: ColorSummary | null
  unitPrice: number
  stockQuantity: number | null
  available: boolean
}

export type GuestCartEntry = GuestCartMeta & {
  variantId: number
  quantity: number
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseEntry(raw: unknown): GuestCartEntry | null {
  if (!isObjectRecord(raw)) {
    return null
  }
  const variantId = typeof raw.variantId === 'number' && Number.isInteger(raw.variantId) ? raw.variantId : null
  const quantity = typeof raw.quantity === 'number' && Number.isInteger(raw.quantity) && raw.quantity >= 1 ? raw.quantity : null
  const unitPrice = typeof raw.unitPrice === 'number' && Number.isFinite(raw.unitPrice) && raw.unitPrice >= 0 ? raw.unitPrice : null
  const sku = typeof raw.sku === 'string' ? raw.sku : ''
  const available = typeof raw.available === 'boolean' ? raw.available : true
  const stockQuantity = typeof raw.stockQuantity === 'number' && Number.isInteger(raw.stockQuantity) ? raw.stockQuantity : null

  if (variantId == null || quantity == null || unitPrice == null || !isObjectRecord(raw.product)) {
    return null
  }
  const productId = typeof raw.product.id === 'number' ? raw.product.id : null
  const productName = typeof raw.product.name === 'string' ? raw.product.name : null
  const productSlug = typeof raw.product.slug === 'string' ? raw.product.slug : null
  const primaryImageUrl = typeof raw.product.primaryImageUrl === 'string' ? raw.product.primaryImageUrl : null
  if (productId == null || !productName || !productSlug) {
    return null
  }

  let size: SizeSummary | null = null
  if (isObjectRecord(raw.size) && typeof raw.size.id === 'number' && typeof raw.size.name === 'string') {
    size = { id: raw.size.id, name: raw.size.name }
  }

  let color: ColorSummary | null = null
  if (isObjectRecord(raw.color) && typeof raw.color.id === 'number' && typeof raw.color.name === 'string') {
    color = {
      id: raw.color.id,
      name: raw.color.name,
      hexCode: typeof raw.color.hexCode === 'string' ? raw.color.hexCode : null,
    }
  }

  return {
    variantId,
    sku,
    product: {
      id: productId,
      name: productName,
      slug: productSlug,
      primaryImageUrl,
    },
    size,
    color,
    unitPrice,
    stockQuantity,
    available,
    quantity,
  }
}

export function readGuestCartEntries(): GuestCartEntry[] {
  if (typeof window === 'undefined') {
    return []
  }
  try {
    const raw = window.localStorage.getItem(GUEST_CART_STORAGE_KEY)
    if (!raw) {
      return []
    }
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) {
      return []
    }
    return parsed.map(parseEntry).filter((entry): entry is GuestCartEntry => entry !== null)
  } catch {
    return []
  }
}

export function writeGuestCartEntries(entries: GuestCartEntry[]): void {
  if (typeof window === 'undefined') {
    return
  }
  try {
    if (entries.length === 0) {
      window.localStorage.removeItem(GUEST_CART_STORAGE_KEY)
    } else {
      window.localStorage.setItem(GUEST_CART_STORAGE_KEY, JSON.stringify(entries))
    }
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export function clearGuestCartEntries(): void {
  writeGuestCartEntries([])
}

export function toGuestCartResponse(entries: GuestCartEntry[]): CartResponse {
  const items: CartItemResponse[] = entries.map((entry) => {
    const lineSubtotal = Math.round(entry.unitPrice * entry.quantity * 100) / 100
    return {
      id: entry.variantId,
      variantId: entry.variantId,
      sku: entry.sku,
      product: entry.product,
      size: entry.size,
      color: entry.color,
      quantity: entry.quantity,
      unitPrice: entry.unitPrice,
      lineSubtotal,
      stockQuantity: entry.stockQuantity,
      available: entry.available,
    }
  })

  const subtotal = items.reduce((sum, item) => sum + item.lineSubtotal, 0)
  return {
    id: null,
    items,
    itemCount: items.length,
    totalQuantity: items.reduce((sum, item) => sum + item.quantity, 0),
    subtotal: Math.round(subtotal * 100) / 100,
  }
}

export function addGuestCartEntry(
  entries: GuestCartEntry[],
  variantId: number,
  quantity: number,
  meta: GuestCartMeta,
): GuestCartEntry[] {
  if (!meta.available) {
    throw new CartApiError('Sản phẩm hiện không khả dụng.', 400, 'This product is not available')
  }
  const existing = entries.find((entry) => entry.variantId === variantId)
  const nextQuantity = (existing?.quantity ?? 0) + quantity
  if (meta.stockQuantity != null && nextQuantity > meta.stockQuantity) {
    throw new CartApiError('Số lượng vượt quá tồn kho hiện có.', 400, 'Requested quantity exceeds available stock')
  }

  const nextEntry: GuestCartEntry = {
    ...meta,
    variantId,
    quantity: nextQuantity,
  }

  if (existing) {
    return entries.map((entry) => (entry.variantId === variantId ? nextEntry : entry))
  }
  return [...entries, nextEntry]
}

export function updateGuestCartEntry(
  entries: GuestCartEntry[],
  variantId: number,
  quantity: number,
): GuestCartEntry[] {
  const existing = entries.find((entry) => entry.variantId === variantId)
  if (!existing) {
    throw new CartApiError('Không tìm thấy dòng giỏ hàng.', 404, 'Cart item not found')
  }
  if (!Number.isInteger(quantity) || quantity < 1) {
    throw new CartApiError('Số lượng tối thiểu là 1.', 400)
  }
  if (existing.stockQuantity != null && quantity > existing.stockQuantity) {
    throw new CartApiError('Số lượng vượt quá tồn kho hiện có.', 400, 'Requested quantity exceeds available stock')
  }
  return entries.map((entry) => (entry.variantId === variantId ? { ...entry, quantity } : entry))
}

export function removeGuestCartEntry(entries: GuestCartEntry[], variantId: number): GuestCartEntry[] {
  return entries.filter((entry) => entry.variantId !== variantId)
}
