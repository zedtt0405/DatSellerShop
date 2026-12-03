import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { hasCustomerRole } from '../../api/cart.ts'
import {
  ReviewApiError,
  createReview,
  deleteReview,
  listMyReviews,
  listPublicReviews,
  reviewErrorMessage,
  updateReview,
  type MyReview,
  type PublicReviewPage,
} from '../../api/reviews.ts'
import { useAuth } from '../../auth/auth-context.ts'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'
const COMMENT_MAX = 2000

const REVIEW_STATUS: Record<string, string> = {
  PUBLISHED: 'Đang hiển thị',
  HIDDEN: 'Đang bị ẩn',
}

const RATING_LABEL: Record<number, string> = {
  1: 'Rất tệ',
  2: 'Không hài lòng',
  3: 'Bình thường',
  4: 'Hài lòng',
  5: 'Tuyệt vời',
}

function Stars({ value }: { value: number }) {
  return (
    <span aria-label={`${value} trên 5 sao`} className="inline-flex items-center gap-0.5 text-base tracking-tight">
      {[1, 2, 3, 4, 5].map((star) => (
        <span key={star} aria-hidden="true" className={star <= value ? 'text-amber-400' : 'text-line'}>
          ★
        </span>
      ))}
    </span>
  )
}

function formatDate(value: string): string {
  return value.slice(0, 10).split('-').reverse().join('/')
}

function reviewerInitial(name: string): string {
  const trimmed = name.trim()
  return trimmed.length > 0 ? trimmed.charAt(0).toUpperCase() : 'K'
}

type ProductReviewsProps = { productId: number; slug: string }

// Remount per product + account so a previous user's review/draft never leaks after logout,
// account switch, or client-side navigation to another product.
function ProductReviews({ productId, slug }: ProductReviewsProps) {
  const { user } = useAuth()
  return <ProductReviewsSection key={`${productId}:${user?.id ?? 'guest'}`} productId={productId} slug={slug} />
}

function ProductReviewsSection({ productId, slug }: ProductReviewsProps) {
  const { user, isInitializing, getAccessToken, expireSession } = useAuth()
  const location = useLocation()
  const customer = !isInitializing && user != null && hasCustomerRole(user.roles)
  const [page, setPage] = useState(0)
  const [reloadTick, setReloadTick] = useState(0)
  const [publicPage, setPublicPage] = useState<PublicReviewPage | null>(null)
  const [publicError, setPublicError] = useState<string | null>(null)
  const [mine, setMine] = useState<MyReview | null>(null)
  const [ownerId, setOwnerId] = useState<number | null>(null)
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [editing, setEditing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const submitLock = useRef(false)

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    void listPublicReviews(slug, page, controller.signal)
      .then((next) => {
        if (!active) {
          return
        }
        setPublicPage(next)
        setPublicError(null)
      })
      .catch((caught: unknown) => {
        if (!active || isAbort(caught)) {
          return
        }
        setPublicError(reviewErrorMessage(caught, 'Không tải được đánh giá.'))
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [page, reloadTick, slug])

  useEffect(() => {
    if (!customer) {
      return
    }
    const token = getAccessToken()
    if (!token) {
      return
    }
    const controller = new AbortController()
    let active = true
    void listMyReviews(token, controller.signal)
      .then((reviews) => {
        if (!active || getAccessToken() !== token || user == null) {
          return
        }
        const found = reviews.find((review) => review.productId === productId) ?? null
        setMine(found)
        setOwnerId(user.id)
        if (found) {
          setRating(found.rating)
          setComment(found.comment ?? '')
        }
      })
      .catch((caught: unknown) => {
        if (!active || isAbort(caught)) {
          return
        }
        if (caught instanceof ReviewApiError && caught.status === 401 && getAccessToken() === token) {
          expireSession(token)
          return
        }
        if (user != null) {
          setOwnerId(user.id)
        }
        setFormError(reviewErrorMessage(caught, 'Không tải được đánh giá của bạn.'))
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [customer, expireSession, getAccessToken, productId, reloadTick, user])

  async function submit() {
    const token = getAccessToken()
    if (!token || submitLock.current || rating < 1 || rating > 5 || comment.trim().length > COMMENT_MAX) {
      return
    }
    submitLock.current = true
    setSubmitting(true)
    setFormError(null)
    setNotice(null)
    const text = comment.trim()
    try {
      const saved = ownReview
        ? await updateReview(token, ownReview.id, { rating, comment: text || undefined })
        : await createReview(token, { productId, rating, comment: text || undefined })
      if (getAccessToken() !== token) {
        return
      }
      setMine(saved)
      setOwnerId(user?.id ?? null)
      setEditing(false)
      setNotice(ownReview ? 'Đã cập nhật đánh giá.' : 'Đã gửi đánh giá.')
      setReloadTick((current) => current + 1)
    } catch (caught) {
      if (caught instanceof ReviewApiError && caught.status === 401) {
        if (getAccessToken() === token) {
          expireSession(token)
        }
        return
      }
      setFormError(reviewErrorMessage(caught, 'Không gửi được đánh giá.'))
      if (caught instanceof ReviewApiError && (caught.status === 409 || caught.status === 404)) {
        // Already reviewed (e.g. from another tab) or own review removed: resync with the server.
        setEditing(false)
        setReloadTick((current) => current + 1)
      }
    } finally {
      submitLock.current = false
      setSubmitting(false)
    }
  }

  async function remove() {
    const token = getAccessToken()
    if (!token || !ownReview || submitLock.current) {
      return
    }
    submitLock.current = true
    setSubmitting(true)
    setFormError(null)
    setNotice(null)
    try {
      await deleteReview(token, ownReview.id)
      if (getAccessToken() !== token) {
        return
      }
      setMine(null)
      setRating(0)
      setComment('')
      setConfirmDelete(false)
      setNotice('Đã xóa đánh giá.')
      setReloadTick((current) => current + 1)
    } catch (caught) {
      if (caught instanceof ReviewApiError && caught.status === 401 && getAccessToken() === token) {
        expireSession(token)
      }
      setFormError(reviewErrorMessage(caught, 'Không xóa được đánh giá.'))
    } finally {
      submitLock.current = false
      setSubmitting(false)
    }
  }

  const ownReview = ownerId === user?.id ? mine : null
  const ownLoaded = customer && ownerId === user?.id
  const showForm = ownLoaded && (!ownReview || editing)
  const hasAverage = publicPage != null && publicPage.reviewCount > 0 && publicPage.averageRating != null

  return (
    <section aria-labelledby="reviews-heading" className="mt-12 border-t border-line pt-10">
      {/* Header + Rating Summary */}
      <div className="flex flex-col gap-4 border border-line bg-neutral-50/70 p-5 sm:flex-row sm:items-center sm:justify-between md:p-6">
        <div>
          <h2 id="reviews-heading" className="text-xl font-semibold tracking-tight text-ink md:text-2xl">
            Đánh giá sản phẩm
          </h2>
          {!publicPage && !publicError ? (
            <p className="mt-1 text-sm text-ash">Đang tải đánh giá...</p>
          ) : publicPage && publicPage.reviewCount > 0 ? (
            <p className="mt-1 text-sm text-ash">
              {publicPage.reviewCount} đánh giá từ khách hàng đã mua
            </p>
          ) : null}
        </div>

        {publicPage ? (
          <div className="flex items-center gap-4 border border-line bg-white px-4 py-3">
            <div className="text-center">
              <span className="text-2xl font-bold text-ink">
                {hasAverage ? publicPage.averageRating!.toFixed(1) : '—'}
              </span>
              <span className="text-xs text-ash"> / 5</span>
            </div>
            <div className="border-l border-line pl-4">
              <Stars value={hasAverage ? Math.round(publicPage.averageRating!) : 0} />
              <p className="mt-0.5 text-xs text-ash">{publicPage.reviewCount} lượt đánh giá</p>
            </div>
          </div>
        ) : null}
      </div>

      {/* 2-Column Layout: Public Reviews + Customer Review Form */}
      <div className="mt-8 grid gap-8 lg:grid-cols-12 lg:items-start">
        {/* Left: Public Reviews List */}
        <div className="lg:col-span-7">
          {publicError ? (
            <div className="flex flex-wrap items-center justify-between gap-3 border border-ink bg-sun/30 p-4" role="alert">
              <p className="text-sm text-ink">{publicError}</p>
              <button
                type="button"
                className={`inline-flex min-h-10 items-center bg-neon px-4 text-xs font-semibold text-ink hover:bg-neon/80 ${focusRing}`}
                onClick={() => setReloadTick((current) => current + 1)}
              >
                Thử lại
              </button>
            </div>
          ) : null}

          {publicPage && publicPage.content.length === 0 ? (
            <div className="border border-dashed border-line bg-neutral-50/40 p-8 text-center">
              <p className="text-sm font-semibold text-ink">Chưa có đánh giá nào</p>
              <p className="mt-1.5 text-xs text-ash">
                Hãy là người đầu tiên chia sẻ cảm nhận sau khi nhận hàng thành công.
              </p>
            </div>
          ) : null}

          {publicPage && publicPage.content.length > 0 ? (
            <ul className="space-y-4">
              {publicPage.content.map((review) => (
                <li key={review.id} className="border border-line bg-white p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span
                        aria-hidden="true"
                        className="inline-flex h-9 w-9 shrink-0 items-center justify-center bg-ink text-xs font-bold text-white"
                      >
                        {reviewerInitial(review.reviewerName)}
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-ink">{review.reviewerName}</p>
                        <div className="mt-0.5 flex items-center gap-2">
                          <Stars value={review.rating} />
                          <span className="text-xs text-ash">{formatDate(review.createdAt)}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {review.comment ? (
                    <p className="mt-3 text-sm leading-6 whitespace-pre-line text-ink">{review.comment}</p>
                  ) : null}

                  {review.adminReply ? (
                    <div className="mt-4 border-l-2 border-neon bg-neutral-50 px-4 py-3">
                      <p className="text-xs font-semibold text-ink">
                        Phản hồi từ DatSellerShop
                        {review.repliedAt ? (
                          <span className="font-normal text-ash"> · {formatDate(review.repliedAt)}</span>
                        ) : null}
                      </p>
                      <p className="mt-1 text-sm leading-6 text-ash">{review.adminReply}</p>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}

          {publicPage && publicPage.totalPages > 1 ? (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
              <span className="text-xs text-ash">
                Trang {page + 1} / {publicPage.totalPages}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  className={`inline-flex min-h-10 items-center border border-ink px-4 text-xs font-semibold text-ink hover:bg-neutral-100 disabled:border-line disabled:text-ash ${focusRing}`}
                  disabled={publicPage.first}
                  onClick={() => setPage((current) => Math.max(0, current - 1))}
                >
                  Trang trước
                </button>
                <button
                  type="button"
                  className={`inline-flex min-h-10 items-center border border-ink px-4 text-xs font-semibold text-ink hover:bg-neutral-100 disabled:border-line disabled:text-ash ${focusRing}`}
                  disabled={publicPage.last}
                  onClick={() => setPage((current) => current + 1)}
                >
                  Trang sau
                </button>
              </div>
            </div>
          ) : null}
        </div>

        {/* Right: Write / Manage Own Review */}
        <div className="lg:col-span-5">
          <div className="border border-ink bg-white p-5 md:p-6">
            <h3 className="text-base font-semibold text-ink">
              {ownReview && !editing ? 'Đánh giá của bạn' : ownReview ? 'Chỉnh sửa đánh giá' : 'Viết đánh giá'}
            </h3>

            {!isInitializing && !user ? (
              <div className="mt-3 border border-line bg-neutral-50 p-4 text-sm text-ink">
                <p className="text-ash">Đăng nhập tài khoản khách hàng để gửi đánh giá sau khi mua hàng.</p>
                <Link
                  to="/login"
                  state={{ from: `${location.pathname}${location.search}` }}
                  className={`mt-3 inline-flex min-h-10 items-center bg-neon px-4 text-xs font-semibold text-ink hover:bg-neon/80 ${focusRing}`}
                >
                  Đăng nhập ngay
                </Link>
              </div>
            ) : null}

            {user && !hasCustomerRole(user.roles) ? (
              <p className="mt-3 border border-line bg-neutral-50 p-4 text-sm text-ash">
                Chức năng gửi đánh giá chỉ dành cho tài khoản khách hàng.
              </p>
            ) : null}

            {customer ? (
              <div className="mt-3">
                {!ownLoaded && !formError ? (
                  <p className="text-sm text-ash">Đang kiểm tra đánh giá của bạn...</p>
                ) : null}

                {ownLoaded && !ownReview ? (
                  <p className="border border-line bg-neutral-50 px-3.5 py-2.5 text-xs leading-5 text-ash">
                    Chỉ đánh giá được sản phẩm thuộc đơn hàng đã giao thành công.
                  </p>
                ) : null}

                {ownReview && !editing ? (
                  <div className="mt-3 border border-line bg-neutral-50/70 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Stars value={ownReview.rating} />
                      <span
                        className={`px-2 py-0.5 text-[11px] font-semibold ${
                          ownReview.status === 'HIDDEN' ? 'bg-sun text-ink' : 'border border-line bg-white text-ash'
                        }`}
                      >
                        {REVIEW_STATUS[ownReview.status] ?? ownReview.status}
                      </span>
                    </div>
                    {ownReview.comment ? (
                      <p className="mt-3 text-sm leading-6 text-ink">{ownReview.comment}</p>
                    ) : null}
                    <div className="mt-4 flex flex-wrap gap-2.5">
                      <button
                        type="button"
                        className={`inline-flex min-h-10 items-center border border-ink bg-white px-4 text-xs font-semibold text-ink hover:bg-neutral-100 ${focusRing}`}
                        onClick={() => {
                          setRating(ownReview.rating)
                          setComment(ownReview.comment ?? '')
                          setConfirmDelete(false)
                          setNotice(null)
                          setFormError(null)
                          setEditing(true)
                        }}
                      >
                        Sửa đánh giá
                      </button>
                      {confirmDelete ? (
                        <>
                          <button
                            type="button"
                            className={`inline-flex min-h-10 items-center bg-ink px-4 text-xs font-semibold text-white disabled:bg-line ${focusRing}`}
                            disabled={submitting}
                            onClick={() => void remove()}
                          >
                            {submitting ? 'Đang xóa...' : 'Xác nhận xóa'}
                          </button>
                          <button
                            type="button"
                            className={`inline-flex min-h-10 items-center border border-line px-3 text-xs font-semibold text-ink hover:border-ink ${focusRing}`}
                            disabled={submitting}
                            onClick={() => setConfirmDelete(false)}
                          >
                            Giữ lại
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          className={`inline-flex min-h-10 items-center px-3 text-xs font-semibold text-ash underline hover:text-ink ${focusRing}`}
                          onClick={() => setConfirmDelete(true)}
                        >
                          Xóa
                        </button>
                      )}
                    </div>
                  </div>
                ) : null}

                {showForm ? (
                  <form
                    className="mt-4 space-y-4"
                    onSubmit={(event) => {
                      event.preventDefault()
                      void submit()
                    }}
                  >
                    <fieldset>
                      <div className="flex items-center justify-between">
                        <legend className="text-xs font-semibold uppercase tracking-wide text-ash">
                          Chất lượng sản phẩm
                        </legend>
                        {rating > 0 ? (
                          <span className="text-xs font-semibold text-ink">{RATING_LABEL[rating]}</span>
                        ) : null}
                      </div>
                      <div className="mt-2 flex items-center gap-1.5">
                        {[1, 2, 3, 4, 5].map((value) => {
                          const selected = rating === value
                          const filled = rating >= value
                          return (
                            <label
                              key={value}
                              className={`inline-flex h-10 w-10 cursor-pointer items-center justify-center transition-transform hover:scale-110 ${focusRing}`}
                              title={`${value} sao - ${RATING_LABEL[value]}`}
                            >
                              <input
                                type="radio"
                                className="sr-only"
                                aria-label={`${value} sao`}
                                name={`rating-${productId}`}
                                checked={selected}
                                onChange={() => setRating(value)}
                              />
                              <svg
                                viewBox="0 0 24 24"
                                aria-hidden="true"
                                className={`h-8 w-8 transition-colors ${
                                  filled ? 'fill-amber-400 text-amber-400' : 'fill-neutral-100 text-line hover:text-amber-300'
                                }`}
                              >
                                <path
                                  d="M12 2.5l2.9 5.88 6.49.94-4.7 4.58 1.11 6.46L12 17.3l-5.8 3.06 1.11-6.46-4.7-4.58 6.49-.94L12 2.5z"
                                  stroke="currentColor"
                                  strokeWidth="1.2"
                                  strokeLinejoin="round"
                                />
                              </svg>
                            </label>
                          )
                        })}
                      </div>
                    </fieldset>

                    <div>
                      <div className="flex items-center justify-between">
                        <label htmlFor={`review-comment-${productId}`} className="text-xs font-semibold uppercase tracking-wide text-ash">
                          Nhận xét của bạn
                        </label>
                        <span className="text-[11px] text-ash">
                          {comment.trim().length}/{COMMENT_MAX}
                        </span>
                      </div>
                      <textarea
                        id={`review-comment-${productId}`}
                        value={comment}
                        maxLength={COMMENT_MAX}
                        placeholder="Chia sẻ trải nghiệm về chất liệu, đường may, form dáng..."
                        onChange={(event) => setComment(event.target.value)}
                        className={`mt-2 min-h-28 w-full border border-line bg-white px-3.5 py-2.5 text-sm text-ink placeholder:text-ash/60 ${focusRing}`}
                      />
                    </div>

                    {rating < 1 ? (
                      <p className="text-xs text-ash">Vui lòng chọn từ 1 đến 5 sao để gửi đánh giá.</p>
                    ) : null}

                    <div className="flex flex-wrap gap-2.5">
                      <button
                        type="submit"
                        className={`inline-flex min-h-11 flex-1 items-center justify-center bg-neon px-5 text-sm font-semibold text-ink transition-colors hover:bg-neon/80 disabled:cursor-not-allowed disabled:bg-line disabled:text-ash ${focusRing}`}
                        disabled={submitting || rating < 1 || comment.trim().length > COMMENT_MAX}
                      >
                        {submitting ? 'Đang gửi...' : ownReview ? 'Lưu thay đổi' : 'Gửi đánh giá'}
                      </button>
                      {ownReview ? (
                        <button
                          type="button"
                          className={`inline-flex min-h-11 items-center border border-ink px-4 text-sm font-semibold text-ink hover:bg-neutral-100 ${focusRing}`}
                          disabled={submitting}
                          onClick={() => {
                            setRating(ownReview.rating)
                            setComment(ownReview.comment ?? '')
                            setFormError(null)
                            setEditing(false)
                          }}
                        >
                          Hủy
                        </button>
                      ) : null}
                    </div>
                  </form>
                ) : null}

                {formError ? (
                  <p className="mt-3 border border-ink bg-sun/40 px-3 py-2 text-xs font-medium text-ink" role="alert">
                    {formError}
                  </p>
                ) : null}
                {notice ? (
                  <p className="mt-3 border border-ink bg-neon/20 px-3 py-2 text-xs font-medium text-ink" role="status">
                    {notice}
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  )
}

function isAbort(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError'
}

export default ProductReviews
