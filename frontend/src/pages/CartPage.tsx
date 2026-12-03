import { useState } from 'react'
import { Link } from 'react-router'
import { cartErrorMessage, hasCustomerRole, type CartItemResponse } from '../api/cart.ts'
import { useAuth } from '../auth/auth-context.ts'
import { useCart } from '../cart/cart-context.ts'
import { formatVnd, isDisplayableImageUrl } from '../components/shop/productDisplay.ts'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

function optionLabel(item: CartItemResponse): string | null {
  const parts = [item.color?.name, item.size?.name].filter((part): part is string => Boolean(part))
  return parts.length > 0 ? parts.join(' · ') : null
}

function QuantityEditor({
  item,
  disabled,
  onUpdate,
}: {
  item: CartItemResponse
  disabled: boolean
  onUpdate: (quantity: number) => Promise<void>
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const [localError, setLocalError] = useState<string | null>(null)
  const max = item.stockQuantity
  const shown = draft ?? String(item.quantity)

  async function commit(next: number) {
    if (!Number.isInteger(next) || next < 1) {
      setLocalError('Số lượng tối thiểu là 1. Muốn bỏ sản phẩm, hãy nhấn Xóa.')
      return
    }
    if (max != null && next > max) {
      setLocalError(`Số lượng tối đa hiện có là ${max}.`)
      return
    }
    if (next === item.quantity) {
      setDraft(null)
      setLocalError(null)
      return
    }
    setLocalError(null)
    await onUpdate(next)
    setDraft(null)
  }

  return (
    <div>
      <div className="inline-flex h-10 items-center border border-ink bg-white">
        <button
          type="button"
          className={`inline-flex h-full w-9 items-center justify-center text-base text-ink hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-40 ${focusRing}`}
          aria-label={`Giảm số lượng ${item.product.name}`}
          disabled={disabled || item.quantity <= 1}
          onClick={() => void commit(item.quantity - 1)}
        >
          −
        </button>
        <label className="sr-only" htmlFor={`qty-${item.id}`}>
          Số lượng {item.product.name}
        </label>
        <input
          id={`qty-${item.id}`}
          inputMode="numeric"
          value={shown}
          disabled={disabled}
          onChange={(event) => setDraft(event.target.value.replace(/[^\d]/g, ''))}
          onBlur={() => {
            const parsed = Number(shown)
            if (shown.length === 0 || !Number.isInteger(parsed)) {
              setDraft(null)
              return
            }
            void commit(parsed)
          }}
          className={`h-full w-12 border-x border-line text-center text-sm font-semibold text-ink ${focusRing}`}
        />
        <button
          type="button"
          className={`inline-flex h-full w-9 items-center justify-center text-base text-ink hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-40 ${focusRing}`}
          aria-label={`Tăng số lượng ${item.product.name}`}
          disabled={disabled || (max != null && item.quantity >= max)}
          onClick={() => void commit(item.quantity + 1)}
        >
          +
        </button>
      </div>
      {localError ? (
        <p className="mt-2 text-xs font-medium text-ink" role="alert">
          {localError}
        </p>
      ) : null}
    </div>
  )
}

function CartLine({
  item,
  disabled,
  onUpdate,
  onRemove,
}: {
  item: CartItemResponse
  disabled: boolean
  onUpdate: (itemId: number, quantity: number) => Promise<void>
  onRemove: (itemId: number) => Promise<void>
}) {
  const [failedImage, setFailedImage] = useState(false)
  const imageUrl = isDisplayableImageUrl(item.product.primaryImageUrl) ? item.product.primaryImageUrl : null
  const options = optionLabel(item)

  return (
    <article className="flex gap-4 border border-line bg-white p-4 transition-colors hover:border-ink sm:p-5">
      <div className="h-28 w-22 shrink-0 overflow-hidden border border-line bg-neutral-100">
        {imageUrl && !failedImage ? (
          <img
            src={imageUrl}
            alt={item.product.name}
            onError={() => setFailedImage(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center px-2 text-center text-[11px] text-ash">
            Chưa có ảnh
          </div>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col justify-between gap-3 sm:flex-row sm:items-start">
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold text-ink sm:text-base">
            <Link to={`/shop/${item.product.slug}`} className={`hover:underline ${focusRing}`}>
              {item.product.name}
            </Link>
          </h2>
          {options ? <p className="mt-1 text-xs text-ash">{options}</p> : null}
          <p className="mt-1.5 text-xs font-medium text-ink">Đơn giá: {formatVnd(item.unitPrice)}</p>

          {item.available ? (
            <div className="mt-3">
              <QuantityEditor item={item} disabled={disabled} onUpdate={(quantity) => onUpdate(item.id, quantity)} />
            </div>
          ) : (
            <div className="mt-3">
              <span className="inline-block bg-sun px-2.5 py-1 text-xs font-semibold text-ink">
                Sản phẩm hiện không khả dụng
              </span>
              <p className="mt-1 text-xs text-ash">Số lượng đang giữ: {item.quantity}</p>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-line pt-3 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0">
          <p className="text-base font-bold text-ink">{formatVnd(item.lineSubtotal)}</p>
          <button
            type="button"
            className={`text-xs font-semibold text-ash underline hover:text-ink disabled:opacity-50 ${focusRing}`}
            disabled={disabled}
            onClick={() => void onRemove(item.id)}
          >
            Xóa
          </button>
        </div>
      </div>
    </article>
  )
}

function CartPage() {
  const { user, isInitializing } = useAuth()
  const { cart, isGuest, isLoading, isMutating, error, reload, updateItem, removeItem, clearItems } = useCart()
  const [actionError, setActionError] = useState<string | null>(null)
  const [confirmClear, setConfirmClear] = useState(false)

  if (isInitializing) {
    return (
      <section className="mx-auto max-w-6xl px-4 py-12 md:px-6">
        <div className="border border-line p-8 text-center">
          <p className="text-sm text-ash">Đang kiểm tra phiên...</p>
        </div>
      </section>
    )
  }

  if (user && !hasCustomerRole(user.roles)) {
    return (
      <section className="mx-auto max-w-6xl px-4 py-12 md:px-6 md:py-16">
        <div className="max-w-xl border border-ink p-6 md:p-8">
          <h1 className="text-2xl font-semibold tracking-tight text-ink md:text-3xl">Giỏ hàng</h1>
          <p className="mt-3 text-sm leading-6 text-ash">
            Giỏ hàng dành cho tài khoản khách hàng. Phiên đăng nhập của {user.fullName} vẫn được giữ nguyên.
          </p>
          <Link to="/shop" className={`mt-6 inline-flex min-h-11 items-center bg-neon px-6 text-sm font-semibold text-ink ${focusRing}`}>
            Quay lại cửa hàng
          </Link>
        </div>
      </section>
    )
  }

  async function commitQuantity(itemId: number, quantity: number) {
    setActionError(null)
    try {
      await updateItem(itemId, quantity)
    } catch (caught) {
      setActionError(cartErrorMessage(caught, 'Không cập nhật được số lượng.'))
    }
  }

  async function commitRemove(itemId: number) {
    setActionError(null)
    try {
      await removeItem(itemId)
    } catch (caught) {
      setActionError(cartErrorMessage(caught, 'Không xóa được sản phẩm khỏi giỏ.'))
    }
  }

  async function commitClear() {
    setActionError(null)
    try {
      await clearItems()
      setConfirmClear(false)
    } catch (caught) {
      setActionError(cartErrorMessage(caught, 'Không làm trống được giỏ hàng.'))
    }
  }

  const message = actionError ?? error
  const hasUnavailable = Boolean(cart?.items.some((item) => !item.available))

  return (
    <section className="mx-auto max-w-6xl px-4 py-8 md:px-6 md:py-12">
      {/* Header & Breadcrumb */}
      <div className="border-b border-line pb-6">
        <nav aria-label="Tiến trình" className="flex flex-wrap items-center gap-2 text-xs font-medium text-ash">
          <Link to="/" className={`hover:text-ink hover:underline ${focusRing}`}>
            Trang chủ
          </Link>
          <span aria-hidden="true">/</span>
          <span className="bg-neon px-2 py-0.5 font-semibold text-ink">Giỏ hàng</span>
        </nav>

        <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-ink md:text-4xl">Giỏ hàng</h1>
            {cart && cart.items.length > 0 ? (
              <p className="mt-1 text-sm text-ash">
                Hiện có {cart.totalQuantity} sản phẩm trong giỏ hàng của bạn
              </p>
            ) : null}
          </div>

          <div className="flex items-center gap-3">
            <Link
              to="/shop"
              className={`inline-flex min-h-10 items-center text-xs font-semibold text-ink underline underline-offset-4 hover:text-ash ${focusRing}`}
            >
              ← Tiếp tục mua sắm
            </Link>
            <button
              type="button"
              className={`inline-flex min-h-10 items-center border border-ink bg-white px-4 text-xs font-semibold text-ink hover:bg-neutral-100 ${focusRing}`}
              onClick={() => {
                setActionError(null)
                void reload()
              }}
            >
              Tải lại
            </button>
          </div>
        </div>
      </div>

      {message ? (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border border-ink bg-sun/35 p-4" role="alert">
          <p className="text-sm text-ink">{message}</p>
          <button
            type="button"
            onClick={() => {
              setActionError(null)
              void reload()
            }}
            className={`inline-flex min-h-10 items-center bg-neon px-4 text-xs font-semibold text-ink hover:bg-neon/80 ${focusRing}`}
          >
            Thử lại
          </button>
        </div>
      ) : null}

      {isLoading && !cart ? (
        <div className="mt-8 border border-line bg-white p-8 text-center">
          <p className="text-sm text-ash">Đang tải giỏ hàng...</p>
        </div>
      ) : null}

      {cart && cart.items.length === 0 ? (
        <div className="mt-8 border border-dashed border-line bg-neutral-50/60 p-8 text-center md:p-12">
          <p className="text-base font-semibold text-ink">Giỏ hàng của bạn đang trống</p>
          <p className="mt-1.5 text-sm text-ash">Hãy khám phá các sản phẩm mới nhất tại DatSellerShop.</p>
          <Link
            to="/shop"
            className={`mt-6 inline-flex min-h-11 items-center bg-neon px-6 text-sm font-semibold text-ink hover:bg-neon/80 ${focusRing}`}
          >
            Khám phá sản phẩm
          </Link>
        </div>
      ) : null}

      {cart && cart.items.length > 0 ? (
        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
          {/* Left: Cart Items */}
          <div className="min-w-0 space-y-4">
            {cart.items.map((item) => (
              <CartLine
                key={item.id}
                item={item}
                disabled={isMutating}
                onUpdate={commitQuantity}
                onRemove={commitRemove}
              />
            ))}
          </div>

          {/* Right: Sticky Summary */}
          <aside className="border border-ink bg-white p-5 md:p-6 lg:sticky lg:top-6">
            <h2 className="border-b border-line pb-3 text-base font-semibold text-ink md:text-lg">
              Tóm tắt giỏ hàng
            </h2>

            <div className="mt-4 space-y-2.5 text-sm">
              <div className="flex justify-between text-ash">
                <span>Số lượng sản phẩm</span>
                <span className="font-medium text-ink">
                  {cart.itemCount} dòng · {cart.totalQuantity} món
                </span>
              </div>
              <div className="flex justify-between text-ash">
                <span>Phí vận chuyển &amp; Voucher</span>
                <span className="text-xs">Áp dụng ở bước thanh toán</span>
              </div>
              <div className="flex items-baseline justify-between border-t border-line pt-3">
                <span className="text-sm font-semibold text-ink">Tạm tính</span>
                <span className="text-lg font-bold text-ink">{formatVnd(cart.subtotal)}</span>
              </div>
            </div>

            {hasUnavailable ? (
              <p className="mt-4 border border-ink bg-sun/40 px-3 py-2 text-xs font-medium text-ink">
                Có sản phẩm không khả dụng trong giỏ. Vui lòng xóa trước khi thanh toán.
              </p>
            ) : null}

            {isGuest ? (
              <p className="mt-4 border border-line bg-neutral-50 px-3 py-2 text-xs text-ash">
                Giỏ hàng tạm đang được lưu trên trình duyệt. Đăng nhập để đồng bộ và thanh toán.
              </p>
            ) : null}

            <div className="mt-5 space-y-2.5">
              {isGuest ? (
                <Link
                  to="/login"
                  state={{ from: '/checkout' }}
                  className={`inline-flex min-h-12 w-full items-center justify-center bg-neon px-4 text-sm font-semibold text-ink transition-colors hover:bg-neon/80 ${focusRing}`}
                >
                  Đăng nhập để thanh toán
                </Link>
              ) : (
                <Link
                  to="/checkout"
                  className={`inline-flex min-h-12 w-full items-center justify-center bg-neon px-4 text-sm font-semibold text-ink transition-colors hover:bg-neon/80 ${focusRing}`}
                >
                  Tiến hành thanh toán
                </Link>
              )}

              {confirmClear ? (
                <div className="flex gap-2 border border-line bg-neutral-50 p-2.5">
                  <button
                    type="button"
                    disabled={isMutating}
                    onClick={() => void commitClear()}
                    className={`inline-flex min-h-9 flex-1 items-center justify-center bg-ink px-3 text-xs font-semibold text-white disabled:opacity-50 ${focusRing}`}
                  >
                    Xác nhận xóa hết
                  </button>
                  <button
                    type="button"
                    disabled={isMutating}
                    onClick={() => setConfirmClear(false)}
                    className={`inline-flex min-h-9 items-center border border-ink bg-white px-3 text-xs font-semibold text-ink ${focusRing}`}
                  >
                    Hủy
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className={`inline-flex min-h-10 w-full items-center justify-center border border-line bg-white px-4 text-xs font-semibold text-ash hover:border-ink hover:text-ink disabled:opacity-50 ${focusRing}`}
                  disabled={isMutating}
                  onClick={() => setConfirmClear(true)}
                >
                  Làm trống giỏ hàng
                </button>
              )}
            </div>
          </aside>
        </div>
      ) : null}
    </section>
  )
}

export default CartPage
