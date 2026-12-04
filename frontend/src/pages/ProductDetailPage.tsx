import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { cartErrorMessage, hasCustomerRole } from '../api/cart.ts'
import {
  CatalogApiError,
  getProduct,
  type ProductDetailResponse,
  type ProductImageResponse,
  type ProductVariantResponse,
} from '../api/catalog.ts'
import { useAuth } from '../auth/auth-context.ts'
import { useCart } from '../cart/cart-context.ts'
import { formatVnd, hasValidSale, isDisplayableImageUrl } from '../components/shop/productDisplay.ts'
import ProductReviews from '../components/shop/ProductReviews.tsx'
import VirtualTryOnModal from '../components/shop/VirtualTryOnModal.tsx'
import WishlistControl from '../components/shop/WishlistControl.tsx'
import {
  activeVariants,
  choiceHasStock,
  colorChoices,
  resolveSelectedVariant,
  selectVariantByColor,
  selectVariantBySize,
  showColorPicker,
  showSizePicker,
  sizeChoices,
  variantInStock,
} from '../components/shop/variantSelection.ts'

type DetailResult =
  | { key: string; status: 'ready'; detail: ProductDetailResponse }
  | { key: string; status: 'missing' }
  | { key: string; status: 'error'; message: string }

const controlFocus =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

function sortImages(images: ProductImageResponse[]): ProductImageResponse[] {
  return [...images].sort((left, right) => {
    const order = (left.sortOrder ?? 0) - (right.sortOrder ?? 0)
    if (order !== 0) {
      return order
    }
    return left.id - right.id
  })
}

function preferredImage(images: ProductImageResponse[]): ProductImageResponse | null {
  return images.find((image) => image.isPrimary === true) ?? images[0] ?? null
}

function descriptionText(value: string | null): string {
  if (value == null || value.trim().length === 0) {
    return 'Sản phẩm chưa có mô tả chi tiết.'
  }
  return value
}

function discountPercent(price: number, effectivePrice: number): number {
  if (price <= 0 || effectivePrice >= price) {
    return 0
  }
  return Math.round(((price - effectivePrice) / price) * 100)
}

function errorMessage(error: unknown): string {
  if (error instanceof CatalogApiError) {
    return error.message
  }
  return 'Không tải được sản phẩm.'
}

function ProductGallery({
  images,
  selectedImage,
  productName,
  salePercent,
  failedImageIds,
  onSelectImage,
  onImageError,
}: {
  images: ProductImageResponse[]
  selectedImage: ProductImageResponse | null
  productName: string
  salePercent: number
  failedImageIds: number[]
  onSelectImage: (imageId: number) => void
  onImageError: (imageId: number) => void
}) {
  const [lightboxOpen, setLightboxOpen] = useState(false)
  const mainUrl = isDisplayableImageUrl(selectedImage?.imageUrl) ? selectedImage.imageUrl : null
  const mainFailed = selectedImage != null && failedImageIds.includes(selectedImage.id)
  const activeIndex = selectedImage ? images.findIndex((img) => img.id === selectedImage.id) : -1
  const canNavigate = images.length > 1 && activeIndex >= 0

  function goPrev() {
    if (!canNavigate) return
    const prevIndex = (activeIndex - 1 + images.length) % images.length
    onSelectImage(images[prevIndex].id)
  }

  function goNext() {
    if (!canNavigate) return
    const nextIndex = (activeIndex + 1) % images.length
    onSelectImage(images[nextIndex].id)
  }

  useEffect(() => {
    if (!lightboxOpen) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setLightboxOpen(false)
      } else if (event.key === 'ArrowLeft' && canNavigate) {
        const prevIndex = (activeIndex - 1 + images.length) % images.length
        onSelectImage(images[prevIndex].id)
      } else if (event.key === 'ArrowRight' && canNavigate) {
        const nextIndex = (activeIndex + 1) % images.length
        onSelectImage(images[nextIndex].id)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [lightboxOpen, canNavigate, activeIndex, images, onSelectImage])

  return (
    <div className="lg:sticky lg:top-6">
      <div className="group relative overflow-hidden border border-line bg-neutral-100">
        {selectedImage && mainUrl && !mainFailed ? (
          <button
            type="button"
            onClick={() => setLightboxOpen(true)}
            aria-label="Phóng to ảnh sản phẩm"
            className={`block w-full cursor-zoom-in ${controlFocus}`}
          >
            <img
              src={mainUrl}
              alt={selectedImage.altText?.trim() || productName}
              onError={() => onImageError(selectedImage.id)}
              className="aspect-[3/4] w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
            />
          </button>
        ) : (
          <div className="flex aspect-[3/4] w-full items-center justify-center bg-line px-4 text-center text-sm text-ash">
            Chưa có ảnh sản phẩm
          </div>
        )}

        {salePercent > 0 ? (
          <span className="pointer-events-none absolute top-3 left-3 bg-neon px-2.5 py-1 text-xs font-bold tracking-wide text-ink">
            −{salePercent}%
          </span>
        ) : null}

        {canNavigate ? (
          <>
            <button
              type="button"
              onClick={goPrev}
              aria-label="Ảnh trước"
              className={`absolute top-1/2 left-3 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center border border-ink bg-white/90 text-lg font-bold text-ink opacity-90 transition-opacity hover:bg-neon ${controlFocus}`}
            >
              ‹
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Ảnh tiếp theo"
              className={`absolute top-1/2 right-3 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center border border-ink bg-white/90 text-lg font-bold text-ink opacity-90 transition-opacity hover:bg-neon ${controlFocus}`}
            >
              ›
            </button>
          </>
        ) : null}

        {images.length > 1 && activeIndex >= 0 ? (
          <span className="pointer-events-none absolute right-3 bottom-3 bg-ink/80 px-2.5 py-1 text-xs font-medium text-white">
            {activeIndex + 1} / {images.length}
          </span>
        ) : null}
      </div>

      {lightboxOpen && selectedImage && mainUrl && !mainFailed ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Xem ảnh ${productName}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/85 p-4"
          onClick={() => setLightboxOpen(false)}
        >
          <div className="relative flex max-h-[90vh] max-w-4xl items-center justify-center" onClick={(e) => e.stopPropagation()}>
            <img
              src={mainUrl}
              alt={selectedImage.altText?.trim() || productName}
              className="max-h-[88vh] w-auto max-w-full border border-white/20 object-contain"
            />
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              aria-label="Đóng xem ảnh"
              className={`absolute top-3 right-3 inline-flex h-10 items-center bg-white px-3 text-xs font-semibold text-ink hover:bg-neon ${controlFocus}`}
            >
              Đóng
            </button>
            {canNavigate ? (
              <>
                <button
                  type="button"
                  onClick={goPrev}
                  aria-label="Ảnh trước"
                  className={`absolute top-1/2 left-3 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center bg-white text-xl font-bold text-ink hover:bg-neon ${controlFocus}`}
                >
                  ‹
                </button>
                <button
                  type="button"
                  onClick={goNext}
                  aria-label="Ảnh tiếp theo"
                  className={`absolute top-1/2 right-3 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center bg-white text-xl font-bold text-ink hover:bg-neon ${controlFocus}`}
                >
                  ›
                </button>
              </>
            ) : null}
          </div>
        </div>
      ) : null}

      {images.length > 1 ? (
        <div className="mt-3 grid grid-cols-4 gap-2.5 sm:grid-cols-5">
          {images.map((image) => {
            const thumbUrl = isDisplayableImageUrl(image.imageUrl) ? image.imageUrl : null
            const thumbFailed = failedImageIds.includes(image.id)
            const selected = selectedImage?.id === image.id
            return (
              <button
                key={image.id}
                type="button"
                aria-pressed={selected}
                aria-label={image.altText?.trim() || productName}
                onClick={() => onSelectImage(image.id)}
                className={`overflow-hidden border bg-neutral-100 transition-all ${
                  selected
                    ? 'border-ink ring-2 ring-ink'
                    : 'border-line opacity-75 hover:border-ash hover:opacity-100'
                } ${controlFocus}`}
              >
                {thumbUrl && !thumbFailed ? (
                  <img
                    src={thumbUrl}
                    alt=""
                    loading="lazy"
                    onError={() => onImageError(image.id)}
                    className="aspect-[3/4] w-full object-cover"
                  />
                ) : (
                  <span className="flex aspect-[3/4] items-center justify-center px-1 text-center text-[11px] text-ash">
                    Không có ảnh
                  </span>
                )}
              </button>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}

function PurchasePanel({
  variant,
  inStock,
  product,
  onOpenTryOn,
}: {
  variant: ProductVariantResponse | null
  inStock: boolean
  product: {
    id: number
    name: string
    slug: string
    primaryImageUrl: string | null
    effectivePrice: number
  }
  onOpenTryOn: () => void
}) {
  const { user, isInitializing } = useAuth()
  const { addItem, isMutating } = useCart()
  const max =
    variant != null && typeof variant.stockQuantity === 'number' && variant.stockQuantity > 0
      ? variant.stockQuantity
      : 0
  const [draft, setDraft] = useState<{ variantId: number; quantity: number } | null>(null)
  const [feedback, setFeedback] = useState<{ variantId: number; kind: 'ok' | 'error'; text: string } | null>(null)
  const stored = draft && variant && draft.variantId === variant.id ? draft.quantity : 1
  const quantity = max > 0 ? Math.min(Math.max(stored, 1), max) : 1
  const visibleFeedback = feedback && variant && feedback.variantId === variant.id ? feedback : null
  const canAdd = variant != null && inStock && quantity >= 1 && quantity <= max
  const isNonCustomer = Boolean(user && !hasCustomerRole(user.roles))

  function changeQuantity(next: number) {
    if (!variant || max < 1) {
      return
    }
    setDraft({ variantId: variant.id, quantity: Math.min(Math.max(next, 1), max) })
  }

  async function submit() {
    if (!variant || !canAdd || isMutating || isInitializing) {
      return
    }
    setFeedback(null)
    try {
      const applied = await addItem(variant.id, quantity, {
        sku: variant.sku ?? '',
        product: {
          id: product.id,
          name: product.name,
          slug: product.slug,
          primaryImageUrl: product.primaryImageUrl,
        },
        size: variant.size ?? null,
        color: variant.color ?? null,
        unitPrice: product.effectivePrice,
        stockQuantity: variant.stockQuantity ?? null,
        available: inStock,
      })
      if (applied) {
        setFeedback({ variantId: variant.id, kind: 'ok', text: 'Đã thêm vào giỏ hàng.' })
      }
    } catch (caught) {
      setFeedback({
        variantId: variant.id,
        kind: 'error',
        text: cartErrorMessage(caught, 'Không thêm được sản phẩm vào giỏ.'),
      })
    }
  }

  return (
    <div className="mt-6 space-y-4 border-t border-line pt-6">
      {isNonCustomer ? (
        <p className="border border-line bg-neutral-50 px-4 py-3 text-sm text-ash">
          Chức năng giỏ hàng chỉ dành cho tài khoản khách hàng.
        </p>
      ) : (
        <div>
          <label htmlFor="product-quantity" className="block text-xs font-semibold uppercase tracking-wide text-ash">
            Số lượng
          </label>
          <div className="mt-2.5 flex flex-col gap-3 sm:flex-row sm:items-stretch">
            <div className="inline-flex h-12 shrink-0 items-center border border-ink bg-white">
              <button
                type="button"
                className={`inline-flex h-full w-11 items-center justify-center text-lg text-ink hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-40 ${controlFocus}`}
                aria-label="Giảm số lượng"
                disabled={!canAdd || quantity <= 1 || isMutating}
                onClick={() => changeQuantity(quantity - 1)}
              >
                −
              </button>
              <input
                id="product-quantity"
                inputMode="numeric"
                value={String(quantity)}
                disabled={!canAdd || isMutating}
                onChange={(event) => {
                  if (!variant) {
                    return
                  }
                  const digits = event.target.value.replace(/[^\d]/g, '')
                  const parsed = Number(digits)
                  if (digits.length === 0 || !Number.isInteger(parsed)) {
                    setDraft({ variantId: variant.id, quantity: 1 })
                    return
                  }
                  changeQuantity(parsed)
                }}
                className={`h-full w-14 border-x border-line text-center text-sm font-semibold text-ink ${controlFocus}`}
              />
              <button
                type="button"
                className={`inline-flex h-full w-11 items-center justify-center text-lg text-ink hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-40 ${controlFocus}`}
                aria-label="Tăng số lượng"
                disabled={!canAdd || quantity >= max || isMutating}
                onClick={() => changeQuantity(quantity + 1)}
              >
                +
              </button>
            </div>

            <button
              type="button"
              className={`inline-flex min-h-12 flex-1 items-center justify-center bg-neon px-6 text-sm font-semibold text-ink transition-colors hover:bg-neon/80 disabled:cursor-not-allowed disabled:bg-line disabled:text-ash ${controlFocus}`}
              disabled={!canAdd || isMutating || isInitializing}
              onClick={() => void submit()}
            >
              {!inStock ? 'Tạm hết hàng' : isMutating ? 'Đang thêm vào giỏ...' : 'Thêm vào giỏ hàng'}
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onOpenTryOn}
          className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 border border-ink bg-white px-5 text-sm font-semibold text-ink transition-colors hover:bg-neutral-100 sm:flex-none ${controlFocus}`}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M12 3l1.9 4.2L18 9l-4.1 1.8L12 15l-1.9-4.2L6 9l4.1-1.8L12 3z" />
            <path d="M5 19l1-2 2-1-2-1-1-2-1 2-2 1 2 1 1 2z" />
          </svg>
          Thử đồ bằng AI
        </button>

        <div className="[&>button]:mt-0 [&>p]:mt-0">
          <WishlistControl productId={product.id} variant="label" />
        </div>
      </div>

      {visibleFeedback ? (
        <div
          className={`border px-4 py-3 text-sm ${
            visibleFeedback.kind === 'error' ? 'border-ink bg-sun/40 text-ink' : 'border-ink bg-neon/20 text-ink'
          }`}
          role={visibleFeedback.kind === 'error' ? 'alert' : 'status'}
        >
          {visibleFeedback.text}{' '}
          {visibleFeedback.kind === 'ok' ? (
            <Link to="/cart" className={`font-semibold underline underline-offset-4 ${controlFocus}`}>
              Xem giỏ hàng
            </Link>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

function ProductDetailPage() {
  const slug = useParams().slug ?? ''
  const [reloadKey, setReloadKey] = useState(0)
  const [result, setResult] = useState<DetailResult | null>(null)
  const [selection, setSelection] = useState<{ slug: string; variantId: number } | null>(null)
  const [imageSelection, setImageSelection] = useState<{ slug: string; imageId: number } | null>(null)
  const [failedImageIds, setFailedImageIds] = useState<number[]>([])
  const [tryOnOpen, setTryOnOpen] = useState(false)
  const requestKey = `${slug}\n${reloadKey}`
  const visible = result?.key === requestKey ? result : null

  useEffect(() => {
    if (slug.length === 0) {
      return
    }
    const controller = new AbortController()
    const key = requestKey
    getProduct(slug, controller.signal)
      .then((detail) => {
        if (controller.signal.aborted) {
          return
        }
        setResult({ key, status: 'ready', detail })
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return
        }
        if (error instanceof CatalogApiError && error.status === 404) {
          setResult({ key, status: 'missing' })
          return
        }
        setResult({ key, status: 'error', message: errorMessage(error) })
      })
    return () => controller.abort()
  }, [slug, requestKey])

  if (slug.length === 0 || visible?.status === 'missing') {
    return (
      <section className="mx-auto max-w-5xl px-4 py-12 md:px-6 md:py-16">
        <div className="border border-line p-8">
          <h1 className="text-2xl font-semibold tracking-tight text-ink md:text-3xl">Không tìm thấy sản phẩm</h1>
          <p className="mt-3 max-w-xl text-sm leading-6 text-ash">
            Sản phẩm này hiện không có trong danh mục công khai hoặc đã ngừng kinh doanh.
          </p>
          <Link
            to="/shop"
            className={`mt-6 inline-flex min-h-11 items-center bg-neon px-6 text-sm font-semibold text-ink hover:bg-neon/80 ${controlFocus}`}
          >
            Quay lại cửa hàng
          </Link>
        </div>
      </section>
    )
  }

  if (visible === null) {
    return (
      <section className="mx-auto max-w-7xl px-4 py-12 md:px-6 md:py-16">
        <div className="border border-line p-8 text-center">
          <p className="text-sm text-ash">Đang tải thông tin sản phẩm...</p>
        </div>
      </section>
    )
  }

  if (visible.status === 'error') {
    return (
      <section className="mx-auto max-w-7xl px-4 py-12 md:px-6 md:py-16">
        <div className="border border-ink p-6" role="alert">
          <p className="text-sm text-ink">{visible.message}</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setReloadKey((value) => value + 1)}
              className={`inline-flex min-h-11 items-center bg-neon px-5 text-sm font-semibold text-ink hover:bg-neon/80 ${controlFocus}`}
            >
              Thử lại
            </button>
            <Link
              to="/shop"
              className={`inline-flex min-h-11 items-center border border-ink px-5 text-sm font-semibold text-ink ${controlFocus}`}
            >
              Quay lại cửa hàng
            </Link>
          </div>
        </div>
      </section>
    )
  }

  const product = visible.detail.product
  const variants = activeVariants(visible.detail.variants)
  const images = sortImages(visible.detail.images)
  const selectedVariant = resolveSelectedVariant(variants, slug, selection)
  const selectedImage =
    (imageSelection?.slug === slug ? images.find((image) => image.id === imageSelection.imageId) : null) ??
    preferredImage(images)
  const colors = colorChoices(variants)
  const sizes = sizeChoices(variants, selectedVariant)
  const onSale = hasValidSale(product.price, product.salePrice)
  const salePercent = onSale ? discountPercent(product.price, product.effectivePrice) : 0
  const inStock = selectedVariant != null && variantInStock(selectedVariant)
  const mainUrl = isDisplayableImageUrl(selectedImage?.imageUrl) ? selectedImage.imageUrl : null
  const mainFailed = selectedImage != null && failedImageIds.includes(selectedImage.id)
  const stockCount =
    selectedVariant != null && typeof selectedVariant.stockQuantity === 'number' ? selectedVariant.stockQuantity : null

  function chooseColor(colorId: number | null) {
    const next = selectVariantByColor(variants, selectedVariant, colorId)
    if (next) {
      setSelection({ slug, variantId: next.id })
    }
  }

  function chooseSize(sizeId: number | null) {
    const next = selectVariantBySize(variants, selectedVariant, sizeId)
    if (next) {
      setSelection({ slug, variantId: next.id })
    }
  }

  return (
    <section className="mx-auto max-w-7xl px-4 py-8 md:px-6 md:py-12">
      {/* Breadcrumb */}
      <nav aria-label="Đường dẫn" className="border-b border-line pb-4 text-xs font-medium text-ash">
        <ol className="flex flex-wrap items-center gap-2">
          <li>
            <Link to="/" className={`hover:text-ink hover:underline ${controlFocus}`}>
              Trang chủ
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li>
            <Link to="/shop" className={`hover:text-ink hover:underline ${controlFocus}`}>
              Sản phẩm
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li>{product.category.name}</li>
          <li aria-hidden="true">/</li>
          <li className="font-semibold text-ink">{product.name}</li>
        </ol>
      </nav>

      {/* Main 2-column Product Section */}
      <div className="mt-8 grid gap-8 lg:grid-cols-12 lg:items-start lg:gap-12">
        {/* Left: Gallery */}
        <div className="lg:col-span-6">
          <ProductGallery
            images={images}
            selectedImage={selectedImage}
            productName={product.name}
            salePercent={salePercent}
            failedImageIds={failedImageIds}
            onSelectImage={(imageId) => setImageSelection({ slug, imageId })}
            onImageError={(imageId) =>
              setFailedImageIds((current) => (current.includes(imageId) ? current : [...current, imageId]))
            }
          />
        </div>

        {/* Right: Info & Purchase Controls */}
        <div className="min-w-0 lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wide text-ash">
              <span className="border border-line bg-neutral-50 px-2.5 py-1 text-ink">{product.brand.name}</span>
              <span>·</span>
              <span>{product.category.name}</span>
            </div>
            {selectedVariant?.sku ? (
              <span className="text-xs text-ash">SKU: {selectedVariant.sku}</span>
            ) : null}
          </div>

          <h1 className="mt-3 text-2xl font-semibold tracking-tight text-ink md:text-3xl lg:text-4xl">
            {product.name}
          </h1>

          {/* Price & Stock Box */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border border-line bg-neutral-50/80 p-4">
            <div>
              <div className="flex flex-wrap items-baseline gap-3">
                <span className="text-2xl font-bold text-ink md:text-3xl">{formatVnd(product.effectivePrice)}</span>
                {onSale ? (
                  <span className="text-sm text-ash line-through">{formatVnd(product.price)}</span>
                ) : null}
              </div>
              {onSale ? (
                <p className="mt-1 text-xs font-semibold text-ink">
                  Tiết kiệm {formatVnd(product.price - product.effectivePrice)} ({salePercent}%)
                </p>
              ) : null}
            </div>

            <div className="text-right">
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold ${
                  inStock ? 'border border-ink bg-white text-ink' : 'bg-sun text-ink'
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${inStock ? 'bg-neon ring-1 ring-ink' : 'bg-ink'}`} aria-hidden="true" />
                {inStock
                  ? stockCount != null
                    ? `Còn ${stockCount} sản phẩm`
                    : 'Còn hàng'
                  : 'Hết hàng'}
              </span>
            </div>
          </div>

          {/* Color Picker */}
          {showColorPicker(variants) ? (
            <div className="mt-6">
              <p id="product-color-label" className="text-xs font-semibold uppercase tracking-wide text-ash">
                Màu sắc
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2" role="group" aria-labelledby="product-color-label">
                {colors.map((choice) => {
                  const selected = (selectedVariant?.color?.id ?? null) === choice.id
                  const available = choiceHasStock(variants, selectedVariant, 'color', choice.id)
                  return (
                    <button
                      key={String(choice.id)}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => chooseColor(choice.id)}
                      className={`inline-flex min-h-11 items-center gap-2 border px-3.5 text-sm transition-colors ${
                        selected
                          ? 'border-ink bg-neon/30 font-semibold text-ink ring-1 ring-ink'
                          : available
                            ? 'border-line bg-white text-ink hover:border-ink'
                            : 'border-line bg-neutral-50 text-ash/60 line-through'
                      } ${controlFocus}`}
                    >
                      {choice.swatch ? (
                        <span
                          className="h-4 w-4 shrink-0 border border-ink/20"
                          style={{ backgroundColor: choice.swatch }}
                          aria-hidden="true"
                        />
                      ) : null}
                      {choice.label}
                    </button>
                  )
                })}
              </div>
            </div>
          ) : null}

          {/* Size Picker */}
          {showSizePicker(variants) ? (
            <div className="mt-6">
              <p id="product-size-label" className="text-xs font-semibold uppercase tracking-wide text-ash">
                Kích thước
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2" role="group" aria-labelledby="product-size-label">
                {sizes.map((choice) => {
                  const selected = (selectedVariant?.size?.id ?? null) === choice.id
                  const available = choiceHasStock(variants, selectedVariant, 'size', choice.id)
                  return (
                    <button
                      key={String(choice.id)}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => chooseSize(choice.id)}
                      className={`inline-flex min-h-11 min-w-12 items-center justify-center border px-3.5 text-sm transition-colors ${
                        selected
                          ? 'border-ink bg-ink font-semibold text-white'
                          : available
                            ? 'border-line bg-white text-ink hover:border-ink'
                            : 'border-line bg-neutral-50 text-ash/60 line-through'
                      } ${controlFocus}`}
                    >
                      {choice.label}
                    </button>
                  )
                })}
              </div>
            </div>
          ) : null}

          {/* Quantity, Add to Cart, AI Try-On, Wishlist */}
          <PurchasePanel
            variant={selectedVariant}
            inStock={inStock}
            product={{
              id: product.id,
              name: product.name,
              slug: product.slug,
              primaryImageUrl: preferredImage(images)?.imageUrl ?? null,
              effectivePrice: product.effectivePrice,
            }}
            onOpenTryOn={() => setTryOnOpen(true)}
          />

          {/* Store Guarantees */}
          <div className="mt-6 grid grid-cols-1 gap-2.5 border-t border-line pt-6 sm:grid-cols-3">
            <div className="border border-line bg-neutral-50/60 p-3">
              <p className="text-xs font-semibold text-ink">Đổi trả 7 ngày</p>
              <p className="mt-0.5 text-[11px] text-ash">Hỗ trợ đổi size miễn phí</p>
            </div>
            <div className="border border-line bg-neutral-50/60 p-3">
              <p className="text-xs font-semibold text-ink">Giao hàng toàn quốc</p>
              <p className="mt-0.5 text-[11px] text-ash">Kiểm tra trước khi nhận</p>
            </div>
            <div className="border border-line bg-neutral-50/60 p-3">
              <p className="text-xs font-semibold text-ink">Thanh toán linh hoạt</p>
              <p className="mt-0.5 text-[11px] text-ash">COD hoặc VNPay trực tuyến</p>
            </div>
          </div>

          <div className="mt-5">
            <Link
              to="/shop"
              className={`inline-flex min-h-10 items-center text-xs font-semibold text-ink underline underline-offset-4 hover:text-ash ${controlFocus}`}
            >
              ← Quay lại danh sách sản phẩm
            </Link>
          </div>
        </div>
      </div>

      {/* Product Description Block */}
      <section aria-labelledby="product-description-heading" className="mt-12 border-t border-line pt-10">
        <div className="border border-line bg-white p-6 md:p-8">
          <h2 id="product-description-heading" className="text-lg font-semibold text-ink md:text-xl">
            Mô tả sản phẩm
          </h2>
          <p className="mt-4 max-w-4xl text-sm leading-7 whitespace-pre-line text-ash">
            {descriptionText(product.description)}
          </p>
        </div>
      </section>

      <VirtualTryOnModal
        key={product.id}
        open={tryOnOpen}
        onClose={() => setTryOnOpen(false)}
        productName={product.name}
        tryOnKeywords={product.tryOnKeywords}
        categoryName={product.category.name}
        productImages={images}
        initialImageUrl={mainUrl && !mainFailed ? mainUrl : null}
      />

      {/* Customer Reviews */}
      <ProductReviews productId={product.id} slug={product.slug} />
    </section>
  )
}

export default ProductDetailPage
