import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { hasCustomerRole } from '../api/cart.ts'
import {
  CheckoutApiError,
  checkoutErrorMessage,
  listOrders,
  type OrdersPage as OrdersPageData,
} from '../api/checkout.ts'
import { useAuth } from '../auth/auth-context.ts'
import AccountShell from '../components/account/AccountShell.tsx'
import { formatVnd } from '../components/shop/productDisplay.ts'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'
const PAGE_SIZE = 10

const ORDER_STATUS: Record<string, string> = {
  PENDING: 'Chờ xử lý',
  CONFIRMED: 'Đã xác nhận',
  PROCESSING: 'Đang xử lý',
  SHIPPING: 'Đang giao',
  DELIVERED: 'Đã giao',
  CANCELLED: 'Đã hủy',
  RETURNED: 'Đã trả',
}

function statusBadgeClass(status: string): string {
  if (status === 'DELIVERED') {
    return 'bg-neon text-ink'
  }
  if (status === 'CANCELLED' || status === 'RETURNED') {
    return 'bg-sun text-ink'
  }
  return 'border border-ink bg-white text-ink'
}

function OrdersPage() {
  const { user, isInitializing } = useAuth()
  const navigate = useNavigate()

  useEffect(() => {
    if (isInitializing || user) {
      return
    }
    const timer = window.setTimeout(() => {
      if (window.location.pathname === '/orders') {
        navigate('/login', { replace: true, state: { from: '/orders' } })
      }
    }, 0)
    return () => window.clearTimeout(timer)
  }, [isInitializing, user, navigate])

  if (isInitializing) {
    return (
      <section className="mx-auto max-w-6xl px-4 py-12 md:px-6">
        <div className="border border-line p-8 text-center">
          <p className="text-sm text-ash">Đang kiểm tra phiên...</p>
        </div>
      </section>
    )
  }

  if (!user) {
    return (
      <section className="mx-auto max-w-6xl px-4 py-12 md:px-6">
        <div className="border border-line p-8 text-center">
          <p className="text-sm text-ash">Đang chuyển đến đăng nhập...</p>
        </div>
      </section>
    )
  }

  if (!hasCustomerRole(user.roles)) {
    return (
      <AccountShell activeTab="orders" title="Đơn hàng của tôi">
        <div className="border border-line bg-neutral-50/70 p-6">
          <p className="text-sm leading-6 text-ash">
            Danh sách đơn hàng dành cho tài khoản khách hàng. Phiên đăng nhập của {user.fullName} vẫn được giữ nguyên.
          </p>
        </div>
      </AccountShell>
    )
  }

  return <OrderList key={user.id} />
}

function OrderList() {
  const { getAccessToken, expireSession } = useAuth()
  const [pageIndex, setPageIndex] = useState(0)
  const [reloadTick, setReloadTick] = useState(0)
  const [data, setData] = useState<OrdersPageData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const requestSeq = useRef(0)

  useEffect(() => {
    const token = getAccessToken()
    if (!token) {
      return
    }
    const seq = ++requestSeq.current
    const controller = new AbortController()
    void listOrders(token, pageIndex, PAGE_SIZE, controller.signal)
      .then((next) => {
        if (seq !== requestSeq.current || getAccessToken() !== token) {
          return
        }
        setData(next)
        setError(null)
      })
      .catch((caught: unknown) => {
        if (seq !== requestSeq.current || isAbort(caught)) {
          return
        }
        if (caught instanceof CheckoutApiError && caught.status === 401 && getAccessToken() === token) {
          expireSession(token)
        }
        setError(checkoutErrorMessage(caught, 'Không tải được đơn hàng.'))
      })
      .finally(() => {
        if (seq === requestSeq.current) {
          setLoading(false)
        }
      })
    return () => controller.abort()
  }, [expireSession, getAccessToken, pageIndex, reloadTick])

  return (
    <AccountShell
      activeTab="orders"
      title="Đơn hàng của tôi"
    >
      {error ? (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border border-ink bg-sun/30 p-4" role="alert">
          <p className="text-sm text-ink">{error}</p>
          <button
            type="button"
            className={`inline-flex min-h-10 items-center bg-neon px-4 text-xs font-semibold text-ink hover:bg-neon/80 ${focusRing}`}
            onClick={() => {
              setLoading(true)
              setReloadTick((current) => current + 1)
            }}
          >
            Thử lại
          </button>
        </div>
      ) : null}

      {loading && !data ? (
        <div className="border border-line bg-white p-8 text-center">
          <p className="text-sm text-ash">Đang tải danh sách đơn hàng...</p>
        </div>
      ) : null}

      {data && data.content.length === 0 ? (
        <div className="border border-dashed border-line bg-neutral-50/50 p-8 text-center md:p-12">
          <p className="text-base font-semibold text-ink">Bạn chưa có đơn hàng nào</p>
          <p className="mt-1.5 text-sm text-ash">Hãy khám phá các sản phẩm mới nhất của cửa hàng.</p>
          <Link
            to="/shop"
            className={`mt-5 inline-flex min-h-11 items-center bg-neon px-6 text-sm font-semibold text-ink hover:bg-neon/80 ${focusRing}`}
          >
            Mua sắm ngay
          </Link>
        </div>
      ) : null}

      {data && data.content.length > 0 ? (
        <ul className="space-y-4">
          {data.content.map((order) => (
            <li
              key={order.orderNumber}
              className="border border-line bg-white p-5 transition-colors hover:border-ink"
            >
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-3.5">
                <div>
                  <Link
                    to={`/orders/${encodeURIComponent(order.orderNumber)}`}
                    className={`text-base font-bold text-ink hover:underline ${focusRing}`}
                  >
                    #{order.orderNumber}
                  </Link>
                  <p className="mt-1 text-xs text-ash">
                    Ngày đặt: {order.createdAt.replace('T', ' ').slice(0, 16)} · {order.itemCount} sản phẩm
                  </p>
                </div>

                <span className={`inline-flex px-2.5 py-1 text-xs font-semibold ${statusBadgeClass(order.status)}`}>
                  {ORDER_STATUS[order.status] ?? order.status}
                </span>
              </div>

              <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-xs text-ash">Tổng thanh toán: </span>
                  <span className="text-base font-bold text-ink">{formatVnd(order.totalAmount)}</span>
                </div>
                <Link
                  to={`/orders/${encodeURIComponent(order.orderNumber)}`}
                  className={`inline-flex min-h-10 items-center border border-ink px-4 text-xs font-semibold text-ink hover:bg-neon ${focusRing}`}
                >
                  Xem chi tiết →
                </Link>
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      {data && data.totalPages > 1 ? (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <p className="text-xs text-ash">
            Trang {data.page + 1} / {data.totalPages}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              className={`inline-flex min-h-10 items-center border border-ink px-4 text-xs font-semibold text-ink hover:bg-neutral-100 disabled:border-line disabled:text-ash ${focusRing}`}
              disabled={data.first || loading}
              onClick={() => {
                setLoading(true)
                setPageIndex((current) => Math.max(0, current - 1))
              }}
            >
              Trang trước
            </button>
            <button
              type="button"
              className={`inline-flex min-h-10 items-center border border-ink px-4 text-xs font-semibold text-ink hover:bg-neutral-100 disabled:border-line disabled:text-ash ${focusRing}`}
              disabled={data.last || loading}
              onClick={() => {
                setLoading(true)
                setPageIndex((current) => current + 1)
              }}
            >
              Trang sau
            </button>
          </div>
        </div>
      ) : null}
    </AccountShell>
  )
}

function isAbort(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError'
}

export default OrdersPage
