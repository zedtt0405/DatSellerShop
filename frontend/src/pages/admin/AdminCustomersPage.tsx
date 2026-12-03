import { useEffect, useState } from 'react'
import {
  AdminApiError,
  formatDateTime,
  getAdminCustomer,
  hasAdminOnlyRole,
  listAdminCustomers,
  updateCustomerStatus,
  type CustomerDetailResponse,
  type CustomerSummaryResponse,
  type UserStatus,
} from '../../api/admin.ts'
import { useAuth } from '../../auth/auth-context.ts'
import { formatVnd } from '../../components/shop/productDisplay.ts'

const userStatusLabel: Record<UserStatus, string> = {
  ACTIVE: 'Hoạt động',
  INACTIVE: 'Ngừng hoạt động',
  BLOCKED: 'Đã khóa',
}

function AdminCustomersPage() {
  const { getAccessToken, user } = useAuth()
  const isAdmin = hasAdminOnlyRole(user?.roles)

  const [statusFilter, setStatusFilter] = useState<UserStatus | ''>('')
  const [searchQuery, setSearchQuery] = useState('')
  const [page, setPage] = useState(0)
  const [reloadKey, setReloadKey] = useState(0)

  const [customers, setCustomers] = useState<CustomerSummaryResponse[]>([])
  const [totalPages, setTotalPages] = useState(0)
  const [totalElements, setTotalElements] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [detail, setDetail] = useState<CustomerDetailResponse | null>(null)

  useEffect(() => {
    const token = getAccessToken()
    if (!token) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setLoading(true)
      setError(null)
      listAdminCustomers(
        token,
        { status: statusFilter, q: searchQuery.trim() || undefined, page, size: 15 },
        controller.signal,
      )
        .then((res) => {
          if (controller.signal.aborted) return
          setCustomers(res.content)
          setTotalPages(res.totalPages)
          setTotalElements(res.totalElements)
          setLoading(false)
        })
        .catch((caught: unknown) => {
          if (controller.signal.aborted) return
          setError(caught instanceof AdminApiError ? caught.message : 'Không tải được danh sách khách hàng.')
          setLoading(false)
        })
    }, 0)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [getAccessToken, statusFilter, searchQuery, page, reloadKey])

  async function openDetail(customerId: number) {
    const token = getAccessToken()
    if (!token) return
    setError(null)
    try {
      const res = await getAdminCustomer(token, customerId)
      setDetail(res)
    } catch (caught) {
      setError(caught instanceof AdminApiError ? caught.message : 'Không tải được chi tiết khách hàng.')
    }
  }

  async function handleStatusChange(customerId: number, status: UserStatus) {
    const token = getAccessToken()
    if (!token) return
    setError(null)
    try {
      const updated = await updateCustomerStatus(token, customerId, status)
      if (detail?.id === customerId) {
        setDetail(updated)
      }
      setReloadKey((k) => k + 1)
    } catch (caught) {
      setError(caught instanceof AdminApiError ? caught.message : 'Không cập nhật được trạng thái khách hàng.')
    }
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-line pb-5">
        <h1 className="text-2xl font-semibold tracking-tight text-ink md:text-3xl">Quản lý khách hàng</h1>
        <p className="mt-1 text-sm text-ash">Tổng cộng {totalElements} tài khoản khách hàng.</p>
      </div>

      <div className="flex flex-wrap gap-3">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => {
            setSearchQuery(e.target.value)
            setPage(0)
          }}
          placeholder="Tìm theo tên, email, username hoặc SĐT..."
          className="h-10 min-w-56 flex-1 border border-line bg-white px-3 text-sm text-ink"
        />
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as UserStatus | '')
            setPage(0)
          }}
          className="h-10 w-44 border border-line bg-white px-3 text-sm text-ink"
        >
          <option value="">Tất cả trạng thái</option>
          <option value="ACTIVE">Hoạt động</option>
          <option value="INACTIVE">Ngừng hoạt động</option>
          <option value="BLOCKED">Đã khóa</option>
        </select>
      </div>

      {error ? (
        <div className="border border-ink bg-sun/40 p-3 text-sm text-ink" role="alert">
          {error}
        </div>
      ) : null}

      {loading ? (
        <p className="text-sm text-ash">Đang tải danh sách khách hàng...</p>
      ) : customers.length === 0 ? (
        <p className="text-sm text-ash">Không có khách hàng nào.</p>
      ) : (
        <div className="overflow-x-auto border border-line">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead className="border-b border-line bg-line/40 text-xs font-semibold text-ash uppercase">
              <tr>
                <th className="px-4 py-3">Khách hàng</th>
                <th className="px-4 py-3">Liên hệ</th>
                <th className="px-4 py-3">Số đơn</th>
                <th className="px-4 py-3">Tổng chi tiêu</th>
                <th className="px-4 py-3">Trạng thái</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {customers.map((c) => (
                <tr key={c.id} className="hover:bg-line/20">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-ink">{c.fullName}</p>
                    <p className="text-xs text-ash">@{c.username}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-ash">
                    <p>{c.email}</p>
                    <p>{c.phoneNumber ?? '—'}</p>
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold text-ink">{c.orderCount}</td>
                  <td className="px-4 py-3 font-semibold text-ink">{formatVnd(c.totalSpent)}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block px-2 py-0.5 text-xs font-semibold ${
                        c.status === 'ACTIVE' ? 'bg-neon text-ink' : 'bg-sun/60 text-ink'
                      }`}
                    >
                      {userStatusLabel[c.status] ?? c.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex flex-wrap justify-end gap-1.5">
                      {isAdmin ? (
                        c.status === 'ACTIVE' ? (
                          <button
                            type="button"
                            onClick={() => void handleStatusChange(c.id, 'BLOCKED')}
                            className="border border-line px-2.5 py-1 text-xs text-ash hover:border-ink hover:text-ink"
                          >
                            Khóa
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleStatusChange(c.id, 'ACTIVE')}
                            className="bg-neon px-2.5 py-1 text-xs font-semibold text-ink"
                          >
                            Mở khóa
                          </button>
                        )
                      ) : null}
                      <button
                        type="button"
                        onClick={() => void openDetail(c.id)}
                        className="border border-ink bg-white px-2.5 py-1 text-xs font-medium text-ink hover:bg-line"
                      >
                        Chi tiết
                      </button>
                    </div>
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

      {detail ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-4">
          <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto border border-ink bg-white p-6">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <div>
                <h2 className="text-lg font-bold text-ink">{detail.fullName}</h2>
                <p className="text-xs text-ash">
                  @{detail.username} · {detail.email} · Tạo lúc {formatDateTime(detail.createdAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetail(null)}
                className="border border-ink px-3 py-1 text-xs font-semibold text-ink"
              >
                Đóng
              </button>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="border border-line p-3 text-xs">
                <p className="font-semibold text-ash uppercase">Sổ địa chỉ ({detail.addresses.length})</p>
                {detail.addresses.length === 0 ? (
                  <p className="mt-2 text-ash">Chưa có địa chỉ nào.</p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {detail.addresses.map((a) => (
                      <li key={a.id} className="border-t border-line pt-2 first:border-t-0 first:pt-0">
                        <p className="font-semibold text-ink">
                          {a.recipientName} · {a.phoneNumber}{' '}
                          {a.isDefault ? <span className="bg-neon px-1">Mặc định</span> : null}
                        </p>
                        <p className="text-ash">
                          {a.addressLine}, {a.ward}, {a.district}, {a.province}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="border border-line p-3 text-xs">
                <p className="font-semibold text-ash uppercase">5 đơn hàng gần nhất (Tổng {detail.orderCount})</p>
                {detail.latestOrders.length === 0 ? (
                  <p className="mt-2 text-ash">Chưa có đơn hàng nào.</p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {detail.latestOrders.map((o) => (
                      <li key={o.orderNumber} className="flex items-center justify-between border-t border-line pt-2 first:border-t-0 first:pt-0">
                        <div>
                          <p className="font-mono font-semibold text-ink">{o.orderNumber}</p>
                          <p className="text-ash">{formatDateTime(o.createdAt)}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-semibold text-ink">{formatVnd(o.totalAmount)}</p>
                          <p className="text-ash">{o.status}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

export default AdminCustomersPage
