export type TryOnCategory = 'upper' | 'lower' | 'dress'

export type TryOnEngine = 'auto' | 'idm-vton' | 'ootd-hd' | 'ootd-dc' | 'nymbo'

export type TryOnResponse = {
  success: true
  engineUsed: string
  elapsedSec: number
  imageDataUrl: string
}

export type TryOnHealthResponse = {
  status: string
  service: string
  hfTokenConfigured: boolean
  engines: string[]
}

export class TryOnApiError extends Error {
  readonly status: number
  readonly details?: string[]

  constructor(message: string, status: number, details?: string[]) {
    super(message)
    this.name = 'TryOnApiError'
    this.status = status
    this.details = details
  }
}

function aiApiUrl(path: string): string {
  const suffix = path.startsWith('/') ? path : `/${path}`
  const raw = import.meta.env.VITE_AI_API_BASE_URL
  const base = (typeof raw === 'string' ? raw : '').trim().replace(/\/+$/, '')
  if (base.length === 0) {
    return `/ai-api${suffix}`
  }
  return `${base}${suffix}`
}

export function aiSampleUrl(filename: 'human_sample.jpg' | 'cloth_sample.jpg'): string {
  const raw = import.meta.env.VITE_AI_API_BASE_URL
  const base = (typeof raw === 'string' ? raw : '').trim().replace(/\/+$/, '')
  if (base.length === 0) {
    return `/ai-samples/${filename}`
  }
  const origin = base.replace(/\/api$/, '')
  return `${origin}/samples/${filename}`
}

export function inferTryOnCategory(categoryName?: string | null, productName?: string | null): TryOnCategory {
  const text = `${categoryName ?? ''} ${productName ?? ''}`.toLowerCase()
  if (/(đầm|váy liền|dress|jumpsuit|set bộ|maxi)/.test(text)) {
    return 'dress'
  }
  if (/(quần|jean|jeans|kaki|short|trouser|pants|chân váy|skirt)/.test(text)) {
    return 'lower'
  }
  return 'upper'
}

export async function checkTryOnHealth(signal?: AbortSignal): Promise<TryOnHealthResponse> {
  let response: Response
  try {
    response = await fetch(aiApiUrl('/health'), { method: 'GET', signal })
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw error
    }
    throw new TryOnApiError('Chưa kết nối được dịch vụ AI Virtual Try-On (cổng 3456).', 0)
  }
  if (!response.ok) {
    throw new TryOnApiError(`Dịch vụ AI phản hồi lỗi (${response.status}).`, response.status)
  }
  return (await response.json()) as TryOnHealthResponse
}

export type RunTryOnParams = {
  personImage: Blob
  garmentImage?: Blob | null
  garmentImageUrl?: string | null
  category: TryOnCategory
  engine: TryOnEngine
  garmentDescription?: string
  signal?: AbortSignal
}

export async function runVirtualTryOn(params: RunTryOnParams): Promise<TryOnResponse> {
  const formData = new FormData()
  formData.append('personImage', params.personImage, 'person.jpg')

  if (params.garmentImage) {
    formData.append('garmentImage', params.garmentImage, 'garment.jpg')
  } else if (params.garmentImageUrl) {
    const trimmed = params.garmentImageUrl.trim()
    if (trimmed.startsWith('/')) {
      // Same-origin static asset: fetch in browser and send as file
      const res = await fetch(trimmed, { signal: params.signal })
      if (!res.ok) {
        throw new TryOnApiError('Không tải được ảnh sản phẩm để gửi lên AI.', res.status)
      }
      const blob = await res.blob()
      formData.append('garmentImage', blob, 'garment.jpg')
    } else {
      formData.append('garmentImageUrl', trimmed)
    }
  } else {
    throw new TryOnApiError('Thiếu ảnh trang phục để thử đồ.', 400)
  }

  formData.append('category', params.category)
  formData.append('engine', params.engine)
  if (params.garmentDescription?.trim()) {
    formData.append('garmentDescription', params.garmentDescription.trim())
  }

  let response: Response
  try {
    response = await fetch(aiApiUrl('/tryon'), {
      method: 'POST',
      body: formData,
      signal: params.signal,
    })
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw error
    }
    throw new TryOnApiError(
      'Không kết nối được AI Service (localhost:3456). Hãy chắc chắn bạn đã chạy `npm start` trong thư mục `ai-service`.',
      0,
    )
  }

  const body = (await response.json().catch(() => null)) as
    | (TryOnResponse & { error?: string; details?: string[] })
    | { success?: false; error?: string; details?: string[] }
    | null

  if (!response.ok || !body || body.success !== true) {
    const message = body && 'error' in body && typeof body.error === 'string'
      ? body.error
      : `Thử đồ AI thất bại (${response.status}).`
    const details = body && 'details' in body && Array.isArray(body.details) ? body.details : undefined
    throw new TryOnApiError(message, response.status, details)
  }

  return body
}
