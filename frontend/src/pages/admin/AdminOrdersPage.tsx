import { useEffect, useState } from 'react'
import {
  AdminApiError,
  formatDateTime,
  getAdminOrder,
  listAdminOrders,
  updateAdminOrderStatus,
  type OrderDetailResponse,
  type OrderStatus,
  type OrderSummaryResponse,
} from '../../api/admin.ts'
import { useAuth } from '../../auth/auth-context.ts'
import { formatVnd } from '../../components/shop/productDisplay.ts'

const orderStatusLabel: Record<OrderStatus, string> = {
  PENDING: 'Chờ xác nhận',
  CONFIRMED: 'Đã xác nhận',
  PROCESSING: 'Đang chuẩn bị',
  SHIPPING: 'Đang giao hàng',
  DELIVERED: 'Đã giao',
  CANCELLED: 'Đã hủy',
  RETURNED: 'Trả hàng',
}

const allowedNextStatuses: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['PROCESSING', 'CANCELLED'],
  PROCESSING: ['SHIPPING', 'CANCELLED'],
  SHIPPING: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
  RETURNED: [],
}

function AdminOrdersPage() {
  const { getAccessToken } = useAuth()
  const [statusFilter, setStatusFilter] = useState<OrderStatus | ''>('')
  const [searchQuery, setSearchQuery] = useState('')
  const [page, setPage] = useState(0)
  const [reloadKey, setReloadKey] = useState(0)

  const [orders, setOrders] = useState<OrderSummaryResponse[]>([])
  const [totalPages, setTotalPages] = useState(0)
  const [totalElements, setTotalElements] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [detail, setDetail] = useState<OrderDetailResponse | null>(null)
  const [updatingOrder, setUpdatingOrder] = useState<string | null>(null)

  useEffect(() => {
    const token = getAccessToken()
    if (!token) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setLoading(true)
      setError(null)
      listAdminOrders(
        token,
        { status: statusFilter, q: searchQuery.trim() || undefined, page, size: 15 },
        controller.signal,
      )
        .then((res) => {
          if (controller.signal.aborted) return
          setOrders(res.content)
          setTotalPages(res.totalPages)
          setTotalElements(res.totalElements)
          setLoading(false)
        })
        .catch((caught: unknown) => {
          if (controller.signal.aborted) return
          setError(caught instanceof AdminApiError ? caught.message : 'Không tải được danh sách đơn hàng.')
          setLoading(false)
        })
    }, 0)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [getAccessToken, statusFilter, searchQuery, page, reloadKey])

  async function openDetail(orderNumber: string) {
    const token = getAccessToken()
    if (!token) return
    setError(null)
    try {
      const res = await getAdminOrder(token, orderNumber)
      setDetail(res)
    } catch (caught) {
      setError(caught instanceof AdminApiError ? caught.message : 'Không tải được chi tiết đơn hàng.')
    }
  }

  async function changeStatus(orderNumber: string, nextStatus: OrderStatus) {
    const token = getAccessToken()
    if (!token) return
    setUpdatingOrder(orderNumber)
    setError(null)
    try {
      const updated = await updateAdminOrderStatus(token, orderNumber, nextStatus)
      if (detail?.orderNumber === orderNumber) {
        setDetail(updated)
      }
      setReloadKey((k) => k + 1)
    } catch (caught) {
      setError(caught instanceof AdminApiError ? caught.message : 'Không cập nhật được trạng thái đơn hàng.')
    } finally {
      setUpdatingOrder(null)
    }
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-line pb-5">
        <h1 className="text-2xl font-semibold tracking-tight text-ink md:text-3xl">Quản lý đơn hàng</h1>
        <p className="mt-1 text-sm text-ash">Tổng cộng {totalElements} đơn hàng. Hệ thống tự động gợi ý các bước chuyển trạng thái hợp lệ.</p>
      </div>

      <div className="flex flex-wrap gap-3">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => {
            setSearchQuery(e.target.value)
            setPage(0)
          }}
          placeholder="Tìm theo mã đơn (ORD-...)..."
          className="h-10 min-w-56 flex-1 border border-line bg-white px-3 text-sm text-ink"
        />
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as OrderStatus | '')
            setPage(0)
          }}
          className="h-10 min-w-44 border border-line bg-white px-3 text-sm text-ink"
        >
          <option value="">Tất cả trạng thái</option>
          {(Object.keys(orderStatusLabel) as OrderStatus[]).map((st) => (
            <option key={st} value={st}>
              {orderStatusLabel[st]}
            </option>
          ))}
        </select>
      </div>

      {error ? (
        <div className="border border-ink bg-sun/40 p-3 text-sm text-ink" role="alert">
          {error}
        </div>
      ) : null}

      {loading ? (
        <p className="text-sm text-ash">Đang tải danh sách đơn hàng...</p>
      ) : orders.length === 0 ? (
        <p className="text-sm text-ash">Không có đơn hàng nào.</p>
      ) : (
        <div className="overflow-x-auto border border-line">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead className="border-b border-line bg-line/40 text-xs font-semibold text-ash uppercase">
              <tr>
                <th className="px-4 py-3">Mã đơn</th>
                <th className="px-4 py-3">Ngày đặt</th>
                <th className="px-4 py-3">SL</th>
                <th className="px-4 py-3">Tổng tiền</th>
                <th className="px-4 py-3">Thanh toán</th>
                <th className="px-4 py-3">Trạng thái</th>
                <th className="px-4 py-3 text-right">Xử lý nhanh</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {orders.map((o) => {
                const nextOptions = allowedNextStatuses[o.status] ?? []
                return (
                  <tr key={o.orderNumber} className="hover:bg-line/20">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-ink">{o.orderNumber}</td>
                    <td className="px-4 py-3 text-xs text-ash">{formatDateTime(o.createdAt)}</td>
                    <td className="px-4 py-3 text-xs text-ink">{o.itemCount}</td>
                    <td className="px-4 py-3 font-semibold text-ink">{formatVnd(o.totalAmount)}</td>
                    <td className="px-4 py-3 text-xs">
                      {o.paymentMethod ? (
                        <div className="flex flex-col gap-0.5">
                          <span className="font-semibold text-ink">
                            {o.paymentMethod === 'VNPAY' ? 'VNPay' : o.paymentMethod === 'COD' ? 'COD' : 'Chuyển khoản QR'}
                          </span>
                          <span
                            className={`inline-block w-fit px-1.5 py-0.5 text-[11px] font-semibold ${
                              o.paymentStatus === 'PAID'
                                ? 'bg-neon text-ink'
                                : o.paymentStatus === 'FAILED' || o.paymentStatus === 'CANCELLED'
                                  ? 'bg-line text-ash'
                                  : 'bg-sun/50 text-ink'
                            }`}
                          >
                            {o.paymentStatus === 'PAID'
                              ? 'Đã thanh toán'
                              : o.paymentStatus === 'FAILED'
                                ? 'Thất bại'
                                : o.paymentStatus === 'CANCELLED'
                                  ? 'Đã hủy'
                                  : 'Chờ thanh toán'}
                          </span>
                        </div>
                      ) : (
                        <span className="text-ash">Chưa tạo</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block px-2 py-0.5 text-xs font-semibold ${
                          o.status === 'DELIVERED'
                            ? 'bg-neon text-ink'
                            : o.status === 'CANCELLED' || o.status === 'RETURNED'
                              ? 'bg-line text-ash'
                              : 'bg-sun/60 text-ink'
                        }`}
                      >
                        {orderStatusLabel[o.status] ?? o.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-1.5">
                        {nextOptions.map((nextSt) => (
                          <button
                            key={nextSt}
                            type="button"
                            disabled={updatingOrder === o.orderNumber}
                            onClick={() => void changeStatus(o.orderNumber, nextSt)}
                            className={`px-2.5 py-1 text-xs font-semibold disabled:opacity-50 ${
                              nextSt === 'CANCELLED'
                                ? 'border border-line text-ash hover:border-ink hover:text-ink'
                                : 'bg-neon text-ink hover:bg-neon/80'
                            }`}
                          >
                            {nextSt === 'CANCELLED' ? 'Hủy đơn' : `-> ${orderStatusLabel[nextSt]}`}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => void openDetail(o.orderNumber)}
                          className="border border-ink bg-white px-2.5 py-1 text-xs font-medium text-ink hover:bg-line"
                        >
                          Chi tiết
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 ? (
        <div className="flex items-center justify-between border-t border-line pt-4 text-sm">
          <span className="text-ash">
            Trang {page + 1} / {totalPages}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="h-9 border border-ink px-3 text-xs font-medium disabled:border-line disabled:text-ash"
            >
              Trước
            </button>
            <button
              type="button"
              disabled={page + 1 >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="h-9 border border-ink px-3 text-xs font-medium disabled:border-line disabled:text-ash"
            >
              Sau
            </button>
          </div>
        </div>
      ) : null}

      {/* Order Detail Modal */}
      {detail ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-4">
          <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto border border-ink bg-white p-6">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <div>
                <p className="text-xs text-ash">Chi tiết đơn hàng</p>
                <h2 className="font-mono text-lg font-bold text-ink">{detail.orderNumber}</h2>
              </div>
              <button
                type="button"
                onClick={() => setDetail(null)}
                className="border border-ink px-3 py-1 text-xs font-semibold text-ink"
              >
                Đóng
              </button>
            </div>

            <div className="mt-4 grid gap-4 border-b border-line pb-4 sm:grid-cols-2 text-sm">
              <div>
                <p className="text-xs font-semibold text-ash uppercase">Thông tin nhận hàng</p>
                {detail.shippingAddress ? (
                  <div className="mt-1 space-y-0.5 text-xs text-ink">
                    <p className="font-semibold">
                      {detail.shippingAddress.recipientName} · {detail.shippingAddress.phoneNumber}
                    </p>
                    <p>
                      {detail.shippingAddress.addressLine}, {detail.shippingAddress.ward},{' '}
                      {detail.shippingAddress.district}, {detail.shippingAddress.province}
                    </p>
                  </div>
                ) : null}
                {detail.customerNote ? <p className="mt-2 text-xs text-ash">Ghi chú: {detail.customerNote}</p> : null}
              </div>
              <div className="space-y-1 text-xs">
                <p className="font-semibold text-ash uppercase">Thanh toán &amp; Trạng thái</p>
                <p>
                  Trạng thái: <span className="font-semibold text-ink">{orderStatusLabel[detail.status]}</span>
                </p>
                <p>Tạm tính: {formatVnd(detail.subtotal)}</p>
                <p>Giảm giá: -{formatVnd(detail.discountAmount)}</p>
                <p>Phí vận chuyển: {formatVnd(detail.shippingFee)}</p>
                <p className="text-sm font-bold text-ink">Tổng cộng: {formatVnd(detail.totalAmount)}</p>
              </div>
            </div>

            <div className="mt-4">
              <p className="text-xs font-semibold text-ash uppercase">Sản phẩm trong đơn</p>
              <ul className="mt-2 divide-y divide-line border border-line">
                {detail.items.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-3 p-3 text-xs">
                    <div>
                      <p className="font-semibold text-ink">{item.productName}</p>
                      <p className="text-ash">
                        SKU: {item.sku} · {item.sizeName ?? '—'} / {item.colorName ?? '—'} · SL: {item.quantity}
                      </p>
                    </div>
                    <span className="font-semibold text-ink">{formatVnd(item.lineTotal)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

export default AdminOrdersPage
