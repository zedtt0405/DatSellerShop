import { useEffect, useState, type FormEvent } from 'react'
import {
  AdminApiError,
  createAdminVoucher,
  formatDateTime,
  hasAdminOnlyRole,
  listAdminVouchers,
  updateAdminVoucher,
  type VoucherResponse,
  type VoucherType,
} from '../../api/admin.ts'
import { useAuth } from '../../auth/auth-context.ts'
import { formatVnd } from '../../components/shop/productDisplay.ts'

function toLocalDatetimeInput(iso?: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function AdminVouchersPage() {
  const { getAccessToken, user } = useAuth()
  const isAdmin = hasAdminOnlyRole(user?.roles)

  const [activeFilter, setActiveFilter] = useState<'' | 'true' | 'false'>('')
  const [typeFilter, setTypeFilter] = useState<VoucherType | ''>('')
  const [searchQuery, setSearchQuery] = useState('')
  const [page, setPage] = useState(0)
  const [reloadKey, setReloadKey] = useState(0)

  const [vouchers, setVouchers] = useState<VoucherResponse[]>([])
  const [totalPages, setTotalPages] = useState(0)
  const [totalElements, setTotalElements] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<VoucherResponse | null>(null)
  const [code, setCode] = useState('')
  const [type, setType] = useState<VoucherType>('PERCENT')
  const [discountValue, setDiscountValue] = useState('10')
  const [minOrderAmount, setMinOrderAmount] = useState('')
  const [maxDiscountAmount, setMaxDiscountAmount] = useState('')
  const [usageLimit, setUsageLimit] = useState('')
  const [startAt, setStartAt] = useState('')
  const [endAt, setEndAt] = useState('')
  const [active, setActive] = useState(true)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  useEffect(() => {
    const token = getAccessToken()
    if (!token || !isAdmin) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setLoading(true)
      setError(null)
      listAdminVouchers(
        token,
        {
          active: activeFilter === '' ? '' : activeFilter === 'true',
          type: typeFilter,
          q: searchQuery.trim() || undefined,
          page,
          size: 15,
        },
        controller.signal,
      )
        .then((res) => {
          if (controller.signal.aborted) return
          setVouchers(res.content)
          setTotalPages(res.totalPages)
          setTotalElements(res.totalElements)
          setLoading(false)
        })
        .catch((caught: unknown) => {
          if (controller.signal.aborted) return
          setError(caught instanceof AdminApiError ? caught.message : 'Không tải được danh sách mã giảm giá.')
          setLoading(false)
        })
    }, 0)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [getAccessToken, isAdmin, activeFilter, typeFilter, searchQuery, page, reloadKey])

  if (!isAdmin) {
    return (
      <div className="border border-ink bg-sun/40 p-4 text-sm text-ink">
        Chỉ tài khoản Quản trị viên mới được phép quản lý mã giảm giá.
      </div>
    )
  }

  function openCreate() {
    const now = new Date()
    const nextMonth = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000)
    setEditing(null)
    setCode('')
    setType('PERCENT')
    setDiscountValue('10')
    setMinOrderAmount('300000')
    setMaxDiscountAmount('100000')
    setUsageLimit('100')
    setStartAt(toLocalDatetimeInput(now.toISOString()))
    setEndAt(toLocalDatetimeInput(nextMonth.toISOString()))
    setActive(true)
    setFormError(null)
    setFormOpen(true)
  }

  function openEdit(v: VoucherResponse) {
    setEditing(v)
    setCode(v.code)
    setType(v.type)
    setDiscountValue(String(v.discountValue))
    setMinOrderAmount(v.minOrderAmount != null ? String(v.minOrderAmount) : '')
    setMaxDiscountAmount(v.maxDiscountAmount != null ? String(v.maxDiscountAmount) : '')
    setUsageLimit(v.usageLimit != null ? String(v.usageLimit) : '')
    setStartAt(toLocalDatetimeInput(v.startAt))
    setEndAt(toLocalDatetimeInput(v.endAt))
    setActive(v.active)
    setFormError(null)
    setFormOpen(true)
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault()
    const token = getAccessToken()
    if (!token) return
    if (code.trim().length < 3 || !startAt || !endAt) {
      setFormError('Vui lòng nhập mã tối thiểu 3 ký tự và thời gian hiệu lực.')
      return
    }
    setSaving(true)
    setFormError(null)
    try {
      const payload = {
        code: code.trim().toUpperCase(),
        type,
        discountValue: Number(discountValue),
        minOrderAmount: minOrderAmount.trim() ? Number(minOrderAmount) : null,
        maxDiscountAmount: maxDiscountAmount.trim() ? Number(maxDiscountAmount) : null,
        usageLimit: usageLimit.trim() ? Number(usageLimit) : null,
        startAt: new Date(startAt).toISOString(),
        endAt: new Date(endAt).toISOString(),
        active,
      }
      if (editing) await updateAdminVoucher(token, editing.id, payload)
      else await createAdminVoucher(token, payload)
      setFormOpen(false)
      setReloadKey((k) => k + 1)
    } catch (caught) {
      setFormError(caught instanceof AdminApiError ? caught.message : 'Không lưu được mã giảm giá.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink md:text-3xl">Quản lý mã giảm giá</h1>
          <p className="mt-1 text-sm text-ash">Tổng cộng {totalElements} mã giảm giá.</p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex h-10 items-center bg-neon px-5 text-sm font-semibold text-ink hover:bg-neon/80"
        >
          + Tạo mã giảm giá
        </button>
      </div>

      <div className="flex flex-wrap gap-3">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => {
            setSearchQuery(e.target.value)
            setPage(0)
          }}
          placeholder="Tìm theo mã voucher..."
          className="h-10 min-w-52 flex-1 border border-line bg-white px-3 text-sm text-ink"
        />
        <select
          value={typeFilter}
          onChange={(e) => {
            setTypeFilter(e.target.value as VoucherType | '')
            setPage(0)
          }}
          className="h-10 w-40 border border-line bg-white px-3 text-sm text-ink"
        >
          <option value="">Tất cả loại</option>
          <option value="PERCENT">Phần trăm (%)</option>
          <option value="FIXED">Số tiền cố định</option>
        </select>
        <select
          value={activeFilter}
          onChange={(e) => {
            setActiveFilter(e.target.value as '' | 'true' | 'false')
            setPage(0)
          }}
          className="h-10 w-40 border border-line bg-white px-3 text-sm text-ink"
        >
          <option value="">Tất cả trạng thái</option>
          <option value="true">Đang bật</option>
          <option value="false">Đã tắt</option>
        </select>
      </div>

      {error ? (
        <div className="border border-ink bg-sun/40 p-3 text-sm text-ink" role="alert">
          {error}
        </div>
      ) : null}

      {loading ? (
        <p className="text-sm text-ash">Đang tải danh sách mã giảm giá...</p>
      ) : vouchers.length === 0 ? (
        <p className="text-sm text-ash">Không có mã giảm giá nào.</p>
      ) : (
        <div className="overflow-x-auto border border-line">
          <table className="w-full min-w-[720px] border-collapse text-left text-sm">
            <thead className="border-b border-line bg-line/40 text-xs font-semibold text-ash uppercase">
              <tr>
                <th className="px-4 py-3">Mã</th>
                <th className="px-4 py-3">Mức giảm</th>
                <th className="px-4 py-3">Điều kiện</th>
                <th className="px-4 py-3">Đã dùng</th>
                <th className="px-4 py-3">Hiệu lực</th>
                <th className="px-4 py-3">Trạng thái</th>
                <th className="px-4 py-3 text-right">Sửa</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {vouchers.map((v) => (
                <tr key={v.id} className="hover:bg-line/20">
                  <td className="px-4 py-3 font-mono text-xs font-bold text-ink">{v.code}</td>
                  <td className="px-4 py-3 font-semibold text-ink">
                    {v.type === 'PERCENT' ? `${v.discountValue}%` : formatVnd(v.discountValue)}
                  </td>
                  <td className="px-4 py-3 text-xs text-ash">
                    <p>Đơn tối thiểu: {v.minOrderAmount != null ? formatVnd(v.minOrderAmount) : 'Không'}</p>
                    {v.maxDiscountAmount != null ? <p>Giảm tối đa: {formatVnd(v.maxDiscountAmount)}</p> : null}
                  </td>
                  <td className="px-4 py-3 text-xs text-ink">
                    {v.usedCount} / {v.usageLimit ?? '∞'}
                  </td>
                  <td className="px-4 py-3 text-xs text-ash">
                    <p>{formatDateTime(v.startAt)}</p>
                    <p>đến {formatDateTime(v.endAt)}</p>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 text-xs font-semibold ${v.active ? 'bg-neon' : 'bg-line text-ash'}`}>
                      {v.active ? 'Đang bật' : 'Đã tắt'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => openEdit(v)}
                      className="border border-line px-2.5 py-1 text-xs hover:border-ink"
                    >
                      Sửa
                    </button>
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

      {formOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-4">
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto border border-ink bg-white p-6">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <h2 className="text-lg font-semibold text-ink">
                {editing ? `Cập nhật mã: ${editing.code}` : 'Tạo mã giảm giá mới'}
              </h2>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="border border-line px-2.5 py-1 text-xs font-medium text-ink"
              >
                Đóng
              </button>
            </div>

            <form className="mt-4 space-y-4" onSubmit={(e) => void handleSave(e)}>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-xs font-medium text-ash">
                  Mã voucher
                  <input
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    className="mt-1 h-10 w-full border border-line px-3 font-mono text-sm text-ink uppercase"
                  />
                </label>
                <label className="block text-xs font-medium text-ash">
                  Loại giảm giá
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as VoucherType)}
                    className="mt-1 h-10 w-full border border-line bg-white px-3 text-sm text-ink"
                  >
                    <option value="PERCENT">Phần trăm (%)</option>
                    <option value="FIXED">Số tiền cố định (VNĐ)</option>
                  </select>
                </label>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <label className="block text-xs font-medium text-ash">
                  Giá trị giảm
                  <input
                    required
                    type="number"
                    min="0.01"
                    step="any"
                    value={discountValue}
                    onChange={(e) => setDiscountValue(e.target.value)}
                    className="mt-1 h-10 w-full border border-line px-3 text-sm text-ink"
                  />
                </label>
                <label className="block text-xs font-medium text-ash">
                  Đơn tối thiểu
                  <input
                    type="number"
                    min="0"
                    value={minOrderAmount}
                    onChange={(e) => setMinOrderAmount(e.target.value)}
                    className="mt-1 h-10 w-full border border-line px-3 text-sm text-ink"
                  />
                </label>
                <label className="block text-xs font-medium text-ash">
                  Giảm tối đa
                  <input
                    type="number"
                    min="0"
                    value={maxDiscountAmount}
                    onChange={(e) => setMaxDiscountAmount(e.target.value)}
                    className="mt-1 h-10 w-full border border-line px-3 text-sm text-ink"
                  />
                </label>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <label className="block text-xs font-medium text-ash">
                  Giới hạn lượt
                  <input
                    type="number"
                    min="1"
                    value={usageLimit}
                    onChange={(e) => setUsageLimit(e.target.value)}
                    className="mt-1 h-10 w-full border border-line px-3 text-sm text-ink"
                  />
                </label>
                <label className="block text-xs font-medium text-ash">
                  Bắt đầu
                  <input
                    required
                    type="datetime-local"
                    value={startAt}
                    onChange={(e) => setStartAt(e.target.value)}
                    className="mt-1 h-10 w-full border border-line px-2 text-xs text-ink"
                  />
                </label>
                <label className="block text-xs font-medium text-ash">
                  Kết thúc
                  <input
                    required
                    type="datetime-local"
                    value={endAt}
                    onChange={(e) => setEndAt(e.target.value)}
                    className="mt-1 h-10 w-full border border-line px-2 text-xs text-ink"
                  />
                </label>
              </div>

              <label className="inline-flex items-center gap-2 text-sm text-ink">
                <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
                <span>Kích hoạt mã giảm giá</span>
              </label>

              {formError ? (
                <p className="border border-ink bg-sun/40 px-3 py-2 text-xs text-ink" role="alert">
                  {formError}
                </p>
              ) : null}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="h-10 border border-line px-4 text-sm font-medium text-ink"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-10 bg-neon px-6 text-sm font-semibold text-ink hover:bg-neon/80 disabled:opacity-50"
                >
                  {saving ? 'Đang lưu...' : 'Lưu mã giảm giá'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  )
}

export default AdminVouchersPage
