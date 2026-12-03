import { useEffect, useState, type FormEvent } from 'react'
import {
  AdminApiError,
  createAdminBrand,
  createAdminCategory,
  createAdminColor,
  createAdminSize,
  hasAdminOnlyRole,
  listAdminBrands,
  listAdminCategories,
  listAdminColors,
  listAdminSizes,
  toSlug,
  updateAdminBrand,
  updateAdminCategory,
  updateAdminColor,
  updateAdminSize,
  uploadAdminImage,
  type CatalogStatus,
} from '../../api/admin.ts'
import type { BrandResponse, CategoryResponse, ColorResponse, SizeResponse } from '../../api/catalog.ts'
import { useAuth } from '../../auth/auth-context.ts'

type TabKey = 'categories' | 'brands' | 'colors' | 'sizes'

function AdminCatalogPage() {
  const { getAccessToken, user } = useAuth()
  const isAdmin = hasAdminOnlyRole(user?.roles)
  const [tab, setTab] = useState<TabKey>('categories')
  const [reloadKey, setReloadKey] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [categories, setCategories] = useState<CategoryResponse[]>([])
  const [brands, setBrands] = useState<BrandResponse[]>([])
  const [colors, setColors] = useState<ColorResponse[]>([])
  const [sizes, setSizes] = useState<SizeResponse[]>([])

  // Category form
  const [editCatId, setEditCatId] = useState<number | null>(null)
  const [catName, setCatName] = useState('')
  const [catSlug, setCatSlug] = useState('')
  const [catStatus, setCatStatus] = useState<CatalogStatus>('ACTIVE')

  // Brand form
  const [editBrandId, setEditBrandId] = useState<number | null>(null)
  const [brandName, setBrandName] = useState('')
  const [brandSlug, setBrandSlug] = useState('')
  const [brandLogoUrl, setBrandLogoUrl] = useState<string | null>(null)
  const [brandLogoFile, setBrandLogoFile] = useState<File | null>(null)
  const [brandStatus, setBrandStatus] = useState<CatalogStatus>('ACTIVE')

  // Color form
  const [editColorId, setEditColorId] = useState<number | null>(null)
  const [colorName, setColorName] = useState('')
  const [colorHex, setColorHex] = useState('#111111')
  const [colorActive, setColorActive] = useState(true)

  // Size form
  const [editSizeId, setEditSizeId] = useState<number | null>(null)
  const [sizeName, setSizeName] = useState('')
  const [sizeOrder, setSizeOrder] = useState('1')
  const [sizeActive, setSizeActive] = useState(true)

  useEffect(() => {
    const token = getAccessToken()
    if (!token) {
      return
    }
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setLoading(true)
      setError(null)
      Promise.all([
        listAdminCategories(token, controller.signal),
        listAdminBrands(token, controller.signal),
        listAdminColors(token, controller.signal),
        listAdminSizes(token, controller.signal),
      ])
        .then(([cats, brs, cols, szs]) => {
          if (controller.signal.aborted) {
            return
          }
          setCategories(cats)
          setBrands(brs)
          setColors(cols)
          setSizes(szs)
          setLoading(false)
        })
        .catch((caught: unknown) => {
          if (controller.signal.aborted) {
            return
          }
          setError(caught instanceof AdminApiError ? caught.message : 'Không tải được dữ liệu danh mục.')
          setLoading(false)
        })
    }, 0)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [getAccessToken, reloadKey])

  async function saveCategory(e: FormEvent) {
    e.preventDefault()
    const token = getAccessToken()
    if (!token || !catName.trim() || !catSlug.trim()) return
    setError(null)
    try {
      const payload = {
        name: catName.trim(),
        slug: catSlug.trim(),
        description: null,
        status: catStatus,
        parentCategoryId: null,
      }
      if (editCatId) await updateAdminCategory(token, editCatId, payload)
      else await createAdminCategory(token, payload)
      setEditCatId(null)
      setCatName('')
      setCatSlug('')
      setReloadKey((k) => k + 1)
    } catch (caught) {
      setError(caught instanceof AdminApiError ? caught.message : 'Không lưu được danh mục.')
    }
  }

  async function saveBrand(e: FormEvent) {
    e.preventDefault()
    const token = getAccessToken()
    if (!token || !brandName.trim() || !brandSlug.trim()) return
    setError(null)
    try {
      let resolvedLogoUrl = brandLogoUrl
      if (brandLogoFile) {
        resolvedLogoUrl = await uploadAdminImage(token, brandLogoFile)
      }
      const payload = {
        name: brandName.trim(),
        slug: brandSlug.trim(),
        description: null,
        logoUrl: resolvedLogoUrl,
        status: brandStatus,
      }
      if (editBrandId) await updateAdminBrand(token, editBrandId, payload)
      else await createAdminBrand(token, payload)
      setEditBrandId(null)
      setBrandName('')
      setBrandSlug('')
      setBrandLogoUrl(null)
      setBrandLogoFile(null)
      setReloadKey((k) => k + 1)
    } catch (caught) {
      setError(caught instanceof AdminApiError ? caught.message : 'Không lưu được thương hiệu.')
    }
  }

  async function saveColor(e: FormEvent) {
    e.preventDefault()
    const token = getAccessToken()
    if (!token || !colorName.trim()) return
    setError(null)
    try {
      const payload = { name: colorName.trim(), hexCode: colorHex, active: colorActive }
      if (editColorId) await updateAdminColor(token, editColorId, payload)
      else await createAdminColor(token, payload)
      setEditColorId(null)
      setColorName('')
      setReloadKey((k) => k + 1)
    } catch (caught) {
      setError(caught instanceof AdminApiError ? caught.message : 'Không lưu được màu sắc.')
    }
  }

  async function saveSize(e: FormEvent) {
    e.preventDefault()
    const token = getAccessToken()
    if (!token || !sizeName.trim()) return
    setError(null)
    try {
      const payload = {
        name: sizeName.trim(),
        displayOrder: Math.max(0, Number(sizeOrder) || 0),
        active: sizeActive,
      }
      if (editSizeId) await updateAdminSize(token, editSizeId, payload)
      else await createAdminSize(token, payload)
      setEditSizeId(null)
      setSizeName('')
      setReloadKey((k) => k + 1)
    } catch (caught) {
      setError(caught instanceof AdminApiError ? caught.message : 'Không lưu được kích thước.')
    }
  }

  const tabs: Array<{ key: TabKey; label: string; count: number }> = [
    { key: 'categories', label: 'Danh mục', count: categories.length },
    { key: 'brands', label: 'Thương hiệu', count: brands.length },
    { key: 'colors', label: 'Màu sắc', count: colors.length },
    { key: 'sizes', label: 'Kích thước', count: sizes.length },
  ]

  return (
    <div className="space-y-6">
      <div className="border-b border-line pb-5">
        <h1 className="text-2xl font-semibold tracking-tight text-ink md:text-3xl">Danh mục &amp; Thuộc tính</h1>
        <p className="mt-1 text-sm text-ash">
          Quản lý Danh mục, Thương hiệu, Màu sắc và Kích thước sản phẩm.
          {!isAdmin ? ' (Tài khoản Nhân viên chỉ xem, quyền thêm/sửa dành cho Quản trị viên).' : ''}
        </p>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-line pb-3">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`px-4 py-2 text-sm font-semibold transition ${
              tab === t.key ? 'bg-neon text-ink' : 'border border-line text-ink hover:border-ink'
            }`}
          >
            {t.label} ({t.count})
          </button>
        ))}
      </div>

      {error ? (
        <div className="border border-ink bg-sun/40 p-3 text-sm text-ink" role="alert">
          {error}
        </div>
      ) : null}

      {loading ? (
        <p className="text-sm text-ash">Đang tải dữ liệu...</p>
      ) : tab === 'categories' ? (
        <div className="space-y-4">
          {isAdmin ? (
            <form className="flex flex-wrap items-end gap-3 border border-line p-4" onSubmit={(e) => void saveCategory(e)}>
              <label className="min-w-44 flex-1 text-xs text-ash">
                Tên danh mục
                <input
                  required
                  value={catName}
                  onChange={(e) => {
                    setCatName(e.target.value)
                    if (!editCatId) setCatSlug(toSlug(e.target.value))
                  }}
                  className="mt-1 h-10 w-full border border-line px-3 text-sm text-ink"
                />
              </label>
              <label className="min-w-44 flex-1 text-xs text-ash">
                Slug
                <input
                  required
                  value={catSlug}
                  onChange={(e) => setCatSlug(e.target.value)}
                  className="mt-1 h-10 w-full border border-line px-3 text-sm text-ink"
                />
              </label>
              <label className="min-w-44 flex-1 text-xs text-ash">
                Logo thương hiệu (chọn tệp ảnh)
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setBrandLogoFile(e.target.files?.[0] ?? null)}
                  className="mt-1 w-full text-xs text-ash file:mr-2 file:border file:border-ink file:bg-white file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-ink"
                />
              </label>
              <label className="w-36 text-xs text-ash">
                Trạng thái
                <select
                  value={catStatus}
                  onChange={(e) => setCatStatus(e.target.value as CatalogStatus)}
                  className="mt-1 h-10 w-full border border-line bg-white px-3 text-sm text-ink"
                >
                  <option value="ACTIVE">Hoạt động</option>
                  <option value="INACTIVE">Ngừng</option>
                </select>
              </label>
              <button type="submit" className="h-10 bg-neon px-5 text-sm font-semibold text-ink">
                {editCatId ? 'Cập nhật' : '+ Thêm danh mục'}
              </button>
              {editCatId ? (
                <button
                  type="button"
                  onClick={() => {
                    setEditCatId(null)
                    setCatName('')
                    setCatSlug('')
                  }}
                  className="h-10 border border-line px-3 text-xs text-ink"
                >
                  Hủy
                </button>
              ) : null}
            </form>
          ) : null}

          <div className="overflow-x-auto border border-line">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-b border-line bg-line/40 text-xs text-ash uppercase">
                <tr>
                  <th className="px-4 py-3">ID</th>
                  <th className="px-4 py-3">Tên danh mục</th>
                  <th className="px-4 py-3">Slug</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  {isAdmin ? <th className="px-4 py-3 text-right">Sửa</th> : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {categories.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3 text-xs text-ash">#{c.id}</td>
                    <td className="px-4 py-3 font-medium text-ink">{c.name}</td>
                    <td className="px-4 py-3 text-xs text-ash">{c.slug}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 text-xs font-semibold ${c.status === 'ACTIVE' ? 'bg-neon' : 'bg-line'}`}>
                        {c.status === 'ACTIVE' ? 'Hoạt động' : 'Ngừng'}
                      </span>
                    </td>
                    {isAdmin ? (
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setEditCatId(c.id)
                            setCatName(c.name)
                            setCatSlug(c.slug)
                            setCatStatus(c.status as CatalogStatus)
                          }}
                          className="border border-line px-2.5 py-1 text-xs hover:border-ink"
                        >
                          Sửa
                        </button>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === 'brands' ? (
        <div className="space-y-4">
          {isAdmin ? (
            <form className="flex flex-wrap items-end gap-3 border border-line p-4" onSubmit={(e) => void saveBrand(e)}>
              <label className="min-w-44 flex-1 text-xs text-ash">
                Tên thương hiệu
                <input
                  required
                  value={brandName}
                  onChange={(e) => {
                    setBrandName(e.target.value)
                    if (!editBrandId) setBrandSlug(toSlug(e.target.value))
                  }}
                  className="mt-1 h-10 w-full border border-line px-3 text-sm text-ink"
                />
              </label>
              <label className="min-w-44 flex-1 text-xs text-ash">
                Slug
                <input
                  required
                  value={brandSlug}
                  onChange={(e) => setBrandSlug(e.target.value)}
                  className="mt-1 h-10 w-full border border-line px-3 text-sm text-ink"
                />
              </label>
              <label className="min-w-44 flex-1 text-xs text-ash">
                Logo thương hiệu (chọn tệp ảnh)
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setBrandLogoFile(e.target.files?.[0] ?? null)}
                  className="mt-1 w-full text-xs text-ash file:mr-2 file:border file:border-ink file:bg-white file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-ink"
                />
              </label>
              <label className="w-36 text-xs text-ash">
                Trạng thái
                <select
                  value={brandStatus}
                  onChange={(e) => setBrandStatus(e.target.value as CatalogStatus)}
                  className="mt-1 h-10 w-full border border-line bg-white px-3 text-sm text-ink"
                >
                  <option value="ACTIVE">Hoạt động</option>
                  <option value="INACTIVE">Ngừng</option>
                </select>
              </label>
              <button type="submit" className="h-10 bg-neon px-5 text-sm font-semibold text-ink">
                {editBrandId ? 'Cập nhật' : '+ Thêm thương hiệu'}
              </button>
            </form>
          ) : null}

          <div className="overflow-x-auto border border-line">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-b border-line bg-line/40 text-xs text-ash uppercase">
                <tr>
                  <th className="px-4 py-3">ID</th>
                  <th className="px-4 py-3">Thương hiệu</th>
                  <th className="px-4 py-3">Slug</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  {isAdmin ? <th className="px-4 py-3 text-right">Sửa</th> : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {brands.map((b) => (
                  <tr key={b.id}>
                    <td className="px-4 py-3 text-xs text-ash">#{b.id}</td>
                    <td className="px-4 py-3 font-medium text-ink">{b.name}</td>
                    <td className="px-4 py-3 text-xs text-ash">{b.slug}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 text-xs font-semibold ${b.status === 'ACTIVE' ? 'bg-neon' : 'bg-line'}`}>
                        {b.status === 'ACTIVE' ? 'Hoạt động' : 'Ngừng'}
                      </span>
                    </td>
                    {isAdmin ? (
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setEditBrandId(b.id)
                            setBrandName(b.name)
                            setBrandSlug(b.slug)
                            setBrandLogoUrl(b.logoUrl)
                            setBrandLogoFile(null)
                            setBrandStatus(b.status as CatalogStatus)
                          }}
                          className="border border-line px-2.5 py-1 text-xs hover:border-ink"
                        >
                          Sửa
                        </button>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === 'colors' ? (
        <div className="space-y-4">
          {isAdmin ? (
            <form className="flex flex-wrap items-end gap-3 border border-line p-4" onSubmit={(e) => void saveColor(e)}>
              <label className="min-w-44 flex-1 text-xs text-ash">
                Tên màu
                <input
                  required
                  value={colorName}
                  onChange={(e) => setColorName(e.target.value)}
                  className="mt-1 h-10 w-full border border-line px-3 text-sm text-ink"
                />
              </label>
              <label className="w-36 text-xs text-ash">
                Mã màu Hex
                <div className="mt-1 flex items-center gap-2">
                  <input
                    type="color"
                    value={colorHex}
                    onChange={(e) => setColorHex(e.target.value)}
                    className="h-10 w-12 border border-line bg-white p-1"
                  />
                  <input
                    value={colorHex}
                    onChange={(e) => setColorHex(e.target.value)}
                    pattern="^#[0-9A-Fa-f]{6}$"
                    className="h-10 w-full border border-line px-2 text-xs text-ink"
                  />
                </div>
              </label>
              <label className="inline-flex h-10 items-center gap-2 px-2 text-sm text-ink">
                <input type="checkbox" checked={colorActive} onChange={(e) => setColorActive(e.target.checked)} />
                Hoạt động
              </label>
              <button type="submit" className="h-10 bg-neon px-5 text-sm font-semibold text-ink">
                {editColorId ? 'Cập nhật' : '+ Thêm màu'}
              </button>
            </form>
          ) : null}

          <div className="overflow-x-auto border border-line">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-b border-line bg-line/40 text-xs text-ash uppercase">
                <tr>
                  <th className="px-4 py-3">ID</th>
                  <th className="px-4 py-3">Màu sắc</th>
                  <th className="px-4 py-3">Mã Hex</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  {isAdmin ? <th className="px-4 py-3 text-right">Sửa</th> : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {colors.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3 text-xs text-ash">#{c.id}</td>
                    <td className="px-4 py-3 font-medium text-ink">
                      <span className="inline-flex items-center gap-2">
                        <span
                          className="inline-block h-4 w-4 border border-line"
                          style={{ backgroundColor: c.hexCode ?? '#ffffff' }}
                        />
                        {c.name}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-ash">{c.hexCode ?? '—'}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 text-xs font-semibold ${c.active ? 'bg-neon' : 'bg-line'}`}>
                        {c.active ? 'Hoạt động' : 'Ngừng'}
                      </span>
                    </td>
                    {isAdmin ? (
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setEditColorId(c.id)
                            setColorName(c.name)
                            setColorHex(c.hexCode ?? '#111111')
                            setColorActive(c.active)
                          }}
                          className="border border-line px-2.5 py-1 text-xs hover:border-ink"
                        >
                          Sửa
                        </button>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {isAdmin ? (
            <form className="flex flex-wrap items-end gap-3 border border-line p-4" onSubmit={(e) => void saveSize(e)}>
              <label className="min-w-44 flex-1 text-xs text-ash">
                Tên kích thước
                <input
                  required
                  value={sizeName}
                  onChange={(e) => setSizeName(e.target.value)}
                  className="mt-1 h-10 w-full border border-line px-3 text-sm text-ink"
                />
              </label>
              <label className="w-32 text-xs text-ash">
                Thứ tự hiển thị
                <input
                  type="number"
                  min="0"
                  value={sizeOrder}
                  onChange={(e) => setSizeOrder(e.target.value)}
                  className="mt-1 h-10 w-full border border-line px-3 text-sm text-ink"
                />
              </label>
              <label className="inline-flex h-10 items-center gap-2 px-2 text-sm text-ink">
                <input type="checkbox" checked={sizeActive} onChange={(e) => setSizeActive(e.target.checked)} />
                Hoạt động
              </label>
              <button type="submit" className="h-10 bg-neon px-5 text-sm font-semibold text-ink">
                {editSizeId ? 'Cập nhật' : '+ Thêm size'}
              </button>
            </form>
          ) : null}

          <div className="overflow-x-auto border border-line">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-b border-line bg-line/40 text-xs text-ash uppercase">
                <tr>
                  <th className="px-4 py-3">ID</th>
                  <th className="px-4 py-3">Kích thước</th>
                  <th className="px-4 py-3">Thứ tự</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  {isAdmin ? <th className="px-4 py-3 text-right">Sửa</th> : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {sizes.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-3 text-xs text-ash">#{s.id}</td>
                    <td className="px-4 py-3 font-medium text-ink">{s.name}</td>
                    <td className="px-4 py-3 text-xs text-ash">{s.displayOrder}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 text-xs font-semibold ${s.active ? 'bg-neon' : 'bg-line'}`}>
                        {s.active ? 'Hoạt động' : 'Ngừng'}
                      </span>
                    </td>
                    {isAdmin ? (
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setEditSizeId(s.id)
                            setSizeName(s.name)
                            setSizeOrder(String(s.displayOrder))
                            setSizeActive(s.active)
                          }}
                          className="border border-line px-2.5 py-1 text-xs hover:border-ink"
                        >
                          Sửa
                        </button>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}

export default AdminCatalogPage
