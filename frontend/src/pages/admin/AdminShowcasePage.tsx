import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { AdminApiError, adminCatalogError } from '../../api/admin.ts'
import {
  DEFAULT_PRODUCT_SORT,
  listCategories,
  listProducts,
  type CategoryResponse,
  type PageResponse,
  type ProductCardResponse,
} from '../../api/catalog.ts'
import {
  getAdminShowcase,
  saveShowcase,
  SHOWCASE_LABEL,
  SHOWCASE_MAX,
  SHOWCASE_SECTIONS,
  type AdminShowcaseItem,
  type ShowcaseSection,
} from '../../api/homepageShowcase.ts'
import { useAuth } from '../../auth/auth-context.ts'
import AdminNav from '../../components/admin/AdminNav.tsx'
import AdminOnly from '../../components/admin/AdminOnly.tsx'
import StaffGate from '../../components/admin/StaffGate.tsx'
import { flattenCategories } from '../../components/shop/categoryTree.ts'
import { formatVnd, hasValidSale, productImageSrc } from '../../components/shop/productDisplay.ts'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'
const btn = `inline-flex min-h-11 items-center justify-center px-4 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`
const iconBtn = `inline-flex size-11 shrink-0 items-center justify-center border border-line text-ink hover:border-ink disabled:cursor-not-allowed disabled:opacity-40 ${focusRing}`
const field = `min-h-11 w-full border border-line bg-white px-3 text-sm text-ink ${focusRing}`
const PICKER_PAGE_SIZE = 12

type Lists = Record<ShowcaseSection, AdminShowcaseItem[]>
const EMPTY: Lists = { GALLERY: [], NEW_ARRIVALS: [] }
const PURPOSE: Record<ShowcaseSection, string> = {
  GALLERY: 'Ảnh sản phẩm nổi bật, tuyển chọn — hiển thị ở khu GALLERY cuối trang chủ.',
  NEW_ARRIVALS: 'Sản phẩm mới về muốn quảng bá — hiển thị ở khu NEW ARRIVAL đầu trang chủ. Không còn tự lấy sản phẩm mới nhất.',
}

const ids = (items: AdminShowcaseItem[]) => items.map((item) => item.product.id)
const sameOrder = (a: AdminShowcaseItem[], b: AdminShowcaseItem[]) =>
  a.length === b.length && a.every((item, i) => item.product.id === b[i].product.id)

function AdminShowcasePage() {
  return (
    <StaffGate title="Trưng bày trang chủ">
      {(userId) => (
        <AdminOnly title="Trưng bày trang chủ">
          <ShowcaseManager key={userId} />
        </AdminOnly>
      )}
    </StaffGate>
  )
}

function ShowcaseManager() {
  const { getAccessToken, expireSession } = useAuth()
  const [saved, setSaved] = useState<Lists | null>(null)
  // Unsaved edits of BOTH tabs live here, so switching tabs never loses them.
  const [draft, setDraft] = useState<Lists>(EMPTY)
  const [tab, setTab] = useState<ShowcaseSection>('GALLERY')
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadTick, setReloadTick] = useState(0)
  const [saving, setSaving] = useState<ShowcaseSection | null>(null)
  const [notice, setNotice] = useState<Partial<Record<ShowcaseSection, { kind: 'ok' | 'error'; text: string }>>>({})

  useEffect(() => {
    const token = getAccessToken()
    if (!token) return
    const controller = new AbortController()
    getAdminShowcase(token, controller.signal)
      .then((data) => {
        const lists = { GALLERY: data.gallery, NEW_ARRIVALS: data.newArrivals }
        setSaved(lists)
        setDraft(lists)
        setLoadError(null)
      })
      .catch((caught: unknown) => {
        if (caught instanceof Error && caught.name === 'AbortError') return
        if (caught instanceof AdminApiError && caught.status === 401 && getAccessToken() === token) {
          expireSession(token)
          return
        }
        setLoadError(adminCatalogError(caught, 'Không tải được danh sách trưng bày.'))
      })
    return () => controller.abort()
  }, [expireSession, getAccessToken, reloadTick])

  const dirty = (section: ShowcaseSection) => saved !== null && !sameOrder(saved[section], draft[section])
  const anyDirty = SHOWCASE_SECTIONS.some(dirty)

  useEffect(() => {
    if (!anyDirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [anyDirty])

  function update(section: ShowcaseSection, next: AdminShowcaseItem[]) {
    setDraft((current) => ({ ...current, [section]: next }))
    setNotice((current) => ({ ...current, [section]: undefined }))
  }

  function add(product: ProductCardResponse) {
    const list = draft[tab]
    if (list.length >= SHOWCASE_MAX || list.some((item) => item.product.id === product.id)) return
    update(tab, [...list, { product, status: 'ACTIVE', visible: true }])
  }

  async function save(section: ShowcaseSection) {
    const token = getAccessToken()
    if (!token || saving) return
    if (draft[section].some((item) => !item.visible)) {
      setNotice((current) => ({
        ...current,
        [section]: { kind: 'error', text: 'Gỡ các sản phẩm đã ngừng hoạt động trước khi lưu.' },
      }))
      return
    }
    setSaving(section)
    try {
      const result = await saveShowcase(token, section, ids(draft[section]))
      setSaved((current) => ({ ...(current ?? EMPTY), [section]: result }))
      setDraft((current) => ({ ...current, [section]: result }))
      setNotice((current) => ({ ...current, [section]: { kind: 'ok', text: `Đã lưu ${SHOWCASE_LABEL[section]}.` } }))
    } catch (caught) {
      if (caught instanceof AdminApiError && caught.status === 401 && getAccessToken() === token) {
        expireSession(token)
        return
      }
      // The draft stays exactly as edited so ADMIN can fix and retry.
      setNotice((current) => ({
        ...current,
        [section]: { kind: 'error', text: adminCatalogError(caught, 'Lưu không thành công. Danh sách đang sửa vẫn được giữ.') },
      }))
    } finally {
      setSaving(null)
    }
  }

  return (
    <section className="mx-auto max-w-6xl px-4 py-12 md:px-6 md:py-16">
      <AdminNav />
      <h1 className="mt-6 text-3xl font-semibold tracking-tight text-ink md:text-4xl">Trưng bày trang chủ</h1>
      <p className="mt-3 max-w-3xl text-sm leading-6 text-ash">
        Chọn tối đa {SHOWCASE_MAX} sản phẩm cho mỗi khu vực, sắp xếp rồi lưu. Thêm hoặc gỡ ở đây không sửa sản phẩm
        thật. Khu vực chưa chọn sản phẩm sẽ ẩn trên trang chủ.
      </p>
      {loadError ? (
        <div className="mt-6 flex flex-wrap items-center gap-3" role="alert">
          <p className="text-sm text-ink">{loadError}</p>
          <button type="button" className={`${btn} bg-neon text-ink`} onClick={() => setReloadTick((n) => n + 1)}>
            Thử lại
          </button>
        </div>
      ) : null}
      <ShowcaseTabs tab={tab} onTab={setTab} draft={draft} dirty={dirty} />
      <div id={`showcase-panel-${tab}`} role="tabpanel" aria-labelledby={`showcase-tab-${tab}`} className="mt-6">
        {saved === null ? (
          loadError ? null : <p className="text-sm text-ash">Đang tải...</p>
        ) : (
          <>
            <p className="text-sm text-ash">{PURPOSE[tab]}</p>
            <div className="mt-6 grid grid-cols-[minmax(0,1fr)] items-start gap-8 lg:grid-cols-2">
              <SelectedPanel
                section={tab}
                items={draft[tab]}
                dirty={dirty(tab)}
                saving={saving === tab}
                notice={notice[tab]}
                onChange={(next) => update(tab, next)}
                onReset={() => update(tab, saved[tab])}
                onSave={() => void save(tab)}
              />
              <ProductPicker section={tab} selected={draft[tab]} onAdd={add} />
            </div>
          </>
        )}
      </div>
    </section>
  )
}

/** WAI-ARIA tabs: arrow keys / Home / End move between tabs; a dot marks unsaved changes. */
function ShowcaseTabs({
  tab,
  onTab,
  draft,
  dirty,
}: {
  tab: ShowcaseSection
  onTab: (tab: ShowcaseSection) => void
  draft: Lists
  dirty: (section: ShowcaseSection) => boolean
}) {
  const refs = useRef<Partial<Record<ShowcaseSection, HTMLButtonElement | null>>>({})
  function move(event: KeyboardEvent, index: number) {
    const n = SHOWCASE_SECTIONS.length
    const next =
      event.key === 'ArrowRight' ? (index + 1) % n
        : event.key === 'ArrowLeft' ? (index - 1 + n) % n
          : event.key === 'Home' ? 0
            : event.key === 'End' ? n - 1
              : null
    if (next == null) return
    event.preventDefault()
    onTab(SHOWCASE_SECTIONS[next])
    refs.current[SHOWCASE_SECTIONS[next]]?.focus()
  }
  return (
    <div className="mt-8 overflow-x-auto border-b border-line">
      <div role="tablist" aria-label="Khu vực trưng bày" className="flex min-w-max">
        {SHOWCASE_SECTIONS.map((value, index) => {
          const active = value === tab
          const unsaved = dirty(value)
          return (
            <button
              key={value}
              ref={(node) => {
                refs.current[value] = node
              }}
              id={`showcase-tab-${value}`}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls={`showcase-panel-${value}`}
              tabIndex={active ? 0 : -1}
              onClick={() => onTab(value)}
              onKeyDown={(event) => move(event, index)}
              className={`-mb-px inline-flex min-h-12 items-center gap-2 whitespace-nowrap border-b-4 px-4 text-sm ${focusRing} ${active ? 'border-neon font-semibold text-ink' : 'border-transparent text-ash hover:border-line hover:text-ink'}`}
            >
              {SHOWCASE_LABEL[value]}
              <span>
                ({draft[value].length}/{SHOWCASE_MAX})
              </span>
              {unsaved ? (
                <>
                  <span className="size-2 rounded-full bg-ink" aria-hidden="true" />
                  <span className="sr-only">, có thay đổi chưa lưu</span>
                </>
              ) : null}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function Thumb({ product }: { product: ProductCardResponse }) {
  const src = productImageSrc(product.primaryImageUrl)
  return src ? (
    <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" className="aspect-[3/4] w-14 shrink-0 bg-line object-cover" />
  ) : (
    <div className="flex aspect-[3/4] w-14 shrink-0 items-center justify-center bg-line text-[10px] text-ash">Chưa có ảnh</div>
  )
}

function Price({ product }: { product: ProductCardResponse }) {
  const onSale = hasValidSale(product.price, product.salePrice)
  return (
    <p className="text-xs text-ink">
      <span className="font-semibold">{formatVnd(product.effectivePrice)}</span>
      {onSale ? <span className="ml-2 text-ash line-through">{formatVnd(product.price)}</span> : null}
    </p>
  )
}

function stockText(inStock: boolean | null) {
  return inStock === true ? 'Còn hàng' : inStock === false ? 'Hết hàng' : 'Chưa rõ tồn kho'
}

function SelectedPanel({
  section,
  items,
  dirty,
  saving,
  notice,
  onChange,
  onReset,
  onSave,
}: {
  section: ShowcaseSection
  items: AdminShowcaseItem[]
  dirty: boolean
  saving: boolean
  notice?: { kind: 'ok' | 'error'; text: string }
  onChange: (next: AdminShowcaseItem[]) => void
  onReset: () => void
  onSave: () => void
}) {
  const label = SHOWCASE_LABEL[section]
  function move(index: number, delta: number) {
    const next = [...items]
    const [item] = next.splice(index, 1)
    next.splice(index + delta, 0, item)
    onChange(next)
  }
  return (
    <div className="border border-line p-4 md:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold text-ink">Đang trưng bày</h2>
        <p className="text-sm font-semibold text-ink" aria-live="polite">
          {items.length}/{SHOWCASE_MAX}
        </p>
      </div>
      {dirty ? (
        <p className="mt-2 border-l-4 border-sun bg-sun/15 px-3 py-2 text-xs text-ink">Có thay đổi chưa lưu.</p>
      ) : null}
      {items.length === 0 ? (
        <p className="mt-4 text-sm text-ash">
          Chưa chọn sản phẩm nào. Khu {label} sẽ ẩn trên trang chủ cho đến khi có sản phẩm được lưu.
        </p>
      ) : (
        <ol className="mt-4 divide-y divide-line">
          {items.map((item, index) => (
            <li key={item.product.id} className="flex items-center gap-3 py-3">
              <span className="w-5 shrink-0 text-center text-sm font-semibold text-ink">{index + 1}</span>
              <Thumb product={item.product} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-ink" title={item.product.name}>
                  {item.product.name}
                </p>
                <Price product={item.product} />
                <p className={`text-xs ${item.visible ? 'text-ash' : 'font-semibold text-ink'}`}>
                  {item.visible ? stockText(item.product.inStock) : 'Ngừng hoạt động — không hiển thị với khách'}
                </p>
              </div>
              <div className="flex shrink-0 flex-col gap-1 sm:flex-row">
                <button
                  type="button"
                  className={iconBtn}
                  disabled={index === 0 || saving}
                  onClick={() => move(index, -1)}
                  aria-label={`Đưa ${item.product.name} lên vị trí ${index}`}
                >
                  ↑
                </button>
                <button
                  type="button"
                  className={iconBtn}
                  disabled={index === items.length - 1 || saving}
                  onClick={() => move(index, 1)}
                  aria-label={`Đưa ${item.product.name} xuống vị trí ${index + 2}`}
                >
                  ↓
                </button>
                <button
                  type="button"
                  className={iconBtn}
                  disabled={saving}
                  onClick={() => onChange(items.filter((_, i) => i !== index))}
                  aria-label={`Gỡ ${item.product.name} khỏi ${label}`}
                >
                  ✕
                </button>
              </div>
            </li>
          ))}
        </ol>
      )}
      {notice ? (
        <p role={notice.kind === 'error' ? 'alert' : 'status'} className={`mt-4 text-sm ${notice.kind === 'error' ? 'font-semibold text-ink' : 'text-ink'}`}>
          {notice.kind === 'ok' ? '✓ ' : ''}
          {notice.text}
        </p>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" className={`${btn} bg-neon text-ink`} disabled={!dirty || saving} onClick={onSave}>
          {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
        </button>
        <button type="button" className={`${btn} border border-line text-ink`} disabled={!dirty || saving} onClick={onReset}>
          Hoàn tác
        </button>
      </div>
    </div>
  )
}

function ProductPicker({
  section,
  selected,
  onAdd,
}: {
  section: ShowcaseSection
  selected: AdminShowcaseItem[]
  onAdd: (product: ProductCardResponse) => void
}) {
  const [draftQ, setDraftQ] = useState('')
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('')
  const [page, setPage] = useState(0)
  const [categories, setCategories] = useState<CategoryResponse[]>([])
  const [data, setData] = useState<PageResponse<ProductCardResponse> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [settledKey, setSettledKey] = useState<string | null>(null)
  const key = `${q}|${category}|${page}`
  const loading = settledKey !== key
  const full = selected.length >= SHOWCASE_MAX
  const chosen = new Set(selected.map((item) => item.product.id))

  useEffect(() => {
    const controller = new AbortController()
    listCategories(controller.signal)
      .then(setCategories)
      .catch(() => setCategories([]))
    return () => controller.abort()
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    // Public catalog: only active, visible products can be picked; paginated, never the whole catalog.
    listProducts({ q, category: category || undefined, page, size: PICKER_PAGE_SIZE, sort: DEFAULT_PRODUCT_SORT }, controller.signal)
      .then((result) => {
        setData(result)
        setError(null)
        setSettledKey(key)
      })
      .catch((caught: unknown) => {
        if (caught instanceof Error && caught.name === 'AbortError') return
        setError('Không tải được danh sách sản phẩm.')
        setSettledKey(key)
      })
    return () => controller.abort()
  }, [q, category, page, key])

  function search(event: FormEvent) {
    event.preventDefault()
    setQ(draftQ.trim())
    setPage(0)
  }

  const label = SHOWCASE_LABEL[section]
  return (
    <div className="border border-line p-4 md:p-5">
      <h2 className="text-lg font-semibold text-ink">Chọn từ catalog</h2>
      <p className="mt-1 text-xs text-ash">Chỉ hiện sản phẩm đang hoạt động. Sản phẩm ngừng bán không thể chọn.</p>
      <form className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-[minmax(0,1fr)_auto]" onSubmit={search} role="search">
        <label className="block text-sm text-ink">
          <span className="sr-only">Tìm theo tên hoặc mã</span>
          <input
            type="search"
            value={draftQ}
            onChange={(event) => setDraftQ(event.target.value)}
            placeholder="Tên hoặc mã (slug)"
            className={field}
          />
        </label>
        <button type="submit" className={`${btn} bg-ink text-white`}>
          Tìm
        </button>
        <label className="block text-sm text-ink sm:col-span-2">
          <span className="sr-only">Danh mục</span>
          <select
            value={category}
            onChange={(event) => {
              setCategory(event.target.value)
              setPage(0)
            }}
            className={field}
          >
            <option value="">Tất cả danh mục</option>
            {flattenCategories(categories).map(({ category: c, path }) => (
              <option key={c.id} value={c.slug}>
                {path}
              </option>
            ))}
          </select>
        </label>
      </form>
      {full ? (
        <p className="mt-4 text-xs font-semibold text-ink" role="status">
          Đã đủ {SHOWCASE_MAX} sản phẩm. Gỡ bớt để thêm sản phẩm khác.
        </p>
      ) : null}
      <div className="mt-4" aria-busy={loading}>
        {error ? (
          <p className="text-sm text-ink" role="alert">
            {error}
          </p>
        ) : !data ? (
          <p className="text-sm text-ash">Đang tải...</p>
        ) : data.content.length === 0 ? (
          <p className="text-sm text-ash">Không có sản phẩm phù hợp.</p>
        ) : (
          <ul className={`divide-y divide-line ${loading ? 'opacity-60' : ''}`}>
            {data.content.map((product) => {
              const isChosen = chosen.has(product.id)
              return (
                <li key={product.id} className="flex items-center gap-3 py-3">
                  <Thumb product={product} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-ink" title={product.name}>
                      {product.name}
                    </p>
                    <p className="truncate text-xs text-ash">{product.slug}</p>
                    <Price product={product} />
                    <p className="text-xs text-ash">{stockText(product.inStock)}</p>
                  </div>
                  {isChosen ? (
                    <span className="inline-flex min-h-11 shrink-0 items-center border border-neon bg-neon/20 px-3 text-xs font-semibold text-ink">
                      ✓ Đã chọn
                    </span>
                  ) : (
                    <button
                      type="button"
                      className={`${btn} shrink-0 border border-ink px-3 text-xs text-ink hover:bg-neon`}
                      disabled={full}
                      onClick={() => onAdd(product)}
                      aria-label={`Thêm ${product.name} vào ${label}`}
                    >
                      + {label}
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>
      {data && data.totalPages > 1 ? (
        <div className="mt-4 flex items-center justify-between gap-2 text-sm text-ink">
          <button type="button" className={`${btn} border border-line`} disabled={page === 0 || loading} onClick={() => setPage(page - 1)}>
            Trước
          </button>
          <span>
            Trang {page + 1}/{data.totalPages}
          </span>
          <button
            type="button"
            className={`${btn} border border-line`}
            disabled={page + 1 >= data.totalPages || loading}
            onClick={() => setPage(page + 1)}
          >
            Sau
          </button>
        </div>
      ) : null}
    </div>
  )
}

export default AdminShowcasePage
