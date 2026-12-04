import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import {
  CatalogApiError,
  getProduct,
  listCategories,
  listProducts,
  type CategoryResponse,
  type ProductCardResponse,
} from '../api/catalog.ts'
import {
  formatTryOnMeta,
  inferTryOnCategory,
  runVirtualTryOn,
  TryOnApiError,
  type TryOnCategory,
  type TryOnQuality,
} from '../api/tryon.ts'
import { formatVnd, isDisplayableImageUrl } from '../components/shop/productDisplay.ts'
import PersonImageDropzone from '../components/shop/PersonImageDropzone.tsx'
import TryOnHistoryStrip, { type TryOnHistoryItem } from '../components/shop/TryOnHistoryStrip.tsx'

const PAGE_SIZE = 12
const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

function VirtualTryOnPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const initialProductSlug = searchParams.get('product') ?? ''

  const [personFile, setPersonFile] = useState<File | null>(null)
  const [personPreview, setPersonPreview] = useState<string | null>(null)

  const [selectedProduct, setSelectedProduct] = useState<ProductCardResponse | null>(null)
  const [selectedGarmentUrl, setSelectedGarmentUrl] = useState<string | null>(null)
  const [category, setCategory] = useState<TryOnCategory>('upper')
  const [quality, setQuality] = useState<TryOnQuality>('standard')

  const [categories, setCategories] = useState<CategoryResponse[]>([])
  const [products, setProducts] = useState<ProductCardResponse[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCatSlug, setSelectedCatSlug] = useState('')
  const [page, setPage] = useState(0)
  const [totalPages, setTotalPages] = useState(0)

  const [catalogReloadKey, setCatalogReloadKey] = useState(0)
  const [catalogResult, setCatalogResult] = useState<
    | { key: string; status: 'ready'; products: ProductCardResponse[]; page: number; totalPages: number; totalElements: number }
    | { key: string; status: 'error'; error: string }
    | null
  >(null)

  const [isLoading, setIsLoading] = useState(false)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [cooldownSeconds, setCooldownSeconds] = useState(0)
  const [resultUrl, setResultUrl] = useState<string | null>(null)
  const [resultMeta, setResultMeta] = useState<string | null>(null)
  const [history, setHistory] = useState<TryOnHistoryItem[]>([])
  const [activeHistoryId, setActiveHistoryId] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const catalogSectionRef = useRef<HTMLDivElement | null>(null)

  function scrollToCatalog() {
    catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const selectCatalogProduct = useCallback(
    (product: ProductCardResponse, syncUrl = true) => {
      setSelectedProduct(product)
      setCategory(inferTryOnCategory(product.category.name, product.name))
      setSelectedGarmentUrl(isDisplayableImageUrl(product.primaryImageUrl) ? product.primaryImageUrl : null)
      setErrorMsg(null)
      if (syncUrl) {
        setSearchParams({ product: product.slug }, { replace: true })
      }
      getProduct(product.slug)
        .then((detail) => {
          const firstValid =
            detail.images.find((img) => img.isPrimary && isDisplayableImageUrl(img.imageUrl)) ??
            detail.images.find((img) => isDisplayableImageUrl(img.imageUrl))
          if (firstValid?.imageUrl) {
            setSelectedGarmentUrl(firstValid.imageUrl)
          }
        })
        .catch(() => {
          // Keep primaryImageUrl from list card
        })
    },
    [setSearchParams],
  )

  const catalogKey = `${page}\n${searchQuery.trim()}\n${selectedCatSlug}\n${catalogReloadKey}`
  const visibleCatalog = catalogResult?.key === catalogKey ? catalogResult : null
  const catalogStatus = visibleCatalog === null ? 'loading' : visibleCatalog.status
  const catalogError = visibleCatalog?.status === 'error' ? visibleCatalog.error : null
  const activeProducts = visibleCatalog?.status === 'ready' ? visibleCatalog.products : products
  const activeTotalPages = visibleCatalog?.status === 'ready' ? visibleCatalog.totalPages : totalPages

  useEffect(() => {
    const controller = new AbortController()
    listCategories(controller.signal)
      .then((cats) => setCategories(cats))
      .catch(() => {
        setCategories([])
      })

    if (initialProductSlug) {
      getProduct(initialProductSlug, controller.signal)
        .then((detail) => {
          const p = detail.product
          const primary =
            detail.images.find((img) => img.isPrimary && isDisplayableImageUrl(img.imageUrl)) ??
            detail.images.find((img) => isDisplayableImageUrl(img.imageUrl))
          const card: ProductCardResponse = {
            id: p.id,
            name: p.name,
            slug: p.slug,
            price: p.price,
            salePrice: p.salePrice,
            effectivePrice: p.effectivePrice,
            category: p.category,
            brand: p.brand,
            primaryImageUrl: primary?.imageUrl ?? null,
            featured: p.featured,
            inStock: true,
          }
          setSelectedProduct(card)
          setSelectedGarmentUrl(primary?.imageUrl ?? null)
          setCategory(inferTryOnCategory(p.category.name, p.name))
        })
        .catch(() => {
          // Ignore invalid slug query param
        })
    }

    return () => controller.abort()
  }, [initialProductSlug])

  useEffect(() => {
    const controller = new AbortController()
    const key = catalogKey
    listProducts(
      {
        q: searchQuery.trim() || undefined,
        category: selectedCatSlug || undefined,
        page,
        size: PAGE_SIZE,
      },
      controller.signal,
    )
      .then((res) => {
        if (controller.signal.aborted) {
          return
        }
        setProducts(res.content)
        setTotalPages(res.totalPages)
        setCatalogResult({
          key,
          status: 'ready',
          products: res.content,
          page: res.page,
          totalPages: res.totalPages,
          totalElements: res.totalElements,
        })
      })
      .catch((caught: unknown) => {
        if (controller.signal.aborted) {
          return
        }
        setCatalogResult({
          key,
          status: 'error',
          error:
            caught instanceof CatalogApiError
              ? caught.message
              : 'Không kết nối được Backend cửa hàng (cổng 8080).',
        })
      })
    return () => controller.abort()
  }, [catalogKey, page, searchQuery, selectedCatSlug])

  useEffect(() => {
    if (!isLoading) {
      return
    }
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1)
    }, 1000)
    return () => window.clearInterval(timer)
  }, [isLoading])

  useEffect(() => {
    if (cooldownSeconds <= 0) {
      return
    }
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [cooldownSeconds])

  useEffect(() => {
    return () => abortRef.current?.abort()
  }, [])

  function handlePersonFile(file: File) {
    if (personPreview) {
      URL.revokeObjectURL(personPreview)
    }
    setPersonFile(file)
    setPersonPreview(URL.createObjectURL(file))
    setErrorMsg(null)
  }

  async function handleReuseResultAsPerson() {
    if (!resultUrl) {
      return
    }
    try {
      const res = await fetch(resultUrl)
      const blob = await res.blob()
      const file = new File([blob], 'tryon-model.png', { type: blob.type || 'image/png' })
      handlePersonFile(file)
    } catch {
      setErrorMsg('Không thể dùng ảnh kết quả làm ảnh đầu vào.')
    }
  }

  async function handleGenerate() {
    if (!personFile) {
      setErrorMsg('Vui lòng tải ảnh người mẫu của bạn lên trước khi thử đồ.')
      return
    }
    if (!selectedProduct || !selectedGarmentUrl) {
      setErrorMsg('Vui lòng chọn một sản phẩm có ảnh từ danh sách cửa hàng bên dưới.')
      return
    }

    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    setElapsedSeconds(0)
    setIsLoading(true)
    setErrorMsg(null)
    setResultUrl(null)
    setResultMeta(null)
    setActiveHistoryId(null)

    try {
      const response = await runVirtualTryOn({
        personImage: personFile,
        garmentImageUrl: selectedGarmentUrl,
        category,
        quality,
        engine: 'auto',
        garmentDescription: selectedProduct.tryOnKeywords?.trim() || selectedProduct.name,
        signal: controller.signal,
      })
      const meta = formatTryOnMeta(response.elapsedSec, response.cached)
      const entry: TryOnHistoryItem = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        imageDataUrl: response.imageDataUrl,
        productName: selectedProduct.name,
        garmentUrl: selectedGarmentUrl,
        category,
        quality,
        elapsedSec: response.elapsedSec,
        cached: response.cached,
      }
      setResultUrl(response.imageDataUrl)
      setResultMeta(meta)
      setHistory((prev) => [entry, ...prev].slice(0, 12))
      setActiveHistoryId(entry.id)
    } catch (caught) {
      if (caught instanceof Error && caught.name === 'AbortError') {
        return
      }
      if (caught instanceof TryOnApiError && caught.retryAfterSeconds && caught.retryAfterSeconds > 0) {
        setCooldownSeconds(caught.retryAfterSeconds)
      }
      setErrorMsg(caught instanceof TryOnApiError ? caught.message : 'Đã xảy ra lỗi khi tạo ảnh thử đồ AI.')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <section className="mx-auto max-w-7xl px-4 py-10 md:px-6 md:py-14">
      <div className="border-b border-line pb-6">
        <h1 className="text-3xl font-semibold tracking-tight text-ink md:text-4xl">Phòng thử đồ thông minh</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-ash">
          Tải ảnh của bạn lên và chọn trang phục yêu thích tại DatSellerShop để xem trước khi đặt mua.
        </p>
      </div>

      {/* Main 3-column workspace */}
      <div className="mt-8 grid gap-6 md:grid-cols-3">
        {/* 1. Ảnh người dùng */}
        <div className="flex flex-col gap-3 border border-line p-4">
          <h2 className="text-sm font-semibold text-ink">1. Ảnh của bạn</h2>
          <PersonImageDropzone
            previewUrl={personPreview}
            disabled={isLoading}
            listenGlobalPaste
            onSelectFile={handlePersonFile}
            onValidationError={(msg) => setErrorMsg(msg)}
          />
        </div>

        {/* 2. Sản phẩm từ Backend */}
        <div className="flex flex-col gap-3 border border-line p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-ink">2. Sản phẩm từ cửa hàng</h2>
            {selectedProduct ? (
              <Link
                to={`/shop/${encodeURIComponent(selectedProduct.slug)}`}
                className={`text-xs font-semibold text-ink underline ${focusRing}`}
              >
                Xem & Mua
              </Link>
            ) : null}
          </div>
          <div className="flex aspect-[3/4] w-full items-center justify-center overflow-hidden bg-line/60">
            {selectedGarmentUrl ? (
              <img
                src={selectedGarmentUrl}
                alt={selectedProduct?.name ?? 'Sản phẩm'}
                className="h-full w-full object-contain"
              />
            ) : (
              <div className="flex flex-col items-center gap-3 px-4 text-center">
                <p className="text-xs leading-5 text-ash">
                  Chọn một sản phẩm trong danh sách cửa hàng bên dưới để thử đồ
                </p>
                <button
                  type="button"
                  onClick={scrollToCatalog}
                  aria-label="Lướt xuống danh sách sản phẩm"
                  className={`inline-flex h-10 w-10 items-center justify-center border border-ink bg-neon text-ink transition-transform hover:translate-y-0.5 hover:bg-neon/80 ${focusRing}`}
                >
                  <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                    <path d="M12 5v14" />
                    <path d="m19 12-7 7-7-7" />
                  </svg>
                </button>
              </div>
            )}
          </div>
          {selectedProduct ? (
            <div className="flex items-baseline justify-between gap-2">
              <p className="truncate text-xs font-semibold text-ink">{selectedProduct.name}</p>
              <p className="shrink-0 text-xs font-medium text-ash">{formatVnd(selectedProduct.effectivePrice)}</p>
            </div>
          ) : (
            <p className="text-xs text-ash">Chưa chọn sản phẩm nào.</p>
          )}
        </div>

        {/* 3. Kết quả AI */}
        <div className="flex flex-col gap-3 border border-line p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-ink">3. Kết quả thử đồ AI</h2>
            {resultMeta ? <span className="text-xs text-ash">{resultMeta}</span> : null}
          </div>
          <div className="flex aspect-[3/4] w-full items-center justify-center overflow-hidden bg-line/60">
            {isLoading ? (
              <div className="flex flex-col items-center gap-3 px-4 text-center">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-ink" />
                <p className="text-xs font-medium text-ink">Đang tạo ảnh thử đồ... {elapsedSeconds}s</p>
                <p className="text-[11px] text-ash">Vui lòng chờ khoảng 15–25 giây</p>
              </div>
            ) : resultUrl ? (
              <img src={resultUrl} alt="Kết quả thử đồ AI" className="h-full w-full object-contain" />
            ) : (
              <p className="px-4 text-center text-xs leading-5 text-ash">
                Ảnh mặc thử sẽ hiển thị tại đây sau khi bạn bấm nút tạo ảnh
              </p>
            )}
          </div>
          {resultUrl ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={isLoading}
                onClick={() => void handleReuseResultAsPerson()}
                className={`inline-flex min-h-10 flex-1 items-center justify-center bg-neon px-3 text-xs font-semibold text-ink hover:bg-neon/80 disabled:opacity-50 ${focusRing}`}
              >
                Dùng ảnh này phối tiếp
              </button>
              <a
                href={resultUrl}
                download={`tryon-${(selectedProduct?.slug ?? 'product').toLowerCase()}.png`}
                className={`inline-flex min-h-10 items-center justify-center border border-ink bg-white px-3 text-xs font-semibold text-ink hover:bg-line ${focusRing}`}
              >
                Tải ảnh
              </a>
            </div>
          ) : (
            <p className="text-[11px] text-ash">Mẹo: Chọn ảnh đứng thẳng, đủ sáng để ảnh mặc thử lên dáng đẹp nhất.</p>
          )}
        </div>
      </div>

      {/* Controls bar */}
      <div className="mt-6 flex flex-wrap items-end gap-4 border border-line bg-white p-4">
        <div className="flex min-w-44 flex-1 flex-col gap-1">
          <label htmlFor="studio-category" className="text-xs font-medium text-ash">
            Loại trang phục
          </label>
          <select
            id="studio-category"
            value={category}
            disabled={isLoading}
            onChange={(event) => setCategory(event.target.value as TryOnCategory)}
            className={`h-11 border border-line bg-white px-3 text-sm text-ink ${focusRing}`}
          >
            <option value="upper">Áo</option>
            <option value="lower">Quần / Chân váy</option>
            <option value="dress">Cả bộ / Đầm liền</option>
          </select>
        </div>

        <div className="flex min-w-56 flex-1 flex-col gap-1">
          <label htmlFor="studio-quality" className="text-xs font-medium text-ash">
            Chất lượng xử lý
          </label>
          <select
            id="studio-quality"
            value={quality}
            disabled={isLoading}
            onChange={(event) => setQuality(event.target.value as TryOnQuality)}
            className={`h-11 border border-line bg-white px-3 text-sm text-ink ${focusRing}`}
          >
            <option value="standard">Tiêu chuẩn (Nhanh ~15s)</option>
            <option value="high">Sắc nét cao (Chi tiết vải ~25s)</option>
          </select>
        </div>

        <button
          type="button"
          disabled={isLoading || cooldownSeconds > 0 || !personFile || !selectedGarmentUrl}
          onClick={() => void handleGenerate()}
          className={`inline-flex min-h-11 w-full items-center justify-center bg-neon px-6 text-sm font-semibold text-ink hover:bg-neon/80 disabled:cursor-not-allowed disabled:bg-line disabled:text-ash sm:w-auto ${focusRing}`}
        >
          {isLoading
            ? `Đang tạo ảnh (${elapsedSeconds}s)...`
            : cooldownSeconds > 0
              ? `Vui lòng đợi (${cooldownSeconds}s)...`
              : 'Bắt đầu thử đồ AI'}
        </button>
      </div>

      {cooldownSeconds > 0 ? (
        <p className="mt-4 border border-ink bg-sun/40 px-4 py-3 text-sm font-medium text-ink" role="alert">
          Hệ thống đang quá tải, vui lòng đợi <span className="font-bold">{cooldownSeconds}s</span> rồi thử lại.
        </p>
      ) : errorMsg ? (
        <p className="mt-4 border border-ink bg-sun/40 px-4 py-3 text-sm text-ink" role="alert">
          {errorMsg}
        </p>
      ) : null}

      <TryOnHistoryStrip
        items={history}
        activeId={activeHistoryId}
        disabled={isLoading}
        onSelect={(item) => {
          setResultUrl(item.imageDataUrl)
          setResultMeta(formatTryOnMeta(item.elapsedSec, item.cached))
          setActiveHistoryId(item.id)
          setErrorMsg(null)
        }}
        onClear={() => {
          setHistory([])
          setActiveHistoryId(null)
        }}
      />

      {/* Backend catalog picker */}
      <div ref={catalogSectionRef} className="mt-12 border-t border-line pt-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-ink">Chọn sản phẩm để thử đồ</h2>
            <p className="mt-1 text-xs text-ash">Chọn một mẫu trang phục bên dưới để mặc thử ngay.</p>
          </div>
          <Link to="/shop" className={`text-sm font-semibold text-ink underline ${focusRing}`}>
            Xem tất cả sản phẩm
          </Link>
        </div>

        {/* Filter bar */}
        <div className="mt-5 flex flex-wrap gap-3">
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => {
              setSearchQuery(event.target.value)
              setPage(0)
            }}
            placeholder="Tìm theo tên sản phẩm..."
            aria-label="Tìm theo tên sản phẩm"
            className={`h-11 min-w-56 flex-1 border border-line bg-white px-3 text-sm text-ink ${focusRing}`}
          />
          <select
            value={selectedCatSlug}
            onChange={(event) => {
              setSelectedCatSlug(event.target.value)
              setPage(0)
            }}
            aria-label="Lọc theo danh mục"
            className={`h-11 min-w-48 border border-line bg-white px-3 text-sm text-ink ${focusRing}`}
          >
            <option value="">Tất cả danh mục</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.slug}>
                {cat.name}
              </option>
            ))}
          </select>
        </div>

        {catalogStatus === 'loading' ? (
          <p className="mt-6 text-sm text-ash">Đang tải danh sách sản phẩm từ Backend...</p>
        ) : catalogStatus === 'error' ? (
          <div className="mt-6 flex flex-wrap items-center gap-3 border border-line p-4" role="alert">
            <p className="text-sm text-ink">{catalogError}</p>
            <button
              type="button"
              onClick={() => setCatalogReloadKey((k) => k + 1)}
              className={`inline-flex min-h-10 items-center bg-neon px-4 text-sm font-semibold text-ink hover:bg-neon/80 ${focusRing}`}
            >
              Thử lại
            </button>
          </div>
        ) : activeProducts.length === 0 ? (
          <p className="mt-6 text-sm text-ash">
            Không tìm thấy sản phẩm nào phù hợp trong hệ thống.
          </p>
        ) : (
          <>
            <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
              {activeProducts.map((product) => {
                const imgUrl = isDisplayableImageUrl(product.primaryImageUrl) ? product.primaryImageUrl : null
                const isSelected = selectedProduct?.id === product.id
                return (
                  <button
                    key={product.id}
                    type="button"
                    disabled={!imgUrl}
                    onClick={() => selectCatalogProduct(product)}
                    className={`flex flex-col border text-left transition ${
                      isSelected ? 'border-2 border-ink bg-neon/15' : 'border-line hover:border-ink'
                    } disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`}
                  >
                    <div className="aspect-[3/4] w-full overflow-hidden bg-line">
                      {imgUrl ? (
                        <img src={imgUrl} alt={product.name} loading="lazy" className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full items-center justify-center text-xs text-ash">Chưa có ảnh</div>
                      )}
                    </div>
                    <div className="p-3">
                      <p className="text-[11px] text-ash">
                        {product.brand.name} · {product.category.name}
                      </p>
                      <p className="mt-0.5 truncate text-sm font-medium text-ink">{product.name}</p>
                      <div className="mt-1 flex items-baseline gap-2">
                        <span className="text-xs font-semibold text-ink">{formatVnd(product.effectivePrice)}</span>
                        {product.salePrice != null && product.salePrice < product.price ? (
                          <span className="text-[11px] text-ash line-through">{formatVnd(product.price)}</span>
                        ) : null}
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>

            {activeTotalPages > 1 ? (
              <div className="mt-6 flex items-center justify-between border-t border-line pt-4 text-sm">
                <span className="text-ash">
                  Trang {page + 1} / {activeTotalPages}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={page <= 0}
                    onClick={() => setPage((prev) => Math.max(0, prev - 1))}
                    className={`inline-flex min-h-10 items-center border border-ink px-4 font-medium text-ink disabled:border-line disabled:text-ash ${focusRing}`}
                  >
                    Trước
                  </button>
                  <button
                    type="button"
                    disabled={page + 1 >= activeTotalPages}
                    onClick={() => setPage((prev) => prev + 1)}
                    className={`inline-flex min-h-10 items-center border border-ink px-4 font-medium text-ink disabled:border-line disabled:text-ash ${focusRing}`}
                  >
                    Sau
                  </button>
                </div>
              </div>
            ) : null}
          </>
        )}
      </div>
    </section>
  )
}

export default VirtualTryOnPage
