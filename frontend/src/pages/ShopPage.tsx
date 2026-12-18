import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import {
  CatalogApiError,
  DEFAULT_PRODUCT_SORT,
  listBrands,
  listCategories,
  listColors,
  listProducts,
  listSizes,
  PRODUCT_GENDER_OPTIONS,
  type BrandResponse,
  type CategoryResponse,
  type ColorResponse,
  type PageResponse,
  type ProductCardResponse,
  type ProductGender,
  type ProductSort,
  type SizeResponse,
} from '../api/catalog.ts'
import CatalogProductCard from '../components/shop/CatalogProductCard.tsx'
import { formatVnd } from '../components/shop/productDisplay.ts'

const PAGE_SIZE = 12
const SEARCH_DELAY_MS = 300
const PRICE_MIN = 0
const PRICE_MAX = 3_000_000
const PRICE_STEP = 50_000

const SORT_OPTIONS: { value: ProductSort; label: string }[] = [
  { value: 'createdAt,desc', label: 'Mới nhất' },
  { value: 'createdAt,asc', label: 'Cũ nhất' },
  { value: 'name,asc', label: 'Tên A–Z' },
  { value: 'name,desc', label: 'Tên Z–A' },
  { value: 'price,asc', label: 'Giá gốc tăng dần' },
  { value: 'price,desc', label: 'Giá gốc giảm dần' },
]

type Filters = {
  q: string
  gender: ProductGender | ''
  category: string
  brand: string
  color: string
  sizeName: string
  minPrice: number
  maxPrice: number
  sort: ProductSort
  page: number
}

type ProductResult =
  | { key: string; status: 'ready'; page: PageResponse<ProductCardResponse> }
  | { key: string; status: 'error'; message: string }

const INITIAL_FILTERS: Filters = {
  q: '',
  gender: '',
  category: '',
  brand: '',
  color: '',
  sizeName: '',
  minPrice: PRICE_MIN,
  maxPrice: PRICE_MAX,
  sort: DEFAULT_PRODUCT_SORT,
  page: 0,
}

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

function filterKey(filters: Filters, reloadKey: number): string {
  return [
    filters.q,
    filters.gender,
    filters.category,
    filters.brand,
    filters.color,
    filters.sizeName,
    String(filters.minPrice),
    String(filters.maxPrice),
    filters.sort,
    String(filters.page),
    String(reloadKey),
  ].join('\n')
}

function sameFilters(left: Filters, right: Filters): boolean {
  return (
    left.q === right.q &&
    left.gender === right.gender &&
    left.category === right.category &&
    left.brand === right.brand &&
    left.color === right.color &&
    left.sizeName === right.sizeName &&
    left.minPrice === right.minPrice &&
    left.maxPrice === right.maxPrice &&
    left.sort === right.sort &&
    left.page === right.page
  )
}

function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof CatalogApiError) {
    return error.message
  }
  return fallback
}

function PriceRangeSlider({
  minVal,
  maxVal,
  onChange,
}: {
  minVal: number
  maxVal: number
  onChange: (min: number, max: number) => void
}) {
  const minPercent = ((minVal - PRICE_MIN) / (PRICE_MAX - PRICE_MIN)) * 100
  const maxPercent = ((maxVal - PRICE_MIN) / (PRICE_MAX - PRICE_MIN)) * 100

  return (
    <div>
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-medium text-ash">{formatVnd(minVal)}</span>
        <span className="font-semibold text-ink">
          {maxVal >= PRICE_MAX ? `${formatVnd(PRICE_MAX)}+` : formatVnd(maxVal)}
        </span>
      </div>

      <div className="relative mt-2.5 flex h-6 items-center">
        <div className="h-1.5 w-full bg-line" />
        <div
          className="absolute h-1.5 bg-ink"
          style={{ left: `${minPercent}%`, right: `${100 - maxPercent}%` }}
        />

        <input
          type="range"
          min={PRICE_MIN}
          max={PRICE_MAX}
          step={PRICE_STEP}
          value={minVal}
          aria-label="Giá tối thiểu"
          onChange={(event) => {
            const nextMin = Math.min(Number(event.target.value), maxVal - PRICE_STEP)
            onChange(nextMin, maxVal)
          }}
          className="pointer-events-none absolute inset-0 z-10 h-full w-full appearance-none bg-transparent [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:cursor-pointer [&::-moz-range-thumb]:rounded-none [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-ink [&::-moz-range-thumb]:bg-neon [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-ink [&::-webkit-slider-thumb]:bg-neon"
        />

        <input
          type="range"
          min={PRICE_MIN}
          max={PRICE_MAX}
          step={PRICE_STEP}
          value={maxVal}
          aria-label="Giá tối đa"
          onChange={(event) => {
            const nextMax = Math.max(Number(event.target.value), minVal + PRICE_STEP)
            onChange(minVal, nextMax)
          }}
          className="pointer-events-none absolute inset-0 z-20 h-full w-full appearance-none bg-transparent [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:cursor-pointer [&::-moz-range-thumb]:rounded-none [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-ink [&::-moz-range-thumb]:bg-neon [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-ink [&::-webkit-slider-thumb]:bg-neon"
        />
      </div>
    </div>
  )
}

function ShopPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const urlQuery = (searchParams.get('q') ?? '').trim()
  const [searchInput, setSearchInput] = useState(urlQuery)
  const [filters, setFilters] = useState<Filters>(() => ({ ...INITIAL_FILTERS, q: urlQuery }))
  const [priceDraft, setPriceDraft] = useState<[number, number]>([PRICE_MIN, PRICE_MAX])
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false)
  const searchTimer = useRef<number | null>(null)
  const priceTimer = useRef<number | null>(null)
  const prevUrlQuery = useRef(urlQuery)

  useEffect(() => {
    if (prevUrlQuery.current === urlQuery) {
      return
    }
    prevUrlQuery.current = urlQuery
    const timer = window.setTimeout(() => {
      setSearchInput(urlQuery)
      setFilters((current) => ({ ...current, q: urlQuery, page: 0 }))
    }, 0)
    return () => window.clearTimeout(timer)
  }, [urlQuery])

  const [categories, setCategories] = useState<CategoryResponse[]>([])
  const [brands, setBrands] = useState<BrandResponse[]>([])
  const [colors, setColors] = useState<ColorResponse[]>([])
  const [sizes, setSizes] = useState<SizeResponse[]>([])
  const [filtersError, setFiltersError] = useState<string | null>(null)
  const [filtersReloadKey, setFiltersReloadKey] = useState(0)

  const [reloadKey, setReloadKey] = useState(0)
  const [productResult, setProductResult] = useState<ProductResult | null>(null)
  const requestKey = filterKey(filters, reloadKey)
  const visibleResult = productResult?.key === requestKey ? productResult : null

  useEffect(() => {
    return () => {
      if (searchTimer.current !== null) {
        window.clearTimeout(searchTimer.current)
      }
      if (priceTimer.current !== null) {
        window.clearTimeout(priceTimer.current)
      }
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    Promise.all([
      listCategories(controller.signal),
      listBrands(controller.signal),
      listColors(controller.signal),
      listSizes(controller.signal),
    ])
      .then(([nextCategories, nextBrands, nextColors, nextSizes]) => {
        if (controller.signal.aborted) {
          return
        }
        setCategories(nextCategories)
        setBrands(nextBrands)
        setColors(nextColors.filter((c) => c.active !== false))
        setSizes(nextSizes.filter((s) => s.active !== false))
        setFiltersError(null)
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return
        }
        setFiltersError(errorMessage(error, 'Không tải được dữ liệu bộ lọc.'))
      })
    return () => controller.abort()
  }, [filtersReloadKey])

  useEffect(() => {
    const controller = new AbortController()
    const key = requestKey
    listProducts(
      {
        q: filters.q,
        gender: filters.gender || undefined,
        category: filters.category,
        brand: filters.brand,
        color: filters.color || undefined,
        sizeName: filters.sizeName || undefined,
        minPrice: filters.minPrice > PRICE_MIN ? filters.minPrice : undefined,
        maxPrice: filters.maxPrice < PRICE_MAX ? filters.maxPrice : undefined,
        sort: filters.sort,
        page: filters.page,
        size: PAGE_SIZE,
      },
      controller.signal,
    )
      .then((page) => {
        if (controller.signal.aborted) {
          return
        }
        setProductResult({ key, status: 'ready', page })
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return
        }
        setProductResult({
          key,
          status: 'error',
          message: errorMessage(error, 'Không tải được danh sách sản phẩm.'),
        })
      })
    return () => controller.abort()
  }, [filters, requestKey])

  function applyFilters(next: Filters) {
    setFilters((current) => (sameFilters(current, next) ? current : next))
  }

  function commitSearch(value: string) {
    const nextQuery = value.trim()
    setFilters((current) => {
      if (current.q === nextQuery) {
        return current
      }
      return { ...current, q: nextQuery, page: 0 }
    })
  }

  function scheduleSearch(value: string) {
    if (searchTimer.current !== null) {
      window.clearTimeout(searchTimer.current)
    }
    searchTimer.current = window.setTimeout(() => {
      searchTimer.current = null
      commitSearch(value)
    }, SEARCH_DELAY_MS)
  }

  function handlePriceDraftChange(min: number, max: number) {
    setPriceDraft([min, max])
    if (priceTimer.current !== null) {
      window.clearTimeout(priceTimer.current)
    }
    priceTimer.current = window.setTimeout(() => {
      priceTimer.current = null
      setFilters((current) => {
        if (current.minPrice === min && current.maxPrice === max) {
          return current
        }
        return { ...current, minPrice: min, maxPrice: max, page: 0 }
      })
    }, 250)
  }

  function resetAllFilters() {
    if (searchTimer.current !== null) {
      window.clearTimeout(searchTimer.current)
      searchTimer.current = null
    }
    if (priceTimer.current !== null) {
      window.clearTimeout(priceTimer.current)
      priceTimer.current = null
    }
    setSearchInput('')
    setPriceDraft([PRICE_MIN, PRICE_MAX])
    setFilters(INITIAL_FILTERS)
    if (searchParams.has('q')) {
      const nextParams = new URLSearchParams(searchParams)
      nextParams.delete('q')
      setSearchParams(nextParams, { replace: true })
    }
  }

  const activeFilterCount =
    (filters.q ? 1 : 0) +
    (filters.gender ? 1 : 0) +
    (filters.category ? 1 : 0) +
    (filters.brand ? 1 : 0) +
    (filters.color ? 1 : 0) +
    (filters.sizeName ? 1 : 0) +
    (filters.minPrice > PRICE_MIN || filters.maxPrice < PRICE_MAX ? 1 : 0)

  const hasActiveQuery = activeFilterCount > 0
  const readyPage = visibleResult?.status === 'ready' ? visibleResult.page : null
  const showPager = readyPage !== null && readyPage.totalPages > 1

  return (
    <section className="mx-auto max-w-7xl px-4 py-8 md:px-6 md:py-12">
      {/* Header & Top Toolbar */}
      <div className="border-b border-line pb-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight text-ink md:text-4xl">Sản phẩm</h1>
            <p className="mt-1.5 text-sm text-ash">
              {readyPage ? `${readyPage.totalElements} sản phẩm phù hợp` : 'Khám phá toàn bộ thiết kế tại DatSellerShop'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-56 flex-1 sm:w-64 sm:flex-none">
              <input
                value={searchInput}
                onChange={(event) => {
                  const value = event.target.value
                  setSearchInput(value)
                  scheduleSearch(value)
                }}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter') {
                    return
                  }
                  event.preventDefault()
                  if (searchTimer.current !== null) {
                    window.clearTimeout(searchTimer.current)
                    searchTimer.current = null
                  }
                  commitSearch(searchInput)
                }}
                aria-label="Tìm sản phẩm"
                className={`h-11 w-full border border-line bg-white px-3 text-sm text-ink placeholder:text-ash/60 ${focusRing}`}
                type="search"
                placeholder="Tìm tên sản phẩm..."
              />
            </div>

            <select
              value={filters.sort}
              aria-label="Sắp xếp sản phẩm"
              onChange={(event) => {
                applyFilters({ ...filters, sort: event.target.value as ProductSort, page: 0 })
              }}
              className={`h-11 border border-line bg-white px-3 text-sm text-ink ${focusRing}`}
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setMobileFiltersOpen((v) => !v)}
              className={`inline-flex h-11 items-center gap-2 border border-ink bg-white px-4 text-xs font-semibold text-ink lg:hidden ${focusRing}`}
            >
              Bộ lọc{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
            </button>
          </div>
        </div>
      </div>

      {/* 2-Column Layout: Left Sidebar + Right Product Grid */}
      <div className="mt-8 grid gap-8 lg:grid-cols-[16rem_minmax(0,1fr)] lg:items-start">
        {/* Left Filter Sidebar */}
        <aside className={`${mobileFiltersOpen ? 'block' : 'hidden'} space-y-6 border border-line bg-white p-5 lg:sticky lg:top-6 lg:block`}>
          <div className="flex items-center justify-between border-b border-line pb-3">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-ink">Bộ lọc</h2>
            {hasActiveQuery ? (
              <button
                type="button"
                onClick={resetAllFilters}
                className={`text-xs font-semibold text-ink underline hover:text-ash ${focusRing}`}
              >
                Xóa tất cả
              </button>
            ) : null}
          </div>

          {filtersError ? (
            <div className="border border-ink bg-sun/30 p-3 text-xs text-ink" role="alert">
              <p>{filtersError}</p>
              <button
                type="button"
                onClick={() => setFiltersReloadKey((value) => value + 1)}
                className="mt-2 font-semibold underline"
              >
                Tải lại bộ lọc
              </button>
            </div>
          ) : null}

          {/* Gender / Audience */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-ash">Đối tượng</h3>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => applyFilters({ ...filters, gender: '', page: 0 })}
                className={`border px-2.5 py-1.5 text-xs transition-colors ${
                  filters.gender === ''
                    ? 'border-ink bg-neon font-semibold text-ink'
                    : 'border-line bg-white text-ink hover:border-ink'
                } ${focusRing}`}
              >
                Tất cả
              </button>
              {PRODUCT_GENDER_OPTIONS.map((opt) => {
                const selected = filters.gender === opt.value
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() =>
                      applyFilters({ ...filters, gender: selected ? '' : opt.value, page: 0 })
                    }
                    className={`border px-2.5 py-1.5 text-xs transition-colors ${
                      selected
                        ? 'border-ink bg-neon font-semibold text-ink'
                        : 'border-line bg-white text-ink hover:border-ink'
                    } ${focusRing}`}
                  >
                    {opt.label}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Categories */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-ash">Danh mục</h3>
            <ul className="mt-2.5 space-y-1">
              <li>
                <button
                  type="button"
                  onClick={() => applyFilters({ ...filters, category: '', page: 0 })}
                  className={`flex w-full items-center justify-between px-2.5 py-1.5 text-left text-sm transition-colors ${
                    filters.category === ''
                      ? 'bg-neon font-semibold text-ink'
                      : 'text-ink hover:bg-neutral-100'
                  } ${focusRing}`}
                >
                  <span>Tất cả</span>
                </button>
              </li>
              {categories.map((cat) => {
                const active = filters.category === cat.slug
                return (
                  <li key={cat.id}>
                    <button
                      type="button"
                      onClick={() => applyFilters({ ...filters, category: active ? '' : cat.slug, page: 0 })}
                      className={`flex w-full items-center justify-between px-2.5 py-1.5 text-left text-sm transition-colors ${
                        active ? 'bg-neon font-semibold text-ink' : 'text-ink hover:bg-neutral-100'
                      } ${focusRing}`}
                    >
                      <span className="truncate">{cat.name}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>

          {/* Price Slider */}
          <div className="border-t border-line pt-5">
            <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-ash">Khoảng giá</h3>
            <PriceRangeSlider
              minVal={priceDraft[0]}
              maxVal={priceDraft[1]}
              onChange={handlePriceDraftChange}
            />
          </div>

          {/* Colors */}
          {colors.length > 0 ? (
            <div className="border-t border-line pt-5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-ash">Màu sắc</h3>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {colors.map((color) => {
                  const active = filters.color === color.name
                  return (
                    <button
                      key={color.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => applyFilters({ ...filters, color: active ? '' : color.name, page: 0 })}
                      className={`inline-flex items-center gap-1.5 border px-2.5 py-1.5 text-xs transition-colors ${
                        active
                          ? 'border-ink bg-neon/35 font-semibold text-ink ring-1 ring-ink'
                          : 'border-line bg-white text-ink hover:border-ink'
                      } ${focusRing}`}
                    >
                      {color.hexCode ? (
                        <span
                          className="h-3 w-3 shrink-0 border border-ink/25"
                          style={{ backgroundColor: color.hexCode }}
                          aria-hidden="true"
                        />
                      ) : null}
                      <span>{color.name}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          ) : null}

          {/* Sizes */}
          {sizes.length > 0 ? (
            <div className="border-t border-line pt-5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-ash">Kích thước</h3>
              <div className="mt-2.5 grid grid-cols-4 gap-1.5">
                {sizes.map((size) => {
                  const active = filters.sizeName === size.name
                  return (
                    <button
                      key={size.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => applyFilters({ ...filters, sizeName: active ? '' : size.name, page: 0 })}
                      className={`inline-flex min-h-9 items-center justify-center border text-xs transition-colors ${
                        active
                          ? 'border-ink bg-ink font-semibold text-white'
                          : 'border-line bg-white text-ink hover:border-ink'
                      } ${focusRing}`}
                    >
                      {size.name}
                    </button>
                  )
                })}
              </div>
            </div>
          ) : null}

          {/* Brands */}
          {brands.length > 0 ? (
            <div className="border-t border-line pt-5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-ash">Thương hiệu</h3>
              <ul className="mt-2.5 space-y-1">
                <li>
                  <button
                    type="button"
                    onClick={() => applyFilters({ ...filters, brand: '', page: 0 })}
                    className={`flex w-full items-center justify-between px-2.5 py-1.5 text-left text-sm transition-colors ${
                      filters.brand === ''
                        ? 'bg-neon font-semibold text-ink'
                        : 'text-ink hover:bg-neutral-100'
                    } ${focusRing}`}
                  >
                    <span>Tất cả</span>
                  </button>
                </li>
                {brands.map((brand) => {
                  const active = filters.brand === brand.slug
                  return (
                    <li key={brand.id}>
                      <button
                        type="button"
                        onClick={() => applyFilters({ ...filters, brand: active ? '' : brand.slug, page: 0 })}
                        className={`flex w-full items-center justify-between px-2.5 py-1.5 text-left text-sm transition-colors ${
                          active ? 'bg-neon font-semibold text-ink' : 'text-ink hover:bg-neutral-100'
                        } ${focusRing}`}
                      >
                        <span className="truncate">{brand.name}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
          ) : null}
        </aside>

        {/* Right: Product Grid */}
        <div className="min-w-0" aria-live="polite">
          {visibleResult === null ? (
            <div className="border border-line bg-white p-10 text-center">
              <p className="text-sm text-ash">Đang tải sản phẩm...</p>
            </div>
          ) : null}

          {visibleResult?.status === 'error' ? (
            <div className="flex flex-wrap items-center justify-between gap-3 border border-ink bg-sun/30 p-5" role="alert">
              <p className="text-sm text-ink">{visibleResult.message}</p>
              <button
                type="button"
                onClick={() => setReloadKey((value) => value + 1)}
                className={`inline-flex min-h-10 items-center bg-neon px-5 text-xs font-semibold text-ink hover:bg-neon/80 ${focusRing}`}
              >
                Thử lại
              </button>
            </div>
          ) : null}

          {readyPage && readyPage.content.length === 0 ? (
            <div className="border border-dashed border-line bg-neutral-50/50 p-10 text-center">
              <p className="text-sm font-medium text-ink">
                {hasActiveQuery
                  ? 'Không tìm thấy sản phẩm khớp bộ lọc hiện tại.'
                  : 'Chưa có sản phẩm công khai để hiển thị.'}
              </p>
              {hasActiveQuery ? (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className={`mt-4 inline-flex min-h-10 items-center bg-neon px-5 text-xs font-semibold text-ink hover:bg-neon/80 ${focusRing}`}
                >
                  Xóa bộ lọc
                </button>
              ) : null}
            </div>
          ) : null}

          {readyPage && readyPage.content.length > 0 ? (
            <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3">
              {readyPage.content.map((product) => (
                <CatalogProductCard key={product.id} product={product} />
              ))}
            </div>
          ) : null}

          {showPager && readyPage ? (
            <nav className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-6" aria-label="Phân trang">
              <p className="text-xs text-ash">
                Trang {readyPage.page + 1} / {readyPage.totalPages}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={readyPage.first}
                  onClick={() => applyFilters({ ...filters, page: Math.max(0, readyPage.page - 1) })}
                  className={`inline-flex min-h-10 items-center border border-ink px-4 text-xs font-semibold text-ink hover:bg-neutral-100 disabled:cursor-not-allowed disabled:border-line disabled:text-ash ${focusRing}`}
                >
                  Trang trước
                </button>
                <button
                  type="button"
                  disabled={readyPage.last}
                  onClick={() => applyFilters({ ...filters, page: readyPage.page + 1 })}
                  className={`inline-flex min-h-10 items-center border border-ink px-4 text-xs font-semibold text-ink hover:bg-neutral-100 disabled:cursor-not-allowed disabled:border-line disabled:text-ash ${focusRing}`}
                >
                  Trang sau
                </button>
              </div>
            </nav>
          ) : null}
        </div>
      </div>
    </section>
  )
}

export default ShopPage
