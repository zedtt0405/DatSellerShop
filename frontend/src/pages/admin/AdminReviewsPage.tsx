import { useEffect, useState, type FormEvent } from 'react'
import {
  AdminApiError,
  formatDateTime,
  listAdminReviews,
  replyAdminReview,
  updateReviewStatus,
  type AdminReviewResponse,
  type ReviewStatus,
} from '../../api/admin.ts'
import { useAuth } from '../../auth/auth-context.ts'

function AdminReviewsPage() {
  const { getAccessToken } = useAuth()
  const [statusFilter, setStatusFilter] = useState<ReviewStatus | ''>('')
  const [ratingFilter, setRatingFilter] = useState<string>('')
  const [searchQuery, setSearchQuery] = useState('')
  const [page, setPage] = useState(0)
  const [reloadKey, setReloadKey] = useState(0)

  const [reviews, setReviews] = useState<AdminReviewResponse[]>([])
  const [totalPages, setTotalPages] = useState(0)
  const [totalElements, setTotalElements] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [updatingId, setUpdatingId] = useState<number | null>(null)

  const [replyTarget, setReplyTarget] = useState<AdminReviewResponse | null>(null)
  const [replyText, setReplyText] = useState('')
  const [savingReply, setSavingReply] = useState(false)

  useEffect(() => {
    const token = getAccessToken()
    if (!token) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setLoading(true)
      setError(null)
      listAdminReviews(
        token,
        {
          status: statusFilter,
          rating: ratingFilter ? Number(ratingFilter) : '',
          q: searchQuery.trim() || undefined,
          page,
          size: 15,
        },
        controller.signal,
      )
        .then((res) => {
          if (controller.signal.aborted) return
          setReviews(res.content)
          setTotalPages(res.totalPages)
          setTotalElements(res.totalElements)
          setLoading(false)
        })
        .catch((caught: unknown) => {
          if (controller.signal.aborted) return
          setError(caught instanceof AdminApiError ? caught.message : 'Không tải được danh sách đánh giá.')
          setLoading(false)
        })
    }, 0)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [getAccessToken, statusFilter, ratingFilter, searchQuery, page, reloadKey])

  async function toggleStatus(review: AdminReviewResponse) {
    const token = getAccessToken()
    if (!token) return
    const nextStatus: ReviewStatus = review.status === 'PUBLISHED' ? 'HIDDEN' : 'PUBLISHED'
    setUpdatingId(review.id)
    setError(null)
    try {
      await updateReviewStatus(token, review.id, nextStatus)
      setReloadKey((k) => k + 1)
    } catch (caught) {
      setError(caught instanceof AdminApiError ? caught.message : 'Không cập nhật được trạng thái đánh giá.')
    } finally {
      setUpdatingId(null)
    }
  }

  async function submitReply(e: FormEvent) {
    e.preventDefault()
    const token = getAccessToken()
    if (!token || !replyTarget || !replyText.trim()) return
    setSavingReply(true)
    setError(null)
    try {
      await replyAdminReview(token, replyTarget.id, replyText.trim())
      setReplyTarget(null)
      setReplyText('')
      setReloadKey((k) => k + 1)
    } catch (caught) {
      setError(caught instanceof AdminApiError ? caught.message : 'Không gửi được phản hồi.')
    } finally {
      setSavingReply(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-line pb-5">
        <h1 className="text-2xl font-semibold tracking-tight text-ink md:text-3xl">Quản lý đánh giá</h1>
        <p className="mt-1 text-sm text-ash">Tổng cộng {totalElements} đánh giá sản phẩm.</p>
      </div>

      <div className="flex flex-wrap gap-3">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => {
            setSearchQuery(e.target.value)
            setPage(0)
          }}
          placeholder="Tìm theo tên sản phẩm hoặc người đánh giá..."
          className="h-10 min-w-56 flex-1 border border-line bg-white px-3 text-sm text-ink"
        />
        <select
          value={ratingFilter}
          onChange={(e) => {
            setRatingFilter(e.target.value)
            setPage(0)
          }}
          className="h-10 w-36 border border-line bg-white px-3 text-sm text-ink"
        >
          <option value="">Tất cả số sao</option>
          {[5, 4, 3, 2, 1].map((r) => (
            <option key={r} value={r}>
              {r} sao
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as ReviewStatus | '')
            setPage(0)
          }}
          className="h-10 w-40 border border-line bg-white px-3 text-sm text-ink"
        >
          <option value="">Tất cả trạng thái</option>
          <option value="PUBLISHED">Đang hiển thị</option>
          <option value="HIDDEN">Đang ẩn</option>
        </select>
      </div>

      {error ? (
        <div className="border border-ink bg-sun/40 p-3 text-sm text-ink" role="alert">
          {error}
        </div>
      ) : null}

      {loading ? (
        <p className="text-sm text-ash">Đang tải danh sách đánh giá...</p>
      ) : reviews.length === 0 ? (
        <p className="text-sm text-ash">Không có đánh giá nào.</p>
      ) : (
        <div className="overflow-x-auto border border-line">
          <table className="w-full min-w-[720px] border-collapse text-left text-sm">
            <thead className="border-b border-line bg-line/40 text-xs font-semibold text-ash uppercase">
              <tr>
                <th className="px-4 py-3">Sản phẩm</th>
                <th className="px-4 py-3">Khách hàng</th>
                <th className="px-4 py-3">Sao</th>
                <th className="px-4 py-3">Nội dung &amp; Phản hồi</th>
                <th className="px-4 py-3">Trạng thái</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {reviews.map((r) => (
                <tr key={r.id} className="hover:bg-line/20">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-ink">{r.product.name}</p>
                    <p className="text-xs text-ash">{formatDateTime(r.createdAt)}</p>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <p className="font-medium text-ink">{r.reviewer.fullName}</p>
                    <p className="text-ash">@{r.reviewer.username}</p>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-semibold text-ink">{r.rating} ★</td>
                  <td className="max-w-md px-4 py-3 text-xs">
                    <p className="text-ink">{r.comment ?? '—'}</p>
                    {r.adminReply ? (
                      <div className="mt-2 border-l-2 border-neon bg-line/40 px-2.5 py-1.5 text-ash">
                        <span className="font-semibold text-ink">Shop trả lời: </span>
                        {r.adminReply}
                      </div>
                    ) : null}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <span
                      className={`inline-block px-2 py-0.5 text-xs font-semibold ${
                        r.status === 'PUBLISHED' ? 'bg-neon text-ink' : 'bg-line text-ash'
                      }`}
                    >
                      {r.status === 'PUBLISHED' ? 'Hiển thị' : 'Đang ẩn'}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    <div className="inline-flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setReplyTarget(r)
                          setReplyText(r.adminReply ?? '')
                        }}
                        className="bg-neon px-3 py-1 text-xs font-semibold text-ink hover:bg-neon/80"
                      >
                        {r.adminReply ? 'Sửa trả lời' : 'Trả lời'}
                      </button>
                      <button
                        type="button"
                        disabled={updatingId === r.id}
                        onClick={() => void toggleStatus(r)}
                        className="border border-ink bg-white px-3 py-1 text-xs font-semibold text-ink hover:bg-line disabled:opacity-50"
                      >
                        {r.status === 'PUBLISHED' ? 'Ẩn' : 'Hiện lại'}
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

      {replyTarget ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-4">
          <div className="w-full max-w-lg border border-ink bg-white p-6">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <h2 className="text-base font-semibold text-ink">Trả lời đánh giá: {replyTarget.reviewer.fullName}</h2>
              <button
                type="button"
                onClick={() => setReplyTarget(null)}
                className="border border-line px-2.5 py-1 text-xs text-ink"
              >
                Đóng
              </button>
            </div>
            <p className="mt-3 border-l-2 border-line pl-3 text-xs text-ash">
              &ldquo;{replyTarget.comment ?? 'Không có bình luận'}&rdquo;
            </p>
            <form className="mt-4 space-y-4" onSubmit={(e) => void submitReply(e)}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-ash">Nội dung phản hồi của shop</span>
                <button
                  type="button"
                  onClick={() => setReplyText('Cảm ơn bạn đã tin tưởng và ủng hộ Shop')}
                  className="border border-ink bg-neon/40 px-2.5 py-1 text-xs font-semibold text-ink hover:bg-neon"
                >
                  Điền nhanh: Cảm ơn bạn...
                </button>
              </div>
              <textarea
                required
                rows={4}
                maxLength={2000}
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Cảm ơn bạn đã tin tưởng và ủng hộ Shop..."
                aria-label="Nội dung phản hồi của shop"
                className="w-full border border-line p-3 text-sm text-ink"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReplyTarget(null)}
                  className="h-10 border border-line px-4 text-sm text-ink"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingReply || !replyText.trim()}
                  className="h-10 bg-neon px-5 text-sm font-semibold text-ink hover:bg-neon/80 disabled:opacity-50"
                >
                  {savingReply ? 'Đang gửi...' : 'Gửi phản hồi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  )
}

export default AdminReviewsPage
