import {
  apiUrl,
  type BrandResponse,
  type CategoryResponse,
  type ColorResponse,
  type PageResponse,
  type ProductDetailResponse,
  type ProductGender,
  type ProductImageResponse,
  type ProductResponse,
  type ProductVariantResponse,
  type SizeResponse,
} from './catalog.ts'

export type ProductStatus = 'ACTIVE' | 'INACTIVE' | 'DRAFT'
export type CatalogStatus = 'ACTIVE' | 'INACTIVE'
export type OrderStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'PROCESSING'
  | 'SHIPPING'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'RETURNED'
export type PaymentMethod = 'COD' | 'BANK_QR' | 'VNPAY'
export type PaymentStatus = 'PENDING' | 'PAID' | 'FAILED' | 'CANCELLED'
export type UserStatus = 'ACTIVE' | 'INACTIVE' | 'BLOCKED'
export type ReviewStatus = 'PUBLISHED' | 'HIDDEN'
export type VoucherType = 'PERCENT' | 'FIXED'

export type DashboardSummaryResponse = {
  revenue: number
  orderCount: number
  customerCount: number
  productCount: number
  pendingOrderCount: number
  deliveredOrderCount: number
}

export type RevenuePointResponse = {
  date: string
  revenue: number
  orderCount: number
}

export type BestSellingProductResponse = {
  productId: number
  productName: string
  productSlug: string
  quantitySold: number
  revenue: number
}

export type ProductUpsertPayload = {
  name: string
  slug: string
  description: string | null
  price: number
  salePrice: number | null
  categoryId: number
  brandId: number
  status: ProductStatus
  featured: boolean
  tryOnKeywords: string | null
  gender: ProductGender
}

export type ProductImagePayload = {
  imageUrl: string
  altText: string | null
  isPrimary: boolean
  sortOrder: number
}

export type ProductVariantPayload = {
  productId: number
  sizeId: number | null
  colorId: number | null
  sku: string
  stockQuantity: number
  active: boolean
}

export type CategoryPayload = {
  name: string
  slug: string
  description: string | null
  status: CatalogStatus
  parentCategoryId: number | null
}

export type BrandPayload = {
  name: string
  slug: string
  description: string | null
  logoUrl: string | null
  status: CatalogStatus
}

export type ColorPayload = {
  name: string
  hexCode: string | null
  active: boolean
}

export type SizePayload = {
  name: string
  displayOrder: number
  active: boolean
}

export type OrderSummaryResponse = {
  orderNumber: string
  status: OrderStatus
  subtotal: number
  discountAmount: number
  shippingFee: number
  totalAmount: number
  itemCount: number
  createdAt: string
  paymentMethod?: PaymentMethod | null
  paymentStatus?: PaymentStatus | null
}

export type OrderDetailResponse = {
  id: number
  orderNumber: string
  status: OrderStatus
  subtotal: number
  discountAmount: number
  shippingFee: number
  totalAmount: number
  voucher: {
    code: string
    type: VoucherType
    discountValue: number
    discountAmount: number
  } | null
  shippingAddress: {
    recipientName: string
    phoneNumber: string
    province: string
    district: string
    ward: string
    addressLine: string
  } | null
  customerNote: string | null
  items: Array<{
    id: number
    productId: number
    variantId: number
    productName: string
    productSlug: string
    sku: string
    sizeName: string | null
    colorName: string | null
    productImageUrl: string | null
    unitPrice: number
    quantity: number
    lineTotal: number
  }>
  createdAt: string
  updatedAt: string
}

export type PaymentResponse = {
  paymentReference: string
  orderNumber: string
  method: PaymentMethod
  status: PaymentStatus
  amount: number
  qrContent: string | null
  providerReference: string | null
  paidAt: string | null
  createdAt: string
  updatedAt: string
}

export type CustomerSummaryResponse = {
  id: number
  username: string
  email: string
  fullName: string
  phoneNumber: string | null
  status: UserStatus
  createdAt: string
  orderCount: number
  totalSpent: number
}

export type CustomerDetailResponse = {
  id: number
  username: string
  email: string
  fullName: string
  phoneNumber: string | null
  status: UserStatus
  createdAt: string
  updatedAt: string
  addresses: Array<{
    id: number
    recipientName: string
    phoneNumber: string
    province: string
    district: string
    ward: string
    addressLine: string
    isDefault: boolean
  }>
  orderCount: number
  totalSpent: number
  latestOrders: OrderSummaryResponse[]
}

export type AdminReviewResponse = {
  id: number
  rating: number
  comment: string | null
  adminReply: string | null
  repliedAt: string | null
  status: ReviewStatus
  product: {
    id: number
    name: string
    slug: string
  }
  reviewer: {
    id: number
    username: string
    fullName: string
  }
  createdAt: string
  updatedAt: string
}

export type VoucherResponse = {
  id: number
  code: string
  type: VoucherType
  discountValue: number
  minOrderAmount: number | null
  maxDiscountAmount: number | null
  usageLimit: number | null
  usedCount: number
  startAt: string
  endAt: string
  active: boolean
  createdAt: string
  updatedAt: string
}

export type VoucherUpsertPayload = {
  code: string
  type: VoucherType
  discountValue: number
  minOrderAmount: number | null
  maxDiscountAmount: number | null
  usageLimit: number | null
  startAt: string
  endAt: string
  active: boolean
}

export class AdminApiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'AdminApiError'
    this.status = status
  }
}

export function hasAdminOrStaffRole(roles: readonly string[] | undefined): boolean {
  if (!roles) {
    return false
  }
  return roles.includes('ADMIN') || roles.includes('STAFF')
}

export function hasAdminOnlyRole(roles: readonly string[] | undefined): boolean {
  return Boolean(roles?.includes('ADMIN'))
}

export function toSlug(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) {
    return '—'
  }
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) {
    return iso
  }
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date)
}

async function adminRequest<T>(
  path: string,
  token: string,
  options: { method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'; body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    Authorization: `Bearer ${token}`,
  }
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }

  let response: Response
  try {
    response = await fetch(apiUrl(path), {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
    })
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw error
    }
    throw new AdminApiError('Không kết nối được máy chủ.', 0)
  }

  if (!response.ok) {
    let msg = `Thao tác thất bại (${response.status}).`
    try {
      const errBody = (await response.json()) as { message?: string }
      if (typeof errBody?.message === 'string' && errBody.message.trim().length > 0) {
        msg = errBody.message
      }
    } catch {
      // ignore non-json error body
    }
    if (response.status === 401) {
      msg = 'Phiên đăng nhập hết hạn. Vui lòng đăng nhập lại.'
    } else if (response.status === 403) {
      msg = 'Tài khoản của bạn không có quyền thực hiện thao tác này.'
    }
    throw new AdminApiError(msg, response.status)
  }

  if (response.status === 204) {
    return undefined as T
  }
  return (await response.json()) as T
}

function buildQuery(params: Record<string, string | number | boolean | undefined | null>): string {
  const sp = new URLSearchParams()
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      sp.set(key, String(val))
    }
  }
  const qs = sp.toString()
  return qs ? `?${qs}` : ''
}

export async function uploadAdminImage(token: string, file: File): Promise<string> {
  const formData = new FormData()
  formData.append('file', file)

  let response: Response
  try {
    response = await fetch(apiUrl('/api/admin/uploads'), {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    })
  } catch {
    throw new AdminApiError('Không kết nối được máy chủ để tải ảnh lên.', 0)
  }

  if (!response.ok) {
    let msg = `Tải ảnh thất bại (${response.status}).`
    try {
      const errBody = (await response.json()) as { message?: string }
      if (typeof errBody?.message === 'string' && errBody.message.trim().length > 0) {
        msg = errBody.message
      }
    } catch {
      // ignore non-json
    }
    throw new AdminApiError(msg, response.status)
  }

  const data = (await response.json()) as { url?: string }
  if (!data?.url) {
    throw new AdminApiError('Máy chủ không trả về đường dẫn ảnh.', 200)
  }
  return data.url
}

// 1. Dashboard
export function getDashboardSummary(token: string, from?: string, to?: string, signal?: AbortSignal) {
  return adminRequest<DashboardSummaryResponse>(
    `/api/admin/dashboard/summary${buildQuery({ from, to })}`,
    token,
    { signal },
  )
}

export function getRevenueChart(token: string, from?: string, to?: string, signal?: AbortSignal) {
  return adminRequest<RevenuePointResponse[]>(
    `/api/admin/dashboard/revenue-chart${buildQuery({ from, to })}`,
    token,
    { signal },
  )
}

export function getBestSellingProducts(
  token: string,
  params: { from?: string; to?: string; limit?: number } = {},
  signal?: AbortSignal,
) {
  return adminRequest<BestSellingProductResponse[]>(
    `/api/admin/dashboard/best-selling-products${buildQuery(params)}`,
    token,
    { signal },
  )
}

// 2. Products, Images & Variants
export function listAdminProducts(
  token: string,
  params: { status?: ProductStatus | ''; q?: string; page?: number; size?: number },
  signal?: AbortSignal,
) {
  return adminRequest<PageResponse<ProductResponse>>(
    `/api/admin/products${buildQuery({ status: params.status || undefined, q: params.q, page: params.page ?? 0, size: params.size ?? 15 })}`,
    token,
    { signal },
  )
}

export function getAdminProduct(token: string, id: number, signal?: AbortSignal) {
  return adminRequest<ProductDetailResponse>(`/api/admin/products/${id}`, token, { signal })
}

export function createAdminProduct(token: string, payload: ProductUpsertPayload) {
  return adminRequest<ProductResponse>('/api/admin/products', token, { method: 'POST', body: payload })
}

export function updateAdminProduct(token: string, id: number, payload: ProductUpsertPayload) {
  return adminRequest<ProductResponse>(`/api/admin/products/${id}`, token, { method: 'PUT', body: payload })
}

export function addProductImage(token: string, productId: number, payload: ProductImagePayload) {
  return adminRequest<ProductImageResponse>(`/api/admin/products/${productId}/images`, token, {
    method: 'POST',
    body: payload,
  })
}

export function updateProductImage(token: string, productId: number, imageId: number, payload: ProductImagePayload) {
  return adminRequest<ProductImageResponse>(`/api/admin/products/${productId}/images/${imageId}`, token, {
    method: 'PUT',
    body: payload,
  })
}

export function deleteProductImage(token: string, productId: number, imageId: number) {
  return adminRequest<void>(`/api/admin/products/${productId}/images/${imageId}`, token, { method: 'DELETE' })
}

export function createProductVariant(token: string, productId: number, payload: ProductVariantPayload) {
  return adminRequest<ProductVariantResponse>(`/api/admin/products/${productId}/variants`, token, {
    method: 'POST',
    body: payload,
  })
}

export function updateProductVariant(
  token: string,
  productId: number,
  variantId: number,
  payload: ProductVariantPayload,
) {
  return adminRequest<ProductVariantResponse>(`/api/admin/products/${productId}/variants/${variantId}`, token, {
    method: 'PUT',
    body: payload,
  })
}

export function updateVariantStock(token: string, productId: number, variantId: number, stockQuantity: number) {
  return adminRequest<ProductVariantResponse>(`/api/admin/products/${productId}/variants/${variantId}/stock`, token, {
    method: 'PATCH',
    body: { stockQuantity },
  })
}

// 3. Categories, Brands, Colors, Sizes
export function listAdminCategories(token: string, signal?: AbortSignal) {
  return adminRequest<CategoryResponse[]>('/api/admin/categories', token, { signal })
}

export function createAdminCategory(token: string, payload: CategoryPayload) {
  return adminRequest<CategoryResponse>('/api/admin/categories', token, { method: 'POST', body: payload })
}

export function updateAdminCategory(token: string, id: number, payload: CategoryPayload) {
  return adminRequest<CategoryResponse>(`/api/admin/categories/${id}`, token, { method: 'PUT', body: payload })
}

export function listAdminBrands(token: string, signal?: AbortSignal) {
  return adminRequest<BrandResponse[]>('/api/admin/brands', token, { signal })
}

export function createAdminBrand(token: string, payload: BrandPayload) {
  return adminRequest<BrandResponse>('/api/admin/brands', token, { method: 'POST', body: payload })
}

export function updateAdminBrand(token: string, id: number, payload: BrandPayload) {
  return adminRequest<BrandResponse>(`/api/admin/brands/${id}`, token, { method: 'PUT', body: payload })
}

export function listAdminColors(token: string, signal?: AbortSignal) {
  return adminRequest<ColorResponse[]>('/api/admin/colors', token, { signal })
}

export function createAdminColor(token: string, payload: ColorPayload) {
  return adminRequest<ColorResponse>('/api/admin/colors', token, { method: 'POST', body: payload })
}

export function updateAdminColor(token: string, id: number, payload: ColorPayload) {
  return adminRequest<ColorResponse>(`/api/admin/colors/${id}`, token, { method: 'PUT', body: payload })
}

export function listAdminSizes(token: string, signal?: AbortSignal) {
  return adminRequest<SizeResponse[]>('/api/admin/sizes', token, { signal })
}

export function createAdminSize(token: string, payload: SizePayload) {
  return adminRequest<SizeResponse>('/api/admin/sizes', token, { method: 'POST', body: payload })
}

export function updateAdminSize(token: string, id: number, payload: SizePayload) {
  return adminRequest<SizeResponse>(`/api/admin/sizes/${id}`, token, { method: 'PUT', body: payload })
}

// 4. Orders
export function listAdminOrders(
  token: string,
  params: { status?: OrderStatus | ''; q?: string; page?: number; size?: number },
  signal?: AbortSignal,
) {
  return adminRequest<PageResponse<OrderSummaryResponse>>(
    `/api/admin/orders${buildQuery({ status: params.status || undefined, q: params.q, page: params.page ?? 0, size: params.size ?? 15 })}`,
    token,
    { signal },
  )
}

export function getAdminOrder(token: string, orderNumber: string, signal?: AbortSignal) {
  return adminRequest<OrderDetailResponse>(`/api/admin/orders/${encodeURIComponent(orderNumber)}`, token, { signal })
}

export function updateAdminOrderStatus(token: string, orderNumber: string, status: OrderStatus) {
  return adminRequest<OrderDetailResponse>(`/api/admin/orders/${encodeURIComponent(orderNumber)}/status`, token, {
    method: 'PATCH',
    body: { status },
  })
}

// 5. Payments
export function listAdminPayments(
  token: string,
  params: { status?: PaymentStatus | ''; method?: PaymentMethod | ''; q?: string; page?: number; size?: number },
  signal?: AbortSignal,
) {
  return adminRequest<PageResponse<PaymentResponse>>(
    `/api/admin/payments${buildQuery({
      status: params.status || undefined,
      method: params.method || undefined,
      q: params.q,
      page: params.page ?? 0,
      size: params.size ?? 15,
    })}`,
    token,
    { signal },
  )
}

export function updateAdminPaymentStatus(token: string, paymentReference: string, status: 'PAID' | 'FAILED') {
  return adminRequest<PaymentResponse>(`/api/admin/payments/${encodeURIComponent(paymentReference)}/status`, token, {
    method: 'PATCH',
    body: { status },
  })
}

// 6. Customers
export function listAdminCustomers(
  token: string,
  params: { status?: UserStatus | ''; q?: string; page?: number; size?: number },
  signal?: AbortSignal,
) {
  return adminRequest<PageResponse<CustomerSummaryResponse>>(
    `/api/admin/customers${buildQuery({ status: params.status || undefined, q: params.q, page: params.page ?? 0, size: params.size ?? 15 })}`,
    token,
    { signal },
  )
}

export function getAdminCustomer(token: string, customerId: number, signal?: AbortSignal) {
  return adminRequest<CustomerDetailResponse>(`/api/admin/customers/${customerId}`, token, { signal })
}

export function updateCustomerStatus(token: string, customerId: number, status: UserStatus) {
  return adminRequest<CustomerDetailResponse>(`/api/admin/customers/${customerId}/status`, token, {
    method: 'PATCH',
    body: { status },
  })
}

// 7. Reviews
export function listAdminReviews(
  token: string,
  params: { status?: ReviewStatus | ''; rating?: number | ''; q?: string; page?: number; size?: number },
  signal?: AbortSignal,
) {
  return adminRequest<PageResponse<AdminReviewResponse>>(
    `/api/admin/reviews${buildQuery({
      status: params.status || undefined,
      rating: params.rating || undefined,
      q: params.q,
      page: params.page ?? 0,
      size: params.size ?? 15,
    })}`,
    token,
    { signal },
  )
}

export function updateReviewStatus(token: string, reviewId: number, status: ReviewStatus) {
  return adminRequest<AdminReviewResponse>(`/api/admin/reviews/${reviewId}/status`, token, {
    method: 'PATCH',
    body: { status },
  })
}

export function replyAdminReview(token: string, reviewId: number, reply: string) {
  return adminRequest<AdminReviewResponse>(`/api/admin/reviews/${reviewId}/reply`, token, {
    method: 'PATCH',
    body: { reply },
  })
}

// 8. Vouchers
export function listAdminVouchers(
  token: string,
  params: { active?: boolean | ''; type?: VoucherType | ''; q?: string; page?: number; size?: number },
  signal?: AbortSignal,
) {
  return adminRequest<PageResponse<VoucherResponse>>(
    `/api/admin/vouchers${buildQuery({
      active: params.active === '' ? undefined : params.active,
      type: params.type || undefined,
      q: params.q,
      page: params.page ?? 0,
      size: params.size ?? 15,
    })}`,
    token,
    { signal },
  )
}

export function createAdminVoucher(token: string, payload: VoucherUpsertPayload) {
  return adminRequest<VoucherResponse>('/api/admin/vouchers', token, { method: 'POST', body: payload })
}

export function updateAdminVoucher(token: string, id: number, payload: VoucherUpsertPayload) {
  return adminRequest<VoucherResponse>(`/api/admin/vouchers/${id}`, token, { method: 'PUT', body: payload })
}
