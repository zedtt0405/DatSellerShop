import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { AdminApiError, adminCatalogError } from '../../api/admin.ts'
import { formatCount } from '../../api/trends.ts'
import {
  RISK_LABEL,
  STATUS_LABEL,
  deleteMapping,
  formatDateTime,
  formatPercent,
  generateReport,
  getMappings,
  getNotifications,
  getOverview,
  getReport,
  getReports,
  getRisks,
  getSyncRuns,
  listHashtags,
  markAllRead,
  markNotificationRead,
  retryReportEmail,
  saveMapping,
  syncNow,
  type MappingResponse,
  type Overview,
  type ReportSummary,
  type RiskRow,
  type SyncRun,
  type TrendNotification,
} from '../../api/trendIntel.ts'
import { useAuth } from '../../auth/auth-context.ts'
import AdminNav from '../../components/admin/AdminNav.tsx'
import AdminOnly from '../../components/admin/AdminOnly.tsx'
import StaffGate from '../../components/admin/StaffGate.tsx'
import { productImageSrc } from '../../components/shop/productDisplay.ts'
import { ConfidenceTag, DataStatusBanner, TrendStatusBadge } from '../../components/trends/IntelBits.tsx'
import { TREND_ALERTS_CHANGED } from '../../components/trends/useTrendAlertBadge.ts'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'
const btn = `inline-flex min-h-11 items-center justify-center px-4 text-sm font-semibold ${focusRing}`
const primary = `${btn} bg-ink text-white hover:bg-ash disabled:opacity-50`
const secondary = `${btn} border border-ink text-ink hover:bg-ink hover:text-white disabled:opacity-50`

const TABS = [
  { id: 'overview', label: 'Suy giảm & dữ liệu' },
  { id: 'risk', label: 'Rủi ro tồn kho' },
  { id: 'notifications', label: 'Thông báo' },
  { id: 'reports', label: 'Báo cáo tuần' },
  { id: 'sync', label: 'Lịch sử đồng bộ 48h' },
  { id: 'mapping', label: 'Mapping hashtag ↔ sản phẩm' },
] as const
type TabId = (typeof TABS)[number]['id']

function errorText(error: unknown, fallback: string): string {
  if (error instanceof AdminApiError && error.serverMessage) return error.serverMessage
  return adminCatalogError(error, fallback)
}

function useLoad<T>(loader: (token: string, signal: AbortSignal) => Promise<T>, deps: unknown[]) {
  const { getAccessToken } = useAuth()
  const [state, setState] = useState<{ value: T | null; error: string | null; tick: number }>({ value: null, error: null, tick: 0 })
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const token = getAccessToken()
    if (!token) return
    const controller = new AbortController()
    void loader(token, controller.signal)
      .then((value) => setState({ value, error: null, tick }))
      .catch((caught: unknown) => {
        if (caught instanceof Error && caught.name === 'AbortError') return
        setState((s) => ({ ...s, error: errorText(caught, 'Không tải được dữ liệu.'), tick }))
      })
    return () => controller.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick, getAccessToken])
  return { ...state, loading: state.tick !== tick || (!state.value && !state.error), reload: () => setTick((n) => n + 1) }
}

function Panel({ title, children, actions }: { title: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className="mt-6 border-2 border-ink p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-ink">{title}</h2>
        {actions}
      </div>
      <div className="mt-3">{children}</div>
    </section>
  )
}

function Problem({ text, onRetry }: { text: string; onRetry?: () => void }) {
  return (
    <p className="border border-ink p-3 text-sm text-ink" role="alert">
      {text}{' '}
      {onRetry ? (
        <button type="button" className={`underline ${focusRing}`} onClick={onRetry}>Thử lại</button>
      ) : null}
    </p>
  )
}

function LevelBadge({ level }: { level: string }) {
  const tone = level === 'HIGH' ? 'bg-ink text-white' : level === 'MEDIUM' ? 'bg-sun text-ink' : 'border border-ink text-ink'
  return <span className={`inline-block px-2 py-0.5 text-xs font-semibold ${tone}`}>{RISK_LABEL[level] ?? level}</span>
}

// ---------------------------------------------------------------- page

function AdminTrendAlertsPage() {
  return (
    <StaffGate title="Cảnh báo xu hướng">
      {(userId) => (
        <AdminOnly title="Cảnh báo xu hướng">
          <TrendAlerts key={userId} />
        </AdminOnly>
      )}
    </StaffGate>
  )
}

function TrendAlerts() {
  const [params, setParams] = useSearchParams()
  const tab = (TABS.some((t) => t.id === params.get('tab')) ? params.get('tab') : 'overview') as TabId
  const source = ['REAL', 'DEMO'].includes(params.get('source') ?? '') ? (params.get('source') as string) : ''
  const set = (next: Record<string, string>) => {
    const search = new URLSearchParams(params)
    Object.entries(next).forEach(([k, v]) => (v ? search.set(k, v) : search.delete(k)))
    setParams(search)
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 md:px-6">
      <AdminNav />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-ash">ADMIN · Fashion trend intelligence</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-ink md:text-4xl">Cảnh báo xu hướng</h1>
        </div>
        <Link to="/admin/trends" className={secondary}>Import dữ liệu TikTok</Link>
      </div>
      <p className="mt-2 max-w-3xl text-sm text-ash">
        Phân tích thống kê theo luật (không phải AI). Cảnh báo chỉ để tham khảo khi nhập hàng — hệ thống không tự ngừng bán,
        đổi giá, giảm tồn kho, hủy đơn hay tạo đơn nhập.
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-2 text-sm" role="group" aria-label="Nguồn dữ liệu">
        <span className="text-ash">Dữ liệu:</span>
        {[
          { v: '', l: 'Tự động' },
          { v: 'REAL', l: 'Chỉ dữ liệu thật' },
          { v: 'DEMO', l: 'DEMO' },
        ].map((o) => (
          <button key={o.v} type="button" aria-pressed={source === o.v} onClick={() => set({ source: o.v })}
            className={`min-h-10 border px-3 ${focusRing} ${source === o.v ? 'border-ink bg-ink text-white' : 'border-line hover:border-ink'}`}>
            {o.l}
          </button>
        ))}
      </div>

      <nav className="mt-4 flex gap-1 overflow-x-auto border-b-2 border-ink" aria-label="Mục cảnh báo xu hướng">
        {TABS.map((t) => (
          <button key={t.id} type="button" onClick={() => set({ tab: t.id === 'overview' ? '' : t.id })} aria-current={tab === t.id ? 'page' : undefined}
            className={`min-h-11 shrink-0 px-3 text-sm ${focusRing} ${tab === t.id ? 'bg-ink font-semibold text-white' : 'text-ink hover:bg-ink/5'}`}>
            {t.label}
          </button>
        ))}
      </nav>

      {tab === 'overview' ? <OverviewTab source={source} /> : null}
      {tab === 'risk' ? <RiskTab source={source} /> : null}
      {tab === 'notifications' ? <NotificationsTab /> : null}
      {tab === 'reports' ? <ReportsTab /> : null}
      {tab === 'sync' ? <SyncTab /> : null}
      {tab === 'mapping' ? <MappingTab source={source} /> : null}
    </div>
  )
}

// ---------------------------------------------------------------- overview

function OverviewTab({ source }: { source: string }) {
  const { getAccessToken } = useAuth()
  const overview = useLoad<Overview>((token, signal) => getOverview(token, source, signal), [source])
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)

  async function run(demo: boolean) {
    const token = getAccessToken()
    if (!token) return
    setBusy(true)
    setNotice(null)
    try {
      const result = await syncNow(token, demo)
      setNotice({
        ok: result.status === 'SUCCESS',
        text: `${result.status === 'SUCCESS' ? 'Đồng bộ xong' : result.status === 'NEEDS_DATA' ? 'Cần cập nhật dữ liệu' : 'Đồng bộ lỗi'}: ${result.message ?? ''}`,
      })
      overview.reload()
      window.dispatchEvent(new Event(TREND_ALERTS_CHANGED))
    } catch (caught) {
      setNotice({ ok: false, text: errorText(caught, 'Không đồng bộ được.') })
    } finally {
      setBusy(false)
    }
  }

  const o = overview.value
  return (
    <>
      {overview.error ? <div className="mt-6"><Problem text={overview.error} onRetry={overview.reload} /></div> : null}
      {o ? (
        <>
          <div className="mt-6"><DataStatusBanner data={o.data} /></div>
          <Panel
            title="Đồng bộ 48 giờ"
            actions={
              <div className="flex flex-wrap gap-2">
                <button type="button" className={primary} disabled={busy} onClick={() => void run(false)}>
                  {busy ? 'Đang đồng bộ…' : 'Đồng bộ ngay'}
                </button>
                <button type="button" className={secondary} disabled={busy} onClick={() => void run(true)}>
                  Đồng bộ DEMO (kiểm thử)
                </button>
              </div>
            }
          >
            {notice ? (
              <p className={`mb-3 border-l-4 p-2 text-sm ${notice.ok ? 'border-neon' : 'border-sun'}`} role="status">{notice.text}</p>
            ) : null}
            <dl className="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <div><dt className="text-ash">Lần chạy gần nhất</dt><dd className="text-ink">{o.lastRun ? `${formatDateTime(o.lastRun.startedAt)} · ${o.lastRun.status}` : 'Chưa chạy'}</dd></div>
              <div><dt className="text-ash">Lịch tự động kế tiếp</dt><dd className="text-ink">{formatDateTime(o.nextScheduledSync)} (giờ VN)</dd></div>
              <div><dt className="text-ash">API TikTok</dt><dd className="text-ink">{o.apiConfigured ? 'Đã cấu hình' : 'Chưa có — dùng import CSV/JSON'}</dd></div>
              <div><dt className="text-ash">Hashtag thời trang có dữ liệu</dt><dd className="text-ink">{o.catalogWithData}/{o.catalogSize}</dd></div>
            </dl>
            <p className="mt-2 text-xs text-ash">{o.apiNote}</p>
            <p className="mt-1 text-xs text-ash">
              Ngưỡng: tăng ≥ {o.thresholds.risePercent}% · giảm ≥ {o.thresholds.declinePercent}% · giảm nhanh ≥{' '}
              {o.thresholds.fastDeclinePercent}% và ≥ {o.thresholds.minConsecutiveDeclines} kỳ liên tiếp · STALE sau{' '}
              {o.thresholds.staleAfterHours} giờ.
            </p>
          </Panel>

          <Panel title="Trạng thái hashtag">
            <ul className="flex flex-wrap gap-2 text-sm">
              {Object.entries(o.statusCounts).map(([status, count]) => (
                <li key={status} className="border border-line px-3 py-1">{STATUS_LABEL[status] ?? status}: <strong>{count}</strong></li>
              ))}
              {Object.keys(o.statusCounts).length === 0 ? <li className="text-ash">Chưa có dữ liệu.</li> : null}
            </ul>
          </Panel>

          <Panel title={`Hashtag đang giảm (${o.declining.length})`}>
            {o.declining.length === 0 ? (
              <p className="text-sm text-ash">Không có hashtag đang giảm trong snapshot mới nhất.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead className="border-b border-ink text-xs uppercase text-ash">
                    <tr><th className="py-2 pr-3">Hashtag</th><th className="pr-3">Trạng thái</th><th className="pr-3">Khoảng so sánh</th><th className="pr-3">Kỳ giảm</th><th className="pr-3">Tin cậy</th><th>Ghi chú</th></tr>
                  </thead>
                  <tbody>
                    {o.declining.map((h) => (
                      <tr key={h.hashtag} className="border-b border-line align-top">
                        <td className="py-2 pr-3 font-semibold">#{h.hashtag}<div className="text-xs font-normal text-ash">{h.groupLabel}</div></td>
                        <td className="pr-3"><TrendStatusBadge status={h.status} change={h.changePercent} /></td>
                        <td className="pr-3 text-xs">{formatDateTime(h.previousAt)} → {formatDateTime(h.observedAt)}</td>
                        <td className="pr-3">{h.declineStreak}</td>
                        <td className="pr-3"><ConfidenceTag value={h.confidence} /></td>
                        <td className="text-xs text-ash">{h.notes.join(' ')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          <Panel title="Hashtag bị loại khỏi danh sách công bố (snapshot thật gần nhất)">
            {o.excluded.length === 0 ? (
              <p className="text-sm text-ash">Không có.</p>
            ) : (
              <ul className="grid gap-1 text-sm">
                {o.excluded.map((e) => (
                  <li key={e.hashtag}>
                    #{e.hashtag} — {e.classification === 'EXCLUDED_COMMERCIAL' ? 'thương mại/khuyến mãi' : 'không thuộc danh mục thời trang'}
                    {e.views != null ? ` · ${formatCount(e.views)} lượt xem` : ''}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </>
      ) : overview.loading ? <p className="mt-6 text-sm text-ash">Đang tải…</p> : null}
    </>
  )
}

// ---------------------------------------------------------------- risk

function RiskTab({ source }: { source: string }) {
  const risks = useLoad((token, signal) => getRisks(token, source, signal), [source])
  const [level, setLevel] = useState('')
  const items = (risks.value?.items ?? []).filter((r) => !level || r.level === level)
  return (
    <>
      {risks.value ? <div className="mt-6"><DataStatusBanner data={risks.value.data} /></div> : null}
      {risks.error ? <div className="mt-6"><Problem text={risks.error} onRetry={risks.reload} /></div> : null}
      <div className="mt-4 flex flex-wrap gap-2 text-sm" role="group" aria-label="Lọc mức rủi ro">
        {['', 'HIGH', 'MEDIUM', 'LOW'].map((l) => (
          <button key={l} type="button" aria-pressed={level === l} onClick={() => setLevel(l)}
            className={`min-h-10 border px-3 ${focusRing} ${level === l ? 'border-ink bg-ink text-white' : 'border-line hover:border-ink'}`}>
            {l ? (l === 'HIGH' ? 'Cao' : l === 'MEDIUM' ? 'Trung bình' : 'Thấp') : 'Tất cả'}
            {l ? ` (${(risks.value?.items ?? []).filter((r) => r.level === l).length})` : ''}
          </button>
        ))}
      </div>
      {risks.loading && !risks.value ? <p className="mt-4 text-sm text-ash">Đang tải…</p> : null}
      {risks.value && items.length === 0 ? (
        <p className="mt-4 border border-dashed border-ash p-4 text-sm text-ash">
          Không có sản phẩm còn hàng liên quan tới hashtag đang giảm{level ? ' ở mức này' : ''}.
        </p>
      ) : null}
      <ul className="mt-4 grid gap-4">
        {items.map((r) => <RiskCard key={r.productId} row={r} />)}
      </ul>
      {risks.value ? <p className="mt-4 text-xs text-ash">{risks.value.method}</p> : null}
    </>
  )
}

function RiskCard({ row: r }: { row: RiskRow }) {
  const f = r.forecast
  return (
    <li className="border-2 border-ink p-4">
      <div className="flex flex-wrap items-start gap-4">
        <div className="h-20 w-16 shrink-0 bg-line">
          {r.imageUrl ? <img src={productImageSrc(r.imageUrl) ?? undefined} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" /> : null}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Link to={`/admin/products/${r.productId}`} className={`font-semibold text-ink underline ${focusRing}`}>{r.productName}</Link>
            <LevelBadge level={r.level} />
            <ConfidenceTag value={r.confidence} />
            {r.insufficientData ? <span className="text-xs italic text-ash">Chưa đủ dữ liệu</span> : null}
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm">
            #{r.hashtag} <TrendStatusBadge status={r.trendStatus} change={r.trendChangePercent} />
            <span className="text-xs text-ash">{formatDateTime(r.previousAt)} → {formatDateTime(r.changedAt)} · {r.groupLabel}</span>
          </p>
          {r.otherHashtags.length ? <p className="text-xs text-ash">Cũng liên quan: {r.otherHashtags.map((t) => `#${t}`).join(', ')}</p> : null}
          <p className="mt-1 text-xs text-ash">Liên quan ({r.matchStrength}): {r.matchReason}</p>
        </div>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3 lg:grid-cols-6">
        <div><dt className="text-xs text-ash">Tồn kho</dt><dd className="font-semibold">{r.stock}</dd></div>
        <div><dt className="text-xs text-ash">Bán 7/14/30 ngày</dt><dd className="font-semibold">{r.sold7}/{r.sold14}/{r.sold30}</dd></div>
        <div><dt className="text-xs text-ash">Tốc độ bán</dt><dd className="font-semibold">{r.velocityPerDay ?? 0}/ngày</dd></div>
        <div><dt className="text-xs text-ash">Số ngày tồn</dt><dd className="font-semibold">{r.daysOfInventory ?? (r.sold30 === 0 ? 'không bán 30 ngày' : '—')}</dd></div>
        <div className="col-span-2"><dt className="text-xs text-ash">Khuyến nghị</dt><dd className="font-semibold">{r.advice}</dd></div>
      </dl>
      <ul className="mt-2 list-disc pl-5 text-xs text-ink">
        {r.reasons.map((reason) => <li key={reason}>{reason}</li>)}
      </ul>
      <div className="mt-3 border-t border-line pt-2 text-sm">
        <p className="text-xs font-semibold uppercase tracking-wide text-ash">Dự báo 7–14 ngày</p>
        {f.available ? (
          <p className="mt-1">
            7 ngày: ~{f.expected7} ({f.low7}–{f.high7}) · 14 ngày: ~{f.expected14} ({f.low14}–{f.high14}) · <ConfidenceTag value={f.confidence} />
            {f.backtestErrorPercent != null ? <span className="text-xs text-ash"> · sai số backtest {f.backtestErrorPercent}%</span> : null}
          </p>
        ) : (
          <p className="mt-1 text-ash">{f.reason}</p>
        )}
        {f.notes.map((n) => <p key={n} className="text-xs text-ash">{n}</p>)}
        <p className="text-[11px] text-ash">{f.method}</p>
      </div>
    </li>
  )
}

// ---------------------------------------------------------------- notifications

function NotificationsTab() {
  const { getAccessToken } = useAuth()
  const navigate = useNavigate()
  const list = useLoad((token, signal) => getNotifications(token, signal), [])
  const changed = useCallback(() => {
    list.reload()
    window.dispatchEvent(new Event(TREND_ALERTS_CHANGED))
  }, [list])

  async function open(n: TrendNotification) {
    const token = getAccessToken()
    if (token && !n.read) await markNotificationRead(token, n.id).catch(() => undefined)
    changed()
    if (n.link) navigate(n.link)
  }

  return (
    <Panel
      title={`Thông báo ADMIN${list.value ? ` (${list.value.unread} chưa đọc)` : ''}`}
      actions={
        <button type="button" className={secondary} disabled={!list.value?.unread}
          onClick={() => {
            const token = getAccessToken()
            if (token) void markAllRead(token).then(changed)
          }}>
          Đánh dấu đã đọc tất cả
        </button>
      }
    >
      {list.error ? <Problem text={list.error} onRetry={list.reload} /> : null}
      {list.value && list.value.items.length === 0 ? <p className="text-sm text-ash">Chưa có thông báo.</p> : null}
      <ul className="grid gap-2">
        {list.value?.items.map((n) => (
          <li key={n.id}>
            <button type="button" onClick={() => void open(n)}
              className={`w-full border-l-4 p-3 text-left text-sm ${focusRing} ${n.read ? 'border-line bg-white' : n.severity === 'CRITICAL' ? 'border-ink bg-ink/5' : 'border-sun bg-[#fff8db]'}`}>
              <span className="flex flex-wrap items-center justify-between gap-2">
                <span className={n.read ? 'text-ink' : 'font-semibold text-ink'}>{n.title}</span>
                <span className="text-xs text-ash">{formatDateTime(n.createdAt)}{n.read ? '' : ' · mới'}</span>
              </span>
              {n.body ? <span className="mt-1 block text-xs text-ash">{n.body}</span> : null}
            </button>
          </li>
        ))}
      </ul>
    </Panel>
  )
}

// ---------------------------------------------------------------- reports

const EMAIL_LABEL: Record<string, string> = {
  SENT: 'Đã gửi',
  FAILED: 'Gửi lỗi',
  PENDING: 'Chờ gửi',
  SKIPPED_DISABLED: 'Email đang tắt',
  SKIPPED_DEMO: 'DEMO — không gửi',
  SKIPPED_NO_RECIPIENT: 'Không có ADMIN hợp lệ',
}

function ReportsTab() {
  const { getAccessToken } = useAuth()
  const reports = useLoad((token, signal) => getReports(token, signal), [])
  const [open, setOpen] = useState<{ summary: ReportSummary; content: Record<string, unknown> } | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function act(fn: (token: string) => Promise<unknown>, ok: string) {
    const token = getAccessToken()
    if (!token) return
    setBusy(true)
    setNotice(null)
    try {
      await fn(token)
      setNotice(ok)
      reports.reload()
      window.dispatchEvent(new Event(TREND_ALERTS_CHANGED))
    } catch (caught) {
      setNotice(errorText(caught, 'Thao tác thất bại.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Panel
        title="Báo cáo tuần (thứ Hai 08:00 giờ VN)"
        actions={
          <div className="flex flex-wrap gap-2">
            <button type="button" className={primary} disabled={busy} onClick={() => void act((t) => generateReport(t, false), 'Đã tạo báo cáo từ dữ liệu thật.')}>
              Tạo báo cáo ngay
            </button>
            <button type="button" className={secondary} disabled={busy} onClick={() => void act((t) => generateReport(t, true), 'Đã tạo báo cáo DEMO (không gửi email).')}>
              Tạo báo cáo DEMO
            </button>
          </div>
        }
      >
        {notice ? <p className="mb-3 border-l-4 border-neon p-2 text-sm" role="status">{notice}</p> : null}
        {reports.error ? <Problem text={reports.error} onRetry={reports.reload} /> : null}
        {reports.value && reports.value.length === 0 ? <p className="text-sm text-ash">Chưa có báo cáo.</p> : null}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-ink text-xs uppercase text-ash">
              <tr><th className="py-2 pr-3">Tuần</th><th className="pr-3">Tạo lúc</th><th className="pr-3">Dữ liệu</th><th className="pr-3">Email</th><th /></tr>
            </thead>
            <tbody>
              {reports.value?.map((r) => (
                <tr key={r.id} className="border-b border-line align-top">
                  <td className="py-2 pr-3">{r.weekStart}{r.demo ? <span className="ml-2 bg-sun px-1 text-xs font-semibold">DEMO</span> : null}</td>
                  <td className="pr-3 text-xs">{formatDateTime(r.createdAt)}</td>
                  <td className="pr-3">{r.dataStatus}</td>
                  <td className="pr-3 text-xs">
                    {EMAIL_LABEL[r.emailStatus] ?? r.emailStatus} · {r.emailAttempts} lần · {r.emailRecipients} người nhận
                    {r.emailError ? <div className="text-ash">{r.emailError}</div> : null}
                  </td>
                  <td className="whitespace-nowrap py-2 text-right">
                    <button type="button" className={`${focusRing} mr-3 underline`}
                      onClick={() => {
                        const token = getAccessToken()
                        if (token) void getReport(token, r.id).then(setOpen)
                      }}>
                      Xem
                    </button>
                    {!r.demo && r.emailStatus !== 'SENT' ? (
                      <button type="button" className={`${focusRing} underline`} disabled={busy}
                        onClick={() => void act((t) => retryReportEmail(t, r.id), 'Đã thử gửi lại email.')}>
                        Gửi lại email
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      {open ? <ReportView report={open} onClose={() => setOpen(null)} /> : null}
    </>
  )
}

type Row = Record<string, unknown>
const rowsOf = (content: Record<string, unknown>, key: string): Row[] => (Array.isArray(content[key]) ? (content[key] as Row[]) : [])
const text = (value: unknown) => (value == null ? '—' : String(value))

function ReportView({ report, onClose }: { report: { summary: ReportSummary; content: Record<string, unknown> }; onClose: () => void }) {
  const c = report.content
  const sections: Array<{ title: string; key: string; line: (r: Row) => string }> = [
    { title: 'Top 10 xu hướng tăng', key: 'topRising', line: (r) => `#${text(r.hashtag)} ${formatPercent(r.changePercent as number | null)} · ${text(r.confidence)}` },
    { title: 'Top 10 xu hướng giảm', key: 'topFalling', line: (r) => `#${text(r.hashtag)} ${formatPercent(r.changePercent as number | null)} · ${STATUS_LABEL[text(r.status)] ?? text(r.status)} · ${text(r.confidence)}` },
    { title: 'Sản phẩm tồn kho rủi ro cao', key: 'highRisk', line: (r) => `${text(r.productName)} (#${text(r.hashtag)}) — tồn ${text(r.stock)}, bán 30 ngày ${text(r.sold30)}, tin cậy ${text(r.confidence)}` },
    { title: 'Sản phẩm bán tốt theo xu hướng', key: 'trendSellers', line: (r) => `${text(r.productName)} (#${text(r.hashtag)}) — bán 7 ngày ${text(r.sold7)}` },
    { title: 'Nhóm cần xem xét trước khi nhập', key: 'reviewGroups', line: (r) => `${text(r.group)} — ${text(r.products)} sản phẩm, tồn ${text(r.stock)}` },
  ]
  const missing = (c.missing ?? {}) as Row
  const confidence = (c.confidence ?? {}) as Record<string, Record<string, number>>
  return (
    <Panel title={`Báo cáo tuần ${report.summary.weekStart}${report.summary.demo ? ' — DEMO' : ''}`}
      actions={<button type="button" className={secondary} onClick={onClose}>Đóng</button>}>
      <p className="text-sm">Trạng thái dữ liệu: <strong>{report.summary.dataStatus}</strong></p>
      <div className="mt-3 grid gap-4 md:grid-cols-2">
        {sections.map((s) => (
          <div key={s.key}>
            <h3 className="text-sm font-semibold uppercase tracking-wide text-ink">{s.title}</h3>
            {rowsOf(c, s.key).length === 0 ? <p className="text-sm text-ash">Không có / chưa đủ dữ liệu.</p> : (
              <ul className="mt-1 list-disc pl-5 text-sm">{rowsOf(c, s.key).map((r, i) => <li key={i}>{s.line(r)}</li>)}</ul>
            )}
          </div>
        ))}
        <div>
          <h3 className="text-sm font-semibold uppercase tracking-wide text-ink">Độ tin cậy & dữ liệu thiếu</h3>
          <p className="text-sm">Hashtag: {Object.entries(confidence.hashtags ?? {}).map(([k, v]) => `${k} ${v}`).join(' · ') || '—'}</p>
          <p className="text-sm">Rủi ro: {Object.entries(confidence.risks ?? {}).map(([k, v]) => `${k} ${v}`).join(' · ') || '—'}</p>
          <p className="text-sm">
            Có dữ liệu {text(missing.catalogWithData)}/{text(missing.catalogSize)} hashtag · chưa đủ dữ liệu {text(missing.hashtagsInsufficient)} ·
            không còn quan sát {text(missing.hashtagsNotObserved)} · SP thiếu lịch sử bán {text(missing.productsInsufficientHistory)} ·
            không dự báo được {text(missing.forecastUnavailable)}
          </p>
          <p className="text-xs text-ash">{text(missing.apiNote)}</p>
        </div>
      </div>
    </Panel>
  )
}

// ---------------------------------------------------------------- sync history

function SyncTab() {
  const runs = useLoad<SyncRun[]>((token, signal) => getSyncRuns(token, signal), [])
  return (
    <Panel title="Lịch sử đồng bộ 48 giờ" actions={<button type="button" className={secondary} onClick={runs.reload}>Tải lại</button>}>
      {runs.error ? <Problem text={runs.error} onRetry={runs.reload} /> : null}
      {runs.value && runs.value.length === 0 ? <p className="text-sm text-ash">Chưa có lần đồng bộ nào.</p> : null}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-ink text-xs uppercase text-ash">
            <tr><th className="py-2 pr-3">Bắt đầu</th><th className="pr-3">Kiểu</th><th className="pr-3">Kết quả</th><th className="pr-3">Hashtag</th><th className="pr-3">Giảm nhanh</th><th>Chi tiết / lỗi</th></tr>
          </thead>
          <tbody>
            {runs.value?.map((r) => (
              <tr key={r.id} className="border-b border-line align-top">
                <td className="py-2 pr-3 text-xs">{formatDateTime(r.startedAt)}</td>
                <td className="pr-3 text-xs">{r.trigger === 'SCHEDULED' ? 'Tự động' : 'Thủ công'}</td>
                <td className="pr-3 font-semibold">{r.status}</td>
                <td className="pr-3">{r.hashtagsUpdated}</td>
                <td className="pr-3">{r.fastDeclines}</td>
                <td className="text-xs text-ash">{r.message}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  )
}

// ---------------------------------------------------------------- mapping

function MappingTab({ source }: { source: string }) {
  const { getAccessToken } = useAuth()
  const tags = useLoad((_token, signal) => listHashtags({ source }, signal), [source])
  const [hashtag, setHashtag] = useState('')
  const chosen = hashtag || tags.value?.items.find((h) => h.matchesProducts)?.hashtag || ''
  const mapping = useLoad<MappingResponse | null>(
    (token, signal) => (chosen ? getMappings(token, chosen, signal) : Promise.resolve(null)),
    [chosen],
  )
  const [error, setError] = useState<string | null>(null)

  async function decide(productId: number, status: 'CONFIRMED' | 'REJECTED' | null, mappingId: number | null) {
    const token = getAccessToken()
    if (!token) return
    setError(null)
    try {
      if (status) await saveMapping(token, { hashtag: chosen, productId, status })
      else if (mappingId) await deleteMapping(token, mappingId)
      mapping.reload()
    } catch (caught) {
      setError(errorText(caught, 'Không lưu được.'))
    }
  }

  return (
    <Panel title="Mapping hashtag ↔ sản phẩm">
      <p className="text-sm text-ash">
        Hệ thống tự khớp theo danh mục, tên, mô tả, thương hiệu (từ đồng nghĩa Việt/Anh). ADMIN xác nhận để luôn liên quan,
        hoặc loại bỏ để không bao giờ gợi ý/cảnh báo cặp đó. Không suy đoán phong cách khi sản phẩm thiếu dữ liệu.
      </p>
      <label className="mt-3 block max-w-sm text-sm text-ink">
        Hashtag
        <select className={`mt-1 min-h-11 w-full border border-line bg-white px-3 ${focusRing}`} value={chosen} onChange={(e) => setHashtag(e.target.value)}>
          {(tags.value?.items ?? []).map((h) => (
            <option key={h.hashtag} value={h.hashtag}>#{h.hashtag} — {h.groupLabel}{h.matchesProducts ? '' : ' (tổng hợp)'}</option>
          ))}
        </select>
      </label>
      {error ? <div className="mt-3"><Problem text={error} /></div> : null}
      {mapping.error ? <div className="mt-3"><Problem text={mapping.error} onRetry={mapping.reload} /></div> : null}
      {mapping.value ? (
        mapping.value.candidates.length === 0 ? (
          <p className="mt-3 text-sm text-ash">
            {mapping.value.matchesProducts ? 'Không có sản phẩm ACTIVE nào khớp.' : 'Hashtag tổng hợp: không tự khớp sản phẩm.'}
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="border-b border-ink text-xs uppercase text-ash">
                <tr><th className="py-2 pr-3">Sản phẩm</th><th className="pr-3">Tồn</th><th className="pr-3">Điểm</th><th className="pr-3">Lý do</th><th className="pr-3">Quyết định</th><th /></tr>
              </thead>
              <tbody>
                {mapping.value.candidates.map((c) => (
                  <tr key={c.productId} className="border-b border-line align-top">
                    <td className="py-2 pr-3">{c.productName}</td>
                    <td className="pr-3">{c.stock}</td>
                    <td className="pr-3">{c.score ?? '—'}{c.strength ? <div className="text-xs text-ash">{c.strength}</div> : null}</td>
                    <td className="pr-3 text-xs text-ash">{c.reason}</td>
                    <td className="pr-3 text-xs font-semibold">{c.decision === 'CONFIRMED' ? 'Đã xác nhận' : c.decision === 'REJECTED' ? 'Đã loại' : 'Tự động'}</td>
                    <td className="whitespace-nowrap py-2 text-right text-xs">
                      {c.decision !== 'CONFIRMED' ? <button type="button" className={`mr-2 underline ${focusRing}`} onClick={() => void decide(c.productId, 'CONFIRMED', null)}>Xác nhận</button> : null}
                      {c.decision !== 'REJECTED' ? <button type="button" className={`mr-2 underline ${focusRing}`} onClick={() => void decide(c.productId, 'REJECTED', null)}>Loại</button> : null}
                      {c.decision ? <button type="button" className={`underline ${focusRing}`} onClick={() => void decide(c.productId, null, c.mappingId)}>Bỏ quyết định</button> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : null}
    </Panel>
  )
}

export default AdminTrendAlertsPage
