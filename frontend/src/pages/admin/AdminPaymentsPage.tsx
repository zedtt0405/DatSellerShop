import { useEffect, useState } from 'react'
import {
  AdminApiError,
  formatDateTime,
  listAdminPayments,
  updateAdminPaymentStatus,
  type PaymentMethod,
  type PaymentResponse,
  type PaymentStatus,
} from '../../api/admin.ts'
import { useAuth } from '../../auth/auth-context.ts'
import { formatVnd } from '../../components/shop/productDisplay.ts'

const paymentStatusLabel: Record<PaymentStatus, string> = {
  PENDING: 'Chờ thanh toán',
  PAID: 'Đã thanh toán',
  FAILED: 'Thất bại',
  CANCELLED: 'Đã hủy',
}

function AdminPaymentsPage() {
  const { getAccessToken } = useAuth()
  const [statusFilter, setStatusFilter] = useState<PaymentStatus | ''>('')
  const [methodFilter, setMethodFilter] = useState<PaymentMethod | ''>('')
  const [searchQuery, setSearchQuery] = useState('')
  const [page, setPage] = useState(0)
  const [reloadKey, setReloadKey] = useState(0)

  const [payments, setPayments] = useState<PaymentResponse[]>([])
  const [totalPages, setTotalPages] = useState(0)
  const [totalElements, setTotalElements] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [updatingRef, setUpdatingRef] = useState<string | null>(null)

  useEffect(() => {
    const token = getAccessToken()
    if (!token) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setLoading(true)
      setError(null)
      listAdminPayments(
        token,
        { status: statusFilter, method: methodFilter, q: searchQuery.trim() || undefined, page, size: 15 },
        controller.signal,
      )
        .then((res) => {
          if (controller.signal.aborted) return
          setPayments(res.content)
          setTotalPages(res.totalPages)
          setTotalElements(res.totalElements)
          setLoading(false)
        })
        .catch((caught: unknown) => {
          if (controller.signal.aborted) return
          setError(caught instanceof AdminApiError ? caught.message : 'Không tải được danh sách thanh toán.')
          setLoading(false)
        })
    }, 0)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [getAccessToken, statusFilter, methodFilter, searchQuery, page, reloadKey])

  async function handleUpdateStatus(paymentReference: string, status: 'PAID' | 'FAILED') {
    const token = getAccessToken()
    if (!token) return
    setUpdatingRef(paymentReference)
    setError(null)
    try {
      await updateAdminPaymentStatus(token, paymentReference, status)
      setReloadKey((k) => k + 1)
    } catch (caught) {
      setError(caught instanceof AdminApiError ? caught.message : 'Không cập nhật được trạng thái thanh toán.')
    } finally {
      setUpdatingRef(null)
    }
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-line pb-5">
        <h1 className="text-2xl font-semibold tracking-tight text-ink md:text-3xl">Quản lý thanh toán</h1>
        <p className="mt-1 text-sm text-ash">Tổng cộng {totalElements} giao dịch thanh toán.</p>
      </div>

      <div className="flex flex-wrap gap-3">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => {
            setSearchQuery(e.target.value)
            setPage(0)
          }}
          placeholder="Tìm theo mã giao dịch hoặc mã đơn..."
          className="h-10 min-w-56 flex-1 border border-line bg-white px-3 text-sm text-ink"
        />
        <select
          value={methodFilter}
          onChange={(e) => {
            setMethodFilter(e.target.value as PaymentMethod | '')
            setPage(0)
          }}
          className="h-10 w-40 border border-line bg-white px-3 text-sm text-ink"
        >
          <option value="">Tất cả PTTT</option>
          <option value="COD">COD</option>
          <option value="VNPAY">VNPay</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as PaymentStatus | '')
            setPage(0)
          }}
          className="h-10 w-44 border border-line bg-white px-3 text-sm text-ink"
        >
          <option value="">Tất cả trạng thái</option>
          <option value="PENDING">Chờ thanh toán</option>
          <option value="PAID">Đã thanh toán</option>
          <option value="FAILED">Thất bại</option>
          <option value="CANCELLED">Đã hủy</option>
        </select>
      </div>

      {error ? (
        <div className="border border-ink bg-sun/40 p-3 text-sm text-ink" role="alert">
          {error}
        </div>
      ) : null}

      {loading ? (
        <p className="text-sm text-ash">Đang tải danh sách giao dịch...</p>
      ) : payments.length === 0 ? (
        <p className="text-sm text-ash">Không có giao dịch nào.</p>
      ) : (
        <div className="overflow-x-auto border border-line">
          <table className="w-full min-w-[720px] border-collapse text-left text-sm">
            <thead className="border-b border-line bg-line/40 text-xs font-semibold text-ash uppercase">
              <tr>
                <th className="px-4 py-3">Mã giao dịch</th>
                <th className="px-4 py-3">Mã đơn</th>
                <th className="px-4 py-3">Phương thức</th>
                <th className="px-4 py-3">Số tiền</th>
                <th className="px-4 py-3">Trạng thái</th>
                <th className="px-4 py-3">Thời gian thu</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {payments.map((p) => (
                <tr key={p.paymentReference} className="hover:bg-line/20">
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-ink">{p.paymentReference}</td>
                  <td className="px-4 py-3 font-mono text-xs text-ink">{p.orderNumber}</td>
                  <td className="px-4 py-3 text-xs">{p.method === 'VNPAY' ? 'VNPay' : 'COD'}</td>
                  <td className="px-4 py-3 font-semibold text-ink">{formatVnd(p.amount)}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block px-2 py-0.5 text-xs font-semibold ${
                        p.status === 'PAID'
                          ? 'bg-neon text-ink'
                          : p.status === 'PENDING'
                            ? 'bg-sun/60 text-ink'
                            : 'bg-line text-ash'
                      }`}
                    >
                      {paymentStatusLabel[p.status] ?? p.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-ash">{formatDateTime(p.paidAt)}</td>
                  <td className="px-4 py-3 text-right">
                    {p.status === 'PENDING' ? (
                      <div className="inline-flex gap-1.5">
                        <button
                          type="button"
                          disabled={updatingRef === p.paymentReference}
                          onClick={() => void handleUpdateStatus(p.paymentReference, 'PAID')}
                          className="bg-neon px-2.5 py-1 text-xs font-semibold text-ink hover:bg-neon/80 disabled:opacity-50"
                        >
                          Xác nhận đã thu
                        </button>
                        <button
                          type="button"
                          disabled={updatingRef === p.paymentReference}
                          onClick={() => void handleUpdateStatus(p.paymentReference, 'FAILED')}
                          className="border border-line px-2.5 py-1 text-xs text-ash hover:border-ink hover:text-ink disabled:opacity-50"
                        >
                          Thất bại
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs text-ash">—</span>
                    )}
                  </td>
                </tr>
              ))}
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
    </div>
  )
}

export default AdminPaymentsPage
