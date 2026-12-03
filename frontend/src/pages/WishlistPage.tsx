import { useState } from 'react'
import { Link } from 'react-router'
import { hasCustomerRole } from '../api/cart.ts'
import { wishlistErrorMessage, type WishlistItemResponse } from '../api/wishlist.ts'
import { useAuth } from '../auth/auth-context.ts'
import AccountShell from '../components/account/AccountShell.tsx'
import { formatVnd, hasValidSale, isDisplayableImageUrl } from '../components/shop/productDisplay.ts'
import { useWishlist } from '../wishlist/wishlist-context.ts'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

function WishlistLine({
  item,
  pending,
  onRemove,
}: {
  item: WishlistItemResponse
  pending: boolean
  onRemove: (productId: number) => Promise<void>
}) {
  const [failedImage, setFailedImage] = useState(false)
  const imageUrl = isDisplayableImageUrl(item.primaryImageUrl) ? item.primaryImageUrl : null
  const onSale = hasValidSale(item.price, item.salePrice)

  return (
    <article className="flex gap-4 border border-line bg-white p-4 transition-colors hover:border-ink">
      <div className="h-28 w-22 shrink-0 overflow-hidden border border-line bg-neutral-100">
        {imageUrl && !failedImage ? (
          <img
            src={imageUrl}
            alt={item.name}
            onError={() => setFailedImage(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center px-2 text-center text-[11px] text-ash">
            Chưa có ảnh
          </div>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col justify-between">
        <div>
          {item.available ? (
            <h2 className="truncate text-sm font-semibold text-ink">
              <Link to={`/shop/${encodeURIComponent(item.slug)}`} className={`hover:underline ${focusRing}`}>
                {item.name}
              </Link>
            </h2>
          ) : (
            <h2 className="truncate text-sm font-semibold text-ink">{item.name}</h2>
          )}

          <div className="mt-1.5 flex flex-wrap items-baseline gap-2">
            <span className="text-sm font-bold text-ink">{formatVnd(item.effectivePrice)}</span>
            {onSale ? <span className="text-xs text-ash line-through">{formatVnd(item.price)}</span> : null}
          </div>

          {item.available && !item.inStock ? (
            <span className="mt-1.5 inline-block bg-sun px-2 py-0.5 text-[11px] font-semibold text-ink">
              Hết hàng
            </span>
          ) : null}
          {!item.available ? (
            <span className="mt-1.5 inline-block bg-sun px-2 py-0.5 text-[11px] font-semibold text-ink">
              Không khả dụng
            </span>
          ) : null}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-3">
          {item.available ? (
            <Link
              to={`/shop/${encodeURIComponent(item.slug)}`}
              className={`inline-flex min-h-9 items-center border border-ink px-3 text-xs font-semibold text-ink hover:bg-neon ${focusRing}`}
            >
              Xem sản phẩm
            </Link>
          ) : null}
          <button
            type="button"
            className={`inline-flex min-h-9 items-center text-xs font-semibold text-ash underline hover:text-ink disabled:opacity-50 ${focusRing}`}
            disabled={pending}
            onClick={() => void onRemove(item.productId)}
          >
            {pending ? 'Đang bỏ...' : 'Bỏ yêu thích'}
          </button>
        </div>
      </div>
    </article>
  )
}

function WishlistPage() {
  const { user, isInitializing } = useAuth()
  const { wishlist, phase, error, reload, removeProduct, isPending } = useWishlist()
  const [actionError, setActionError] = useState<string | null>(null)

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
      <section className="mx-auto max-w-6xl px-4 py-12 md:px-6 md:py-16">
        <div className="mx-auto max-w-xl border border-dashed border-line bg-neutral-50/60 p-8 text-center md:p-12">
          <h1 className="text-2xl font-semibold tracking-tight text-ink md:text-3xl">Danh sách yêu thích</h1>
          <p className="mt-2.5 text-sm leading-6 text-ash">
            Đăng nhập để lưu và xem lại những sản phẩm bạn yêu thích trên mọi thiết bị.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              to="/login"
              state={{ from: '/wishlist' }}
              className={`inline-flex min-h-11 items-center bg-neon px-6 text-sm font-semibold text-ink hover:bg-neon/80 ${focusRing}`}
            >
              Đăng nhập
            </Link>
            <Link
              to="/shop"
              className={`inline-flex min-h-11 items-center border border-ink bg-white px-6 text-sm font-semibold text-ink hover:bg-neutral-100 ${focusRing}`}
            >
              Khám phá sản phẩm
            </Link>
          </div>
        </div>
      </section>
    )
  }

  if (!hasCustomerRole(user.roles)) {
    return (
      <AccountShell activeTab="wishlist" title="Sản phẩm yêu thích">
        <div className="border border-line bg-neutral-50/70 p-6">
          <p className="text-sm leading-6 text-ash">
            Danh sách yêu thích dành cho tài khoản khách hàng. Phiên đăng nhập của {user.fullName} vẫn được giữ nguyên.
          </p>
          <Link
            to="/shop"
            className={`mt-4 inline-flex min-h-10 items-center bg-neon px-5 text-xs font-semibold text-ink ${focusRing}`}
          >
            Xem sản phẩm
          </Link>
        </div>
      </AccountShell>
    )
  }

  async function commitRemove(productId: number) {
    setActionError(null)
    try {
      await removeProduct(productId)
    } catch (caught) {
      setActionError(wishlistErrorMessage(caught, 'Không bỏ được yêu thích.'))
    }
  }

  const message = actionError ?? error

  return (
    <AccountShell
      activeTab="wishlist"
      title="Sản phẩm yêu thích"
      action={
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
      }
    >
      {message ? (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border border-ink bg-sun/30 p-4" role="alert">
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

      {phase === 'loading' ? (
        <div className="border border-line bg-white p-8 text-center">
          <p className="text-sm text-ash">Đang tải danh sách yêu thích...</p>
        </div>
      ) : null}

      {phase === 'unknown' ? (
        <div className="border border-line bg-white p-6">
          <p className="text-sm text-ink">Chưa xác định được danh sách yêu thích.</p>
        </div>
      ) : null}

      {phase === 'ready' && wishlist && wishlist.items.length === 0 ? (
        <div className="border border-dashed border-line bg-neutral-50/50 p-8 text-center md:p-12">
          <p className="text-base font-semibold text-ink">Danh sách yêu thích đang trống</p>
          <p className="mt-1.5 text-sm text-ash">Nhấn biểu tượng trái tim ở sản phẩm để lưu vào đây.</p>
          <Link
            to="/shop"
            className={`mt-5 inline-flex min-h-11 items-center bg-neon px-6 text-sm font-semibold text-ink hover:bg-neon/80 ${focusRing}`}
          >
            Khám phá sản phẩm
          </Link>
        </div>
      ) : null}

      {phase === 'ready' && wishlist && wishlist.items.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {wishlist.items.map((item) => (
            <WishlistLine
              key={item.productId}
              item={item}
              pending={isPending(item.productId)}
              onRemove={commitRemove}
            />
          ))}
        </div>
      ) : null}
    </AccountShell>
  )
}

export default WishlistPage
