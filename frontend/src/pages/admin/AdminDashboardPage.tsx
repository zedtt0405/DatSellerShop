import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import {
  AdminApiError,
  getBestSellingProducts,
  getDashboardSummary,
  getRevenueChart,
  type BestSellingProductResponse,
  type DashboardSummaryResponse,
  type RevenuePointResponse,
} from '../../api/admin.ts'
import { useAuth } from '../../auth/auth-context.ts'
import { formatVnd } from '../../components/shop/productDisplay.ts'

const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

function isoDateDaysAgo(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() - days)
  return d.toISOString().slice(0, 10)
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10)
}

function AdminDashboardPage() {
  const { getAccessToken } = useAuth()
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  const [summary, setSummary] = useState<DashboardSummaryResponse | null>(null)
  const [chart, setChart] = useState<RevenuePointResponse[]>([])
  const [bestSellers, setBestSellers] = useState<BestSellingProductResponse[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const token = getAccessToken()
    if (!token) {
      return
    }
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setLoading(true)
      setError(null)
      const from = fromDate.trim() || undefined
      const to = toDate.trim() || undefined

      Promise.all([
        getDashboardSummary(token, from, to, controller.signal),
        getRevenueChart(token, from, to, controller.signal),
        getBestSellingProducts(token, { from, to, limit: 8 }, controller.signal),
      ])
        .then(([sumRes, chartRes, bestRes]) => {
          if (controller.signal.aborted) {
            return
          }
          setSummary(sumRes)
          setChart(chartRes)
          setBestSellers(bestRes)
          setLoading(false)
        })
        .catch((caught: unknown) => {
          if (controller.signal.aborted) {
            return
          }
          setError(caught instanceof AdminApiError ? caught.message : 'Không tải được dữ liệu thống kê.')
          setLoading(false)
        })
    }, 0)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [getAccessToken, fromDate, toDate, reloadKey])

  const maxRevenue = Math.max(1, ...chart.map((p) => Number(p.revenue) || 0))
  const visibleChart = chart.slice(-14)

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink md:text-3xl">Tổng quan kinh doanh</h1>
          <p className="mt-1 text-sm text-ash">Theo dõi doanh thu, đơn hàng, khách hàng và sản phẩm bán chạy.</p>
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <div className="flex flex-col gap-1">
            <label htmlFor="dash-from" className="text-xs text-ash">
              Từ ngày
            </label>
            <input
              id="dash-from"
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className={`h-9 border border-line bg-white px-2.5 text-xs text-ink ${focusRing}`}
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="dash-to" className="text-xs text-ash">
              Đến ngày
            </label>
            <input
              id="dash-to"
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className={`h-9 border border-line bg-white px-2.5 text-xs text-ink ${focusRing}`}
            />
          </div>
          <button
            type="button"
            onClick={() => {
              setFromDate(isoDateDaysAgo(6))
              setToDate(todayIso())
            }}
            className={`h-9 border border-line px-3 text-xs font-medium text-ink hover:border-ink ${focusRing}`}
          >
            7 ngày
          </button>
          <button
            type="button"
            onClick={() => {
              setFromDate(isoDateDaysAgo(29))
              setToDate(todayIso())
            }}
            className={`h-9 border border-line px-3 text-xs font-medium text-ink hover:border-ink ${focusRing}`}
          >
            30 ngày
          </button>
          <button
            type="button"
            onClick={() => {
              setFromDate('')
              setToDate('')
            }}
            className={`h-9 border border-ink bg-white px-3 text-xs font-semibold text-ink hover:bg-neon ${focusRing}`}
          >
            Tất cả
          </button>
        </div>
      </div>

      {error ? (
        <div className="flex flex-wrap items-center gap-3 border border-ink bg-sun/40 p-4 text-sm text-ink" role="alert">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setReloadKey((k) => k + 1)}
            className="border border-ink bg-white px-3 py-1 text-xs font-semibold"
          >
            Thử lại
          </button>
        </div>
      ) : null}

      {loading && !summary ? (
        <p className="text-sm text-ash">Đang tải số liệu...</p>
      ) : summary ? (
        <>
          {/* 6 KPI Cards */}
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
            <KpiCard label="Doanh thu" value={formatVnd(summary.revenue)} highlight />
            <KpiCard label="Tổng đơn hàng" value={String(summary.orderCount)} />
            <KpiCard label="Chờ xác nhận" value={String(summary.pendingOrderCount)} />
            <KpiCard label="Đã giao thành công" value={String(summary.deliveredOrderCount)} />
            <KpiCard label="Khách hàng" value={String(summary.customerCount)} />
            <KpiCard label="Sản phẩm" value={String(summary.productCount)} />
          </div>

          <div className="grid gap-6 lg:grid-cols-5">
            {/* Revenue Chart */}
            <div className="border border-line p-5 lg:col-span-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-ink">Biểu đồ doanh thu theo ngày</h2>
                <span className="text-xs text-ash">{visibleChart.length} ngày gần nhất</span>
              </div>

              {visibleChart.length === 0 ? (
                <p className="mt-6 text-sm text-ash">Chưa có dữ liệu doanh thu trong khoảng thời gian này.</p>
              ) : (
                <div className="mt-6 overflow-x-auto pb-1">
                  <div className="flex h-56 min-w-[460px] items-end gap-2 border-b border-line pb-2">
                    {visibleChart.map((point) => {
                      const rev = Number(point.revenue) || 0
                      const heightPct = Math.max(4, Math.round((rev / maxRevenue) * 100))
                      const shortDate = point.date.slice(5)
                      return (
                        <div
                          key={point.date}
                          className="group relative flex h-full flex-1 flex-col items-center justify-end"
                          title={`${point.date}: ${formatVnd(rev)} (${point.orderCount} đơn)`}
                        >
                          <div className="pointer-events-none absolute -top-7 z-10 hidden whitespace-nowrap bg-ink px-2 py-1 text-[10px] font-medium text-white group-hover:block">
                            {formatVnd(rev)} ({point.orderCount} đơn)
                          </div>
                          <div
                            className={`w-full transition-all ${rev > 0 ? 'bg-neon group-hover:bg-ink' : 'bg-line/70'}`}
                            style={{ height: `${rev > 0 ? heightPct : 3}%` }}
                          />
                          <span className="mt-1.5 text-[10px] text-ash">{shortDate}</span>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Best Sellers */}
            <div className="border border-line p-5 lg:col-span-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-ink">Top sản phẩm bán chạy</h2>
                <Link to="/admin/products" className="text-xs font-semibold text-ink underline">
                  Quản lý SP
                </Link>
              </div>

              {bestSellers.length === 0 ? (
                <p className="mt-6 text-sm text-ash">Chưa có sản phẩm bán ra.</p>
              ) : (
                <ul className="mt-4 divide-y divide-line">
                  {bestSellers.map((item, idx) => (
                    <li key={item.productId} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-ink">
                          <span className="mr-1.5 text-xs text-ash">#{idx + 1}</span>
                          {item.productName}
                        </p>
                        <p className="text-xs text-ash">Đã bán: {item.quantitySold}</p>
                      </div>
                      <span className="shrink-0 text-xs font-semibold text-ink">{formatVnd(item.revenue)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </>
      ) : null}
    </div>
  )
}

function KpiCard({ label, value, highlight = false }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className={`border p-4 ${highlight ? 'border-ink bg-neon/25' : 'border-line bg-white'}`}>
      <p className="text-xs font-medium text-ash">{label}</p>
      <p className="mt-2 truncate text-lg font-bold text-ink md:text-xl">{value}</p>
    </div>
  )
}

export default AdminDashboardPage
