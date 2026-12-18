import { adminRequest } from './admin.ts'
import type { ProductCardResponse } from './catalog.ts'
import { TrendApiError, apiGet } from './trends.ts'

// ---------- shared shapes ----------

/** REAL = fresh real source · STALE = real but old · DEMO = fixture, not TikTok · MISSING = no fashion data. */
export type DataInfo = {
  status: 'REAL' | 'STALE' | 'DEMO' | 'MISSING'
  source: string | null
  demo: boolean
  region: string
  periodDays: number | null
  sourceUrl: string | null
  observedAt: string | null
  importedAt: string | null
  lastSyncAt: string | null
  lastSyncStatus: string | null
  snapshotCount: number
  note: string | null
  realStatus: string
  realObservedAt: string | null
  message: string
}

export type GroupInfo = { key: string; label: string; kind: 'STYLE' | 'GARMENT' }

export type HistoryPoint = { collectedAt: string; present: boolean; rank: number | null; views: number | null; posts: number | null }

export type HashtagTrend = {
  hashtag: string
  group: string
  groupLabel: string
  kind: 'STYLE' | 'GARMENT'
  status: string
  confidence: string
  metric: string | null
  changePercent: number | null
  postsChangePercent: number | null
  declineStreak: number
  rank: number | null
  views: number | null
  posts: number | null
  observedAt: string | null
  previousAt: string | null
  notes: string[]
  matchesProducts: boolean
  history: HistoryPoint[]
}

export type HashtagList = { data: DataInfo; groups: GroupInfo[]; items: HashtagTrend[]; method: string }
export type ProductMatch = { product: ProductCardResponse; score: number; strength: string; reason: string }
export type HashtagDetail = { data: DataInfo; trend: HashtagTrend; products: ProductMatch[]; method: string }
export type Featured = {
  data: DataInfo
  items: Array<{ hashtag: string; groupLabel: string; status: string; changePercent: number | null; products: ProductMatch[] }>
}

export const STATUS_LABEL: Record<string, string> = {
  RISING: 'Đang tăng',
  STABLE: 'Ổn định',
  DECLINING: 'Đang giảm',
  FAST_DECLINING: 'Giảm nhanh',
  INSUFFICIENT_DATA: 'Chưa đủ dữ liệu',
  NOT_OBSERVED: 'Không còn trong danh sách quan sát',
}
export const STATUS_TONE: Record<string, string> = {
  RISING: 'bg-neon text-ink',
  STABLE: 'border border-ink text-ink',
  DECLINING: 'bg-sun text-ink',
  FAST_DECLINING: 'bg-ink text-white',
  INSUFFICIENT_DATA: 'border border-dashed border-ash text-ash',
  NOT_OBSERVED: 'border border-dashed border-ash text-ash',
}
export const CONFIDENCE_LABEL: Record<string, string> = { HIGH: 'Tin cậy cao', MEDIUM: 'Tin cậy vừa', LOW: 'Tin cậy thấp' }
export const DATA_STATUS_LABEL: Record<string, string> = {
  REAL: 'Dữ liệu thật',
  STALE: 'Dữ liệu cũ (STALE)',
  DEMO: 'DEMO — không phải TikTok',
  MISSING: 'Thiếu dữ liệu',
}
export const SOURCE_NAME: Record<string, string> = {
  TIKTOK_CREATIVE_CENTER: 'TikTok Creative Center (file export)',
  TIKTOK_BUSINESS_API: 'TikTok Business API',
  MANUAL: 'Nhập thủ công',
  DEMO: 'DEMO',
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—'
  const [date, time = ''] = value.split('T')
  return `${date.split('-').reverse().join('/')} ${time.slice(0, 5)}`.trim()
}

export function formatPercent(value: number | null | undefined): string {
  if (value == null) return '—'
  return `${value > 0 ? '+' : ''}${value.toFixed(1)}%`
}

// ---------- public ----------

export function listHashtags(
  filters: { source?: string; group?: string; kind?: string; status?: string },
  signal?: AbortSignal,
): Promise<HashtagList> {
  const params = new URLSearchParams()
  Object.entries(filters).forEach(([key, value]) => value && params.set(key, value))
  const query = params.toString()
  return apiGet(`/api/trends/hashtags${query ? `?${query}` : ''}`, signal)
}

export function getHashtag(hashtag: string, source: string, signal?: AbortSignal): Promise<HashtagDetail> {
  const query = source ? `?source=${encodeURIComponent(source)}` : ''
  return apiGet(`/api/trends/hashtags/${encodeURIComponent(hashtag)}${query}`, signal)
}

export function getFeatured(signal?: AbortSignal): Promise<Featured> {
  return apiGet('/api/trends/featured', signal)
}

export { TrendApiError }

// ---------- ADMIN ----------

export type Forecast = {
  available: boolean
  reason: string | null
  ratePerDay: number | null
  expected7: number | null
  low7: number | null
  high7: number | null
  expected14: number | null
  low14: number | null
  high14: number | null
  confidence: string
  backtestErrorPercent: number | null
  notes: string[]
  method: string
}

export type RiskRow = {
  productId: number
  productName: string
  productSlug: string
  imageUrl: string | null
  hashtag: string
  groupLabel: string
  trendStatus: string
  trendConfidence: string
  trendChangePercent: number | null
  changedAt: string | null
  previousAt: string | null
  otherHashtags: string[]
  matchStrength: string
  matchReason: string
  stock: number
  sold7: number
  sold14: number
  sold30: number
  velocityPerDay: number | null
  daysOfInventory: number | null
  level: 'LOW' | 'MEDIUM' | 'HIGH'
  confidence: string
  insufficientData: boolean
  score: number
  reasons: string[]
  advice: string
  forecast: Forecast
}

export type SyncRun = {
  id: number
  runKey: string
  trigger: string
  status: string
  startedAt: string
  finishedAt: string | null
  batchId: number | null
  hashtagsUpdated: number
  fastDeclines: number
  message: string | null
}

export type Overview = {
  data: DataInfo
  statusCounts: Record<string, number>
  declining: HashtagTrend[]
  excluded: Array<{ hashtag: string; classification: string; views: number | null; rank: number | null }>
  catalogSize: number
  catalogWithData: number
  lastRun: SyncRun | null
  nextScheduledSync: string
  apiConfigured: boolean
  apiNote: string
  thresholds: Record<string, number>
}

export type TrendNotification = {
  id: number
  type: string
  severity: string
  title: string
  body: string | null
  link: string | null
  demo: boolean
  read: boolean
  createdAt: string
}

export type ReportSummary = {
  id: number
  reportKey: string
  weekStart: string
  demo: boolean
  dataStatus: string
  emailStatus: string
  emailAttempts: number
  emailRecipients: number
  emailError: string | null
  emailedAt: string | null
  createdAt: string
}

export type MappingCandidate = {
  productId: number
  productName: string
  productStatus: string
  stock: number
  score: number | null
  strength: string | null
  reason: string
  decision: string | null
  mappingId: number | null
}

export type MappingResponse = {
  hashtag: string
  groupLabel: string
  matchesProducts: boolean
  candidates: MappingCandidate[]
}

export const RISK_LABEL: Record<string, string> = {
  HIGH: 'Cao — nên kiểm tra trước khi nhập thêm',
  MEDIUM: 'Trung bình — cần xem xét lượng nhập',
  LOW: 'Thấp — theo dõi',
}

const base = '/api/admin/trend-intel'

export function getOverview(token: string, source: string, signal?: AbortSignal): Promise<Overview> {
  return adminRequest(`${base}/overview${source ? `?source=${source}` : ''}`, { method: 'GET', token, signal, ok: [200] })
}

export function getRisks(token: string, source: string, signal?: AbortSignal): Promise<{ data: DataInfo; items: RiskRow[]; method: string }> {
  return adminRequest(`${base}/risks${source ? `?source=${source}` : ''}`, { method: 'GET', token, signal, ok: [200] })
}

export function getSyncRuns(token: string, signal?: AbortSignal): Promise<SyncRun[]> {
  return adminRequest(`${base}/sync-runs`, { method: 'GET', token, signal, ok: [200] })
}

export function syncNow(token: string, demo: boolean): Promise<SyncRun> {
  return adminRequest(`${base}/sync?demo=${demo}`, { method: 'POST', token, ok: [200] })
}

export function getNotifications(token: string, signal?: AbortSignal): Promise<{ unread: number; items: TrendNotification[] }> {
  return adminRequest(`${base}/notifications`, { method: 'GET', token, signal, ok: [200] })
}

export function getUnreadCount(token: string, signal?: AbortSignal): Promise<{ unread: number }> {
  return adminRequest(`${base}/notifications/unread-count`, { method: 'GET', token, signal, ok: [200] })
}

export function markNotificationRead(token: string, id: number): Promise<void> {
  return adminRequest(`${base}/notifications/${id}/read`, { method: 'POST', token, ok: [204] })
}

export function markAllRead(token: string): Promise<void> {
  return adminRequest(`${base}/notifications/read-all`, { method: 'POST', token, ok: [204] })
}

export function getReports(token: string, signal?: AbortSignal): Promise<ReportSummary[]> {
  return adminRequest(`${base}/reports`, { method: 'GET', token, signal, ok: [200] })
}

export function getReport(token: string, id: number): Promise<{ summary: ReportSummary; content: Record<string, unknown> }> {
  return adminRequest(`${base}/reports/${id}`, { method: 'GET', token, ok: [200] })
}

export function generateReport(token: string, demo: boolean): Promise<ReportSummary> {
  return adminRequest(`${base}/reports?demo=${demo}`, { method: 'POST', token, ok: [201] })
}

export function retryReportEmail(token: string, id: number): Promise<ReportSummary> {
  return adminRequest(`${base}/reports/${id}/email`, { method: 'POST', token, ok: [200] })
}

export function getMappings(token: string, hashtag: string, signal?: AbortSignal): Promise<MappingResponse> {
  return adminRequest(`${base}/mappings?hashtag=${encodeURIComponent(hashtag)}`, { method: 'GET', token, signal, ok: [200] })
}

export function saveMapping(token: string, body: { hashtag: string; productId: number; status: 'CONFIRMED' | 'REJECTED'; note?: string }): Promise<unknown> {
  return adminRequest(`${base}/mappings`, { method: 'PUT', token, body, ok: [200] })
}

export function deleteMapping(token: string, id: number): Promise<void> {
  return adminRequest(`${base}/mappings/${id}`, { method: 'DELETE', token, ok: [204] })
}
