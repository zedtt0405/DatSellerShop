import { adminRequest } from './admin.ts'
import { apiUrl, type ProductCardResponse } from './catalog.ts'

export const GARMENT_TYPES = ['TOPS', 'BOTTOMS', 'ONE_PIECES', 'OUTERWEAR', 'FOOTWEAR', 'ACCESSORIES', 'STYLE'] as const
export type GarmentType = (typeof GARMENT_TYPES)[number]
export const GARMENT_LABEL: Record<string, string> = {
  TOPS: 'Áo',
  BOTTOMS: 'Quần / váy ngắn',
  ONE_PIECES: 'Váy liền / jumpsuit',
  OUTERWEAR: 'Áo khoác',
  FOOTWEAR: 'Giày dép',
  ACCESSORIES: 'Phụ kiện',
  STYLE: 'Phong cách',
}

export const MOMENTUMS = ['RISING', 'STABLE', 'FALLING', 'NEW'] as const
export const MOMENTUM_LABEL: Record<string, string> = {
  RISING: 'Đang tăng',
  STABLE: 'Ổn định',
  FALLING: 'Đang giảm',
  NEW: 'Mới ghi nhận',
}

/** Shown next to NEW: one snapshot cannot tell whether a hashtag is new on TikTok. */
export const NEW_HINT = 'Chưa đủ dữ liệu so sánh (mới có một lần thu thập)'

/** Scores are relative to the collected set, never an official TikTok metric. */
export const SCORE_NOTE =
  'Điểm 0–100 là điểm tương đối trong tập hashtag đã thu thập (theo popularity, thứ hạng hoặc lượt xem), không phải chỉ số chính thức của TikTok.'

export function hashtagOriginLabel(source: SourceInfo): string {
  return source.demo ? 'Hashtag (DEMO)' : 'Hashtag gốc từ TikTok'
}

export const SOURCE_LABEL: Record<string, string> = {
  TIKTOK_CREATIVE_CENTER: 'TikTok Creative Center (dữ liệu nhập)',
  TIKTOK_BUSINESS_API: 'TikTok Business API',
  MANUAL: 'Nhập thủ công',
  DEMO: 'DEMO',
}

export type SourceInfo = {
  source: string
  demo: boolean
  region: string
  collectedAt: string
  importedAt: string
  sourceUrl: string | null
  periodDays: number | null
  note: string | null
  snapshotCount: number
}

export type TrendSummary = {
  slug: string
  name: string
  garmentType: GarmentType
  description: string | null
  score: number
  previousScore: number | null
  delta: number | null
  momentum: string
  hashtags: string[]
  hashtagsWithData: number
  views: number | null
  posts: number | null
}

export type TrendList = { source: SourceInfo | null; regions: string[]; items: TrendSummary[]; method: string }

export type HashtagRow = {
  hashtag: string
  rank: number | null
  views: number | null
  posts: number | null
  popularity: number | null
  score: number | null
  scoreBasis: string | null
}

export type HistoryPoint = { collectedAt: string; score: number; views: number | null; posts: number | null }

export type TrendDetail = {
  trend: TrendSummary
  source: SourceInfo
  hashtags: HashtagRow[]
  history: HistoryPoint[]
  products: Array<{ product: ProductCardResponse; matchScore: number; matchedKeywords: string[] }>
  keywords: string[]
  method: string
}

export class TrendApiError extends Error {
  readonly status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = 'TrendApiError'
    this.status = status
  }
}

async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  let response: Response
  try {
    response = await fetch(apiUrl(path), { headers: { Accept: 'application/json' }, signal })
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw error
    throw new TrendApiError('Không kết nối được máy chủ.', 0)
  }
  if (!response.ok) {
    let message = `HTTP ${response.status}`
    try {
      const body = (await response.json()) as { message?: unknown }
      if (typeof body.message === 'string') message = body.message
    } catch {
      /* keep default */
    }
    throw new TrendApiError(message, response.status)
  }
  return (await response.json()) as T
}

/** Public GET with the trend error handling (shared with trendIntel.ts). */
export const apiGet = getJson

export function trendErrorMessage(error: unknown): string {
  if (!(error instanceof TrendApiError)) return 'Không tải được dữ liệu xu hướng.'
  if (error.status === 0) return 'Không kết nối được máy chủ.'
  if (error.status === 404) return 'Không có dữ liệu cho xu hướng này trong snapshot mới nhất.'
  if (error.status === 400) return 'Bộ lọc không hợp lệ.'
  return 'Máy chủ gặp sự cố. Thử lại sau.'
}

export function listTrends(
  filters: { region: string; q: string; type: string; momentum: string },
  signal?: AbortSignal,
): Promise<TrendList> {
  const params = new URLSearchParams()
  Object.entries(filters).forEach(([key, value]) => value.trim() && params.set(key, value.trim()))
  const query = params.toString()
  return getJson(`/api/trends${query ? `?${query}` : ''}`, signal)
}

export function getTrend(slug: string, range: { region: string; from: string; to: string }, signal?: AbortSignal): Promise<TrendDetail> {
  const params = new URLSearchParams()
  Object.entries(range).forEach(([key, value]) => value && params.set(key, value))
  const query = params.toString()
  return getJson(`/api/trends/${encodeURIComponent(slug)}${query ? `?${query}` : ''}`, signal)
}

export function formatCount(value: number | null | undefined): string {
  if (value == null) return '—'
  return new Intl.NumberFormat('vi-VN', { notation: 'compact', maximumFractionDigits: 1 }).format(value)
}

export function formatDate(value: string): string {
  return value.slice(0, 10).split('-').reverse().join('/')
}

// ---------- admin (ADMIN role) ----------

export type BatchRow = {
  id: number
  source: string
  sourceUrl: string | null
  region: string
  collectedAt: string
  periodDays: number | null
  demo: boolean
  recordCount: number
  note: string | null
  importedAt: string
}

export function listBatches(token: string, signal?: AbortSignal): Promise<BatchRow[]> {
  return adminRequest('/api/admin/trends/imports', { method: 'GET', token, signal, ok: [200] })
}

export function importJson(token: string, body: unknown): Promise<BatchRow> {
  return adminRequest('/api/admin/trends/imports', { method: 'POST', token, body, ok: [201] })
}

export function upsertTopics(token: string, body: unknown): Promise<unknown[]> {
  return adminRequest('/api/admin/trends/topics', { method: 'PUT', token, body, ok: [200] })
}

export function deleteBatch(token: string, id: number): Promise<void> {
  return adminRequest(`/api/admin/trends/imports/${id}`, { method: 'DELETE', token, ok: [204] })
}

/** CSV import: body is raw text, provenance in the query string. */
export async function importCsv(
  token: string,
  meta: { source: string; region: string; collectedAt: string; demo: boolean; sourceUrl: string; periodDays: string; note: string },
  csv: string,
): Promise<BatchRow> {
  const params = new URLSearchParams({ source: meta.source, region: meta.region, collectedAt: meta.collectedAt, demo: String(meta.demo) })
  if (meta.sourceUrl.trim()) params.set('sourceUrl', meta.sourceUrl.trim())
  if (meta.periodDays.trim()) params.set('periodDays', meta.periodDays.trim())
  if (meta.note.trim()) params.set('note', meta.note.trim())
  const response = await fetch(apiUrl(`/api/admin/trends/imports/csv?${params.toString()}`), {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'text/csv', Authorization: `Bearer ${token}` },
    body: csv,
  })
  const body = (await response.json().catch(() => null)) as { message?: string } | null
  if (response.status !== 201) {
    throw new TrendApiError(body?.message ?? `HTTP ${response.status}`, response.status)
  }
  return body as unknown as BatchRow
}
