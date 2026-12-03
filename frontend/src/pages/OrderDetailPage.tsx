import { useEffect, useState } from 'react'
import { formatAddress } from '../api/account.ts'
import AccountShell from '../components/account/AccountShell.tsx'
import { Link, useNavigate, useParams } from 'react-router'
import { hasCustomerRole } from '../api/cart.ts'
import {
  CheckoutApiError,
  cancelOrder,
  checkoutErrorMessage,
  getOrder,
  getPayment,
  type OrderDetail,
  type PaymentDetail,
} from '../api/checkout.ts'
import { useAuth } from '../auth/auth-context.ts'
import { formatVnd } from '../components/shop/productDisplay.ts'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

const ORDER_STATUS: Record<string, string> = {
  PENDING: 'Chờ xử lý',
  CONFIRMED: 'Đã xác nhận',
  PROCESSING: 'Đang xử lý',
  SHIPPING: 'Đang giao',
  DELIVERED: 'Đã giao',
  CANCELLED: 'Đã hủy',
  RETURNED: 'Đã trả',
}

const PAYMENT_STATUS: Record<string, string> = {
  PENDING: 'Chờ thanh toán',
  PAID: 'Đã thanh toán',
  FAILED: 'Thanh toán thất bại',
  CANCELLED: 'Đã hủy thanh toán',
}

const PAYMENT_METHOD: Record<string, string> = {
  COD: 'COD — Thanh toán khi nhận hàng',
  VNPAY: 'VNPay — Thanh toán trực tuyến',
}

// Mirrors OrderController#cancelMine: PENDING/CONFIRMED only, and a PAID payment blocks cancel (409).
function canCancel(status: string, payment: PaymentDetail | null): boolean {
  return (status === 'PENDING' || status === 'CONFIRMED') && payment?.status !== 'PAID'
}

function formatDateTime(value: string): string {
  return value.replace('T', ' ').slice(0, 16)
}

function OrderDetailPage() {
  const { user, isInitializing } = useAuth()
  const navigate = useNavigate()
  const { orderNumber } = useParams()
  const decoded = orderNumber ? decodeURIComponent(orderNumber) : ''

  useEffect(() => {
    if (isInitializing || user) {
      return
    }
    const timer = window.setTimeout(() => {
      if (window.location.pathname.startsWith('/orders/')) {
        navigate('/login', { replace: true, state: { from: `/orders/${encodeURIComponent(decoded)}` } })
      }
    }, 0)
    return () => window.clearTimeout(timer)
  }, [decoded, isInitializing, user, navigate])

  if (isInitializing) {
    return (
      <section className="mx-auto max-w-5xl px-4 py-12 md:px-6">
        <p className="text-sm text-ash">Đang kiểm tra phiên...</p>
      </section>
    )
  }

  if (!user) {
    return (
      <section className="mx-auto max-w-5xl px-4 py-12 md:px-6">
        <p className="text-sm text-ash">Đang chuyển đến đăng nhập...</p>
      </section>
    )
  }

  if (!hasCustomerRole(user.roles)) {
    return (
      <section className="mx-auto max-w-5xl px-4 py-12 md:px-6 md:py-16">
        <h1 className="text-3xl font-semibold tracking-tight text-ink">Chi tiết đơn</h1>
        <p className="mt-4 max-w-xl text-base leading-7 text-ash">
          Đơn hàng dành cho tài khoản khách hàng. Phiên {user.fullName} vẫn được giữ.
        </p>
      </section>
    )
  }

  if (!decoded) {
    return null
  }

  return <OrderDetailView key={`${user.id}:${decoded}`} orderNumber={decoded} />
}

function OrderDetailView({ orderNumber }: { orderNumber: string }) {
  const { getAccessToken, expireSession } = useAuth()
  const [order, setOrder] = useState<OrderDetail | null>(null)
  const [payment, setPayment] = useState<PaymentDetail | null>(null)
  const [paymentNote, setPaymentNote] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [confirming, setConfirming] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [reloadTick, setReloadTick] = useState(0)

  useEffect(() => {
    const token = getAccessToken()
    if (!token) {
      return
    }
    const controller = new AbortController()
    let active = true
    void getOrder(token, orderNumber, controller.signal)
      .then(async (next) => {
        if (!active || getAccessToken() !== token) {
          return
        }
        setOrder(next)
        setError(null)
        try {
          const existing = await getPayment(token, orderNumber, controller.signal)
          if (!active || getAccessToken() !== token) {
            return
          }
          setPayment(existing)
          setPaymentNote(existing ? null : 'Chưa có thanh toán.')
        } catch (caught) {
          if (!active || isAbort(caught)) {
            return
          }
          if (caught instanceof CheckoutApiError && caught.status === 401 && getAccessToken() === token) {
            expireSession(token)
          }
          setPayment(null)
          setPaymentNote(checkoutErrorMessage(caught, 'Không tải được thanh toán.'))
        }
      })
      .catch((caught: unknown) => {
        if (!active || isAbort(caught)) {
          return
        }
        if (caught instanceof CheckoutApiError && caught.status === 401 && getAccessToken() === token) {
          expireSession(token)
        }
        setOrder(null)
        setError(checkoutErrorMessage(caught, 'Không tải được đơn hàng.'))
      })
      .finally(() => {
        if (active) {
          setLoading(false)
        }
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [expireSession, getAccessToken, orderNumber, reloadTick])

  async function cancel() {
    const token = getAccessToken()
    if (!token || cancelling) {
      return
    }
    setCancelling(true)
    setNotice(null)
    try {
      const next = await cancelOrder(token, orderNumber)
      if (getAccessToken() !== token) {
        return
      }
      setOrder(next)
      setConfirming(false)
      setNotice(next.status === 'CANCELLED' ? 'Đơn đã được hủy theo phản hồi của máy chủ.' : null)
      // Cancelling also moves a PENDING payment to CANCELLED server-side; refetch order + payment.
      setReloadTick((current) => current + 1)
    } catch (caught) {
      if (caught instanceof CheckoutApiError && caught.status === 401) {
        if (getAccessToken() === token) {
          expireSession(token)
        }
        return
      }
      setConfirming(false)
      setNotice(checkoutErrorMessage(caught, 'Không hủy được đơn hàng.'))
      if (caught instanceof CheckoutApiError && (caught.status === 400 || caught.status === 409)) {
        // Status or payment may have changed since this page loaded; resync from the server.
        setReloadTick((current) => current + 1)
      }
    } finally {
      setCancelling(false)
    }
  }

  return (
    <AccountShell
      activeTab="orders"
      title={`Đơn hàng #${orderNumber}`}
      action={
        <Link
          to="/orders"
          className={`inline-flex min-h-10 items-center border border-ink bg-white px-4 text-xs font-semibold text-ink hover:bg-neutral-100 ${focusRing}`}
        >
          ← Danh sách đơn hàng
        </Link>
      }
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
      {loading && !order ? (
        <div className="border border-line bg-white p-8 text-center">
          <p className="text-sm text-ash">Đang tải đơn hàng...</p>
        </div>
      ) : null}
      {order ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
          <div className="space-y-6">
            <div className="border border-line bg-neutral-50/70 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="break-all text-base font-bold text-ink">#{order.orderNumber}</p>
                  <p className="mt-1 text-xs text-ash">Đặt lúc {formatDateTime(order.createdAt)}</p>
                </div>
                <span className="inline-flex items-center bg-sun px-3 py-1 text-xs font-semibold text-ink">
                  {ORDER_STATUS[order.status] ?? order.status}
                </span>
              </div>
            </div>

            <div className="border border-line bg-white p-5">
              <h2 className="border-b border-line pb-3 text-sm font-semibold uppercase tracking-wide text-ash">
                Sản phẩm đã đặt ({order.items.length})
              </h2>
              <ul className="divide-y divide-line">
                {order.items.map((item) => (
                  <li key={item.id} className="flex flex-wrap items-start justify-between gap-3 py-4">
                    <div className="min-w-0 flex-1">
                      <Link
                        to={`/shop/${encodeURIComponent(item.productSlug)}`}
                        className={`text-sm font-semibold text-ink hover:underline ${focusRing}`}
                      >
                        {item.productName}
                      </Link>
                      <p className="mt-1 text-xs text-ash">
                        {[item.colorName, item.sizeName, item.sku].filter(Boolean).join(' · ')}
                      </p>
                      <p className="mt-1 text-xs text-ink">
                        {item.quantity} × {formatVnd(item.unitPrice)}
                      </p>
                    </div>
                    <p className="text-sm font-bold text-ink">{formatVnd(item.lineTotal)}</p>
                  </li>
                ))}
              </ul>
            </div>

            <div className="border border-line bg-white p-5">
              <h2 className="border-b border-line pb-3 text-sm font-semibold uppercase tracking-wide text-ash">
                Địa chỉ giao hàng
              </h2>
              <p className="mt-3 text-sm font-semibold text-ink">
                {order.shippingAddress.recipientName} · {order.shippingAddress.recipientPhone}
              </p>
              <p className="mt-1 text-sm text-ash">{formatAddress(order.shippingAddress)}</p>
              {order.customerNote ? (
                <p className="mt-3 border-t border-line pt-3 text-sm text-ink">
                  <span className="font-semibold">Ghi chú: </span>
                  {order.customerNote}
                </p>
              ) : null}
            </div>
          </div>

          <aside className="border border-ink bg-white p-5 lg:sticky lg:top-6">
            <h2 className="border-b border-line pb-3 text-base font-semibold text-ink">Thanh toán</h2>
            <div className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between text-ash">
                <span>Tạm tính</span>
                <span className="text-ink">{formatVnd(order.subtotal)}</span>
              </div>
              <div className="flex justify-between text-ash">
                <span>Giảm giá</span>
                <span className="text-ink">−{formatVnd(order.discountAmount)}</span>
              </div>
              {order.voucher ? (
                <p className="text-xs text-ash">
                  Voucher {order.voucher.code} (−{formatVnd(order.voucher.discountAmount)})
                </p>
              ) : null}
              <div className="flex justify-between text-ash">
                <span>Phí vận chuyển</span>
                <span className="text-ink">{formatVnd(order.shippingFee)}</span>
              </div>
              <div className="flex justify-between border-t border-line pt-2.5 text-base font-bold text-ink">
                <span>Tổng cộng</span>
                <span>{formatVnd(order.totalAmount)}</span>
              </div>
            </div>

            {payment ? (
              <div className="mt-4 space-y-1.5 border-t border-line pt-4 text-sm">
                <p className="text-ink">
                  Phương thức: <span className="font-semibold">{PAYMENT_METHOD[payment.method] ?? payment.method}</span>
                </p>
                <p className="text-ink">
                  Trạng thái: <span className="font-semibold">{PAYMENT_STATUS[payment.status] ?? payment.status}</span>
                </p>
                <p className="text-ink">
                  Số tiền: <span className="font-semibold">{formatVnd(payment.amount)}</span>
                </p>
                <p className="break-all text-xs text-ash">Mã giao dịch: {payment.paymentReference}</p>
                {payment.paidAt ? <p className="text-xs text-ash">Thanh toán lúc: {formatDateTime(payment.paidAt)}</p> : null}
                {payment.method === 'VNPAY' && payment.status === 'PENDING' && payment.qrContent ? (
                  <a
                    href={payment.qrContent}
                    className={`mt-3 inline-flex min-h-11 w-full items-center justify-center bg-neon px-4 text-sm font-semibold text-ink hover:bg-neon/80 ${focusRing}`}
                  >
                    Thanh toán qua VNPay
                  </a>
                ) : null}
              </div>
            ) : null}

            {payment?.status === 'PAID' && canCancel(order.status, null) ? (
              <p className="mt-4 text-xs text-ash">Đơn đã thanh toán không tự hủy được. Liên hệ cửa hàng để hoàn tiền.</p>
            ) : null}
            {paymentNote ? <p className="mt-4 text-xs text-ash">{paymentNote}</p> : null}
            {notice ? (
              <p className="mt-4 border border-ink bg-neon/20 px-3 py-2 text-xs font-medium text-ink" role="status">
                {notice}
              </p>
            ) : null}
            {canCancel(order.status, payment) ? (
              confirming ? (
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={`inline-flex min-h-10 items-center bg-ink px-4 text-xs font-semibold text-white disabled:bg-line ${focusRing}`}
                    disabled={cancelling}
                    onClick={() => void cancel()}
                  >
                    {cancelling ? 'Đang hủy...' : 'Xác nhận hủy'}
                  </button>
                  <button
                    type="button"
                    className={`inline-flex min-h-10 items-center border border-ink px-4 text-xs font-semibold text-ink ${focusRing}`}
                    disabled={cancelling}
                    onClick={() => setConfirming(false)}
                  >
                    Giữ đơn
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className={`mt-4 inline-flex min-h-10 w-full items-center justify-center border border-ink px-4 text-xs font-semibold text-ink hover:bg-neutral-100 ${focusRing}`}
                  onClick={() => setConfirming(true)}
                >
                  Hủy đơn hàng
                </button>
              )
            ) : null}
          </aside>
        </div>
      ) : null}
    </AccountShell>
  )
}

function isAbort(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError'
}

export default OrderDetailPage
