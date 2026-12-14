import { useEffect, useState, type FormEvent } from 'react'
import {
  addProductImage,
  AdminApiError,
  createAdminProduct,
  createProductVariant,
  deleteProductImage,
  getAdminProduct,
  listAdminBrands,
  listAdminCategories,
  listAdminColors,
  listAdminProducts,
  listAdminSizes,
  toSlug,
  updateAdminProduct,
  updateProductImage,
  updateProductVariant,
  updateVariantStock,
  uploadAdminImage,
  type ProductStatus,
} from '../../api/admin.ts'
import {
  PRODUCT_GENDER_OPTIONS,
  type BrandResponse,
  type CategoryResponse,
  type ColorResponse,
  type ProductDetailResponse,
  type ProductGender,
  type ProductImageResponse,
  type ProductResponse,
  type ProductVariantResponse,
  type SizeResponse,
} from '../../api/catalog.ts'
import { useAuth } from '../../auth/auth-context.ts'
import { formatVnd } from '../../components/shop/productDisplay.ts'

const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

const productStatusLabel: Record<ProductStatus, string> = {
  ACTIVE: 'Đang bán',
  INACTIVE: 'Ngừng bán',
  DRAFT: 'Bản nháp',
}

function AdminProductsPage() {
  const { getAccessToken } = useAuth()
  const [statusFilter, setStatusFilter] = useState<ProductStatus | ''>('')
  const [searchQuery, setSearchQuery] = useState('')
  const [page, setPage] = useState(0)
  const [reloadKey, setReloadKey] = useState(0)

  const [products, setProducts] = useState<ProductResponse[]>([])
  const [totalPages, setTotalPages] = useState(0)
  const [totalElements, setTotalElements] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [categories, setCategories] = useState<CategoryResponse[]>([])
  const [brands, setBrands] = useState<BrandResponse[]>([])
  const [sizes, setSizes] = useState<SizeResponse[]>([])
  const [colors, setColors] = useState<ColorResponse[]>([])

  // Product create/edit modal
  const [formOpen, setFormOpen] = useState(false)
  const [editingProduct, setEditingProduct] = useState<ProductResponse | null>(null)
  const [pName, setPName] = useState('')
  const [pSlug, setPSlug] = useState('')
  const [pDesc, setPDesc] = useState('')
  const [pPrice, setPPrice] = useState('')
  const [pSalePrice, setPSalePrice] = useState('')
  const [pCategoryId, setPCategoryId] = useState<number>(0)
  const [pBrandId, setPBrandId] = useState<number>(0)
  const [pStatus, setPStatus] = useState<ProductStatus>('ACTIVE')
  const [pFeatured, setPFeatured] = useState(false)
  const [pGender, setPGender] = useState<ProductGender>('UNISEX')
  const [pTryOnKeywords, setPTryOnKeywords] = useState('')
  const [savingProduct, setSavingProduct] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  // Detail modal for Images & Variants
  const [detailModal, setDetailModal] = useState<ProductDetailResponse | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)

  // Add image form (supports multiple files)
  const [imgFiles, setImgFiles] = useState<File[]>([])
  const [imgPreviews, setImgPreviews] = useState<string[]>([])
  const [imgAlt, setImgAlt] = useState('')
  const [imgPrimary, setImgPrimary] = useState(false)
  const [imgOrder, setImgOrder] = useState('1')
  const [uploadingImg, setUploadingImg] = useState(false)
  const [uploadProgress, setUploadProgress] = useState<string | null>(null)

  // Add variant form
  const [varSizeId, setVarSizeId] = useState<string>('')
  const [varColorId, setVarColorId] = useState<string>('')
  const [varSku, setVarSku] = useState('')
  const [varStock, setVarStock] = useState('10')
  const [stockDrafts, setStockDrafts] = useState<Record<number, string>>({})

  useEffect(() => {
    const token = getAccessToken()
    if (!token) {
      return
    }
    const controller = new AbortController()
    Promise.all([
      listAdminCategories(token, controller.signal),
      listAdminBrands(token, controller.signal),
      listAdminSizes(token, controller.signal),
      listAdminColors(token, controller.signal),
    ])
      .then(([cats, brs, szs, cols]) => {
        if (!controller.signal.aborted) {
          setCategories(cats)
          setBrands(brs)
          setSizes(szs)
          setColors(cols)
        }
      })
      .catch(() => {
        // Handled when opening forms
      })
    return () => controller.abort()
  }, [getAccessToken])

  useEffect(() => {
    const token = getAccessToken()
    if (!token) {
      return
    }
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setLoading(true)
      setError(null)
      listAdminProducts(
        token,
        { status: statusFilter, q: searchQuery.trim() || undefined, page, size: 12 },
        controller.signal,
      )
        .then((res) => {
          if (controller.signal.aborted) {
            return
          }
          setProducts(res.content)
          setTotalPages(res.totalPages)
          setTotalElements(res.totalElements)
          setLoading(false)
        })
        .catch((caught: unknown) => {
          if (controller.signal.aborted) {
            return
          }
          setError(caught instanceof AdminApiError ? caught.message : 'Không tải được danh sách sản phẩm.')
          setLoading(false)
        })
    }, 0)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [getAccessToken, statusFilter, searchQuery, page, reloadKey])

  function openCreateModal() {
    setEditingProduct(null)
    setPName('')
    setPSlug('')
    setPDesc('')
    setPPrice('')
    setPSalePrice('')
    setPCategoryId(categories[0]?.id ?? 0)
    setPBrandId(brands[0]?.id ?? 0)
    setPStatus('ACTIVE')
    setPFeatured(false)
    setPGender('UNISEX')
    setPTryOnKeywords('')
    setFormError(null)
    setFormOpen(true)
  }

  function openEditModal(product: ProductResponse) {
    setEditingProduct(product)
    setPName(product.name)
    setPSlug(product.slug)
    setPDesc(product.description ?? '')
    setPPrice(String(product.price))
    setPSalePrice(product.salePrice != null ? String(product.salePrice) : '')
    setPCategoryId(product.category.id)
    setPBrandId(product.brand.id)
    setPStatus((product.status as ProductStatus) || 'ACTIVE')
    setPFeatured(Boolean(product.featured))
    setPGender(product.gender ?? 'UNISEX')
    setPTryOnKeywords(product.tryOnKeywords ?? '')
    setFormError(null)
    setFormOpen(true)
  }

  async function handleSaveProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const token = getAccessToken()
    if (!token) {
      return
    }
    const priceNum = Number(pPrice)
    const saleNum = pSalePrice.trim().length > 0 ? Number(pSalePrice) : null
    if (!pName.trim() || !pSlug.trim() || !Number.isFinite(priceNum) || priceNum < 0) {
      setFormError('Vui lòng nhập đầy đủ Tên, Slug và Giá bán hợp lệ.')
      return
    }
    if (saleNum != null && (!Number.isFinite(saleNum) || saleNum < 0 || saleNum > priceNum)) {
      setFormError('Giá khuyến mãi phải nhỏ hơn hoặc bằng giá gốc.')
      return
    }
    if (!pCategoryId || !pBrandId) {
      setFormError('Vui lòng chọn Danh mục và Thương hiệu.')
      return
    }

    setSavingProduct(true)
    setFormError(null)
    try {
      const payload = {
        name: pName.trim(),
        slug: pSlug.trim(),
        description: pDesc.trim() || null,
        price: priceNum,
        salePrice: saleNum,
        categoryId: pCategoryId,
        brandId: pBrandId,
        status: pStatus,
        featured: pFeatured,
        tryOnKeywords: pTryOnKeywords.trim() || null,
        gender: pGender,
      }
      if (editingProduct) {
        await updateAdminProduct(token, editingProduct.id, payload)
      } else {
        await createAdminProduct(token, payload)
      }
      setFormOpen(false)
      setReloadKey((k) => k + 1)
    } catch (caught) {
      setFormError(caught instanceof AdminApiError ? caught.message : 'Không lưu được sản phẩm.')
    } finally {
      setSavingProduct(false)
    }
  }

  async function openProductDetail(productId: number) {
    const token = getAccessToken()
    if (!token) {
      return
    }
    setDetailLoading(true)
    setDetailError(null)
    try {
      const detail = await getAdminProduct(token, productId)
      setDetailModal(detail)
      setImgFiles([])
      imgPreviews.forEach((url) => URL.revokeObjectURL(url))
      setImgPreviews([])
      setUploadProgress(null)
      setImgAlt(detail.product.name)
      setImgPrimary(detail.images.length === 0)
      setImgOrder(String(detail.images.length + 1))
      setVarSku(`DSS-${detail.product.id}-${detail.variants.length + 1}`)
      setVarStock('10')
      const drafts: Record<number, string> = {}
      for (const v of detail.variants) {
        drafts[v.id] = String(v.stockQuantity ?? 0)
      }
      setStockDrafts(drafts)
    } catch (caught) {
      setDetailError(caught instanceof AdminApiError ? caught.message : 'Không tải được chi tiết sản phẩm.')
    } finally {
      setDetailLoading(false)
    }
  }

  async function handleAddImage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const token = getAccessToken()
    if (!token || !detailModal) {
      return
    }
    if (imgFiles.length === 0) {
      setDetailError('Vui lòng chọn ít nhất một tệp ảnh từ máy trước khi thêm.')
      return
    }
    setUploadingImg(true)
    setDetailError(null)
    const startOrder = Math.max(0, Number(imgOrder) || 0)
    try {
      for (let i = 0; i < imgFiles.length; i++) {
        setUploadProgress(`${i + 1}/${imgFiles.length}`)
        const uploadedUrl = await uploadAdminImage(token, imgFiles[i])
        await addProductImage(token, detailModal.product.id, {
          imageUrl: uploadedUrl,
          altText: imgAlt.trim() || null,
          isPrimary: i === 0 ? imgPrimary : false,
          sortOrder: startOrder + i,
        })
      }
      await openProductDetail(detailModal.product.id)
    } catch (caught) {
      setDetailError(caught instanceof AdminApiError ? caught.message : 'Không thêm được ảnh.')
    } finally {
      setUploadingImg(false)
      setUploadProgress(null)
    }
  }

  async function handleSetPrimaryImage(image: ProductImageResponse) {
    const token = getAccessToken()
    if (!token || !detailModal || !image.imageUrl) {
      return
    }
    setDetailError(null)
    try {
      await updateProductImage(token, detailModal.product.id, image.id, {
        imageUrl: image.imageUrl,
        altText: image.altText,
        isPrimary: true,
        sortOrder: image.sortOrder ?? 1,
      })
      await openProductDetail(detailModal.product.id)
    } catch (caught) {
      setDetailError(caught instanceof AdminApiError ? caught.message : 'Không đặt được ảnh chính.')
    }
  }

  async function handleDeleteImage(imageId: number) {
    const token = getAccessToken()
    if (!token || !detailModal) {
      return
    }
    setDetailError(null)
    try {
      await deleteProductImage(token, detailModal.product.id, imageId)
      await openProductDetail(detailModal.product.id)
    } catch (caught) {
      setDetailError(caught instanceof AdminApiError ? caught.message : 'Không xóa được ảnh.')
    }
  }

  async function handleAddVariant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const token = getAccessToken()
    if (!token || !detailModal || !varSku.trim()) {
      return
    }
    setDetailError(null)
    try {
      await createProductVariant(token, detailModal.product.id, {
        productId: detailModal.product.id,
        sizeId: varSizeId ? Number(varSizeId) : null,
        colorId: varColorId ? Number(varColorId) : null,
        sku: varSku.trim(),
        stockQuantity: Math.max(0, Number(varStock) || 0),
        active: true,
      })
      await openProductDetail(detailModal.product.id)
    } catch (caught) {
      setDetailError(caught instanceof AdminApiError ? caught.message : 'Không tạo được biến thể.')
    }
  }

  async function handleSaveStock(variant: ProductVariantResponse) {
    const token = getAccessToken()
    if (!token || !detailModal) {
      return
    }
    const nextQty = Math.max(0, Number(stockDrafts[variant.id] ?? variant.stockQuantity ?? 0))
    setDetailError(null)
    try {
      await updateVariantStock(token, detailModal.product.id, variant.id, nextQty)
      await openProductDetail(detailModal.product.id)
    } catch (caught) {
      setDetailError(caught instanceof AdminApiError ? caught.message : 'Không cập nhật được tồn kho.')
    }
  }

  async function handleToggleVariantActive(variant: ProductVariantResponse) {
    const token = getAccessToken()
    if (!token || !detailModal) {
      return
    }
    setDetailError(null)
    try {
      await updateProductVariant(token, detailModal.product.id, variant.id, {
        productId: detailModal.product.id,
        sizeId: variant.size?.id ?? null,
        colorId: variant.color?.id ?? null,
        sku: variant.sku,
        stockQuantity: variant.stockQuantity ?? 0,
        active: !variant.active,
      })
      await openProductDetail(detailModal.product.id)
    } catch (caught) {
      setDetailError(caught instanceof AdminApiError ? caught.message : 'Không đổi được trạng thái biến thể.')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink md:text-3xl">Quản lý sản phẩm &amp; kho</h1>
          <p className="mt-1 text-sm text-ash">Tổng cộng {totalElements} sản phẩm trong hệ thống.</p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className={`inline-flex h-10 items-center bg-neon px-5 text-sm font-semibold text-ink hover:bg-neon/80 ${focusRing}`}
        >
          + Thêm sản phẩm
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => {
            setSearchQuery(e.target.value)
            setPage(0)
          }}
          placeholder="Tìm theo tên hoặc slug..."
          className={`h-10 min-w-56 flex-1 border border-line bg-white px-3 text-sm text-ink ${focusRing}`}
        />
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as ProductStatus | '')
            setPage(0)
          }}
          className={`h-10 min-w-44 border border-line bg-white px-3 text-sm text-ink ${focusRing}`}
        >
          <option value="">Tất cả trạng thái</option>
          <option value="ACTIVE">Đang bán</option>
          <option value="INACTIVE">Ngừng bán</option>
          <option value="DRAFT">Bản nháp</option>
        </select>
      </div>

      {error ? (
        <div className="border border-ink bg-sun/40 p-4 text-sm text-ink" role="alert">
          {error}
        </div>
      ) : null}

      {loading ? (
        <p className="text-sm text-ash">Đang tải danh sách sản phẩm...</p>
      ) : products.length === 0 ? (
        <p className="text-sm text-ash">Không có sản phẩm nào phù hợp.</p>
      ) : (
        <div className="overflow-x-auto border border-line">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead className="border-b border-line bg-line/40 text-xs font-semibold text-ash uppercase">
              <tr>
                <th className="px-4 py-3">ID</th>
                <th className="px-4 py-3">Sản phẩm</th>
                <th className="px-4 py-3">Danh mục / Hãng</th>
                <th className="px-4 py-3">Giá bán</th>
                <th className="px-4 py-3">Trạng thái</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {products.map((product) => (
                <tr key={product.id} className="hover:bg-line/20">
                  <td className="px-4 py-3 text-xs text-ash">#{product.id}</td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-ink">{product.name}</p>
                    <p className="text-xs text-ash">{product.slug}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-ash">
                    <p>{product.category.name}</p>
                    <p>{product.brand.name}</p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-ink">{formatVnd(product.effectivePrice)}</p>
                    {product.salePrice != null && product.salePrice < product.price ? (
                      <p className="text-xs text-ash line-through">{formatVnd(product.price)}</p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block px-2 py-0.5 text-xs font-semibold ${
                        product.status === 'ACTIVE'
                          ? 'bg-neon text-ink'
                          : product.status === 'DRAFT'
                            ? 'bg-sun text-ink'
                            : 'bg-line text-ash'
                      }`}
                    >
                      {productStatusLabel[(product.status as ProductStatus) ?? 'ACTIVE'] ?? product.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex flex-wrap justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(product)}
                        className={`border border-line px-2.5 py-1 text-xs font-medium text-ink hover:border-ink ${focusRing}`}
                      >
                        Sửa
                      </button>
                      <button
                        type="button"
                        onClick={() => void openProductDetail(product.id)}
                        className={`border border-ink bg-white px-2.5 py-1 text-xs font-semibold text-ink hover:bg-neon ${focusRing}`}
                      >
                        Ảnh &amp; Kho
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

      {/* Create/Edit Product Modal */}
      {formOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-4">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto border border-ink bg-white p-6">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <h2 className="text-lg font-semibold text-ink">
                {editingProduct ? `Cập nhật: ${editingProduct.name}` : 'Thêm sản phẩm mới'}
              </h2>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="border border-line px-2.5 py-1 text-xs font-medium text-ink"
              >
                Đóng
              </button>
            </div>

            <form className="mt-4 space-y-4" onSubmit={(e) => void handleSaveProduct(e)}>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-xs font-medium text-ash">
                  Tên sản phẩm
                  <input
                    required
                    value={pName}
                    onChange={(e) => {
                      const val = e.target.value
                      setPName(val)
                      if (!editingProduct) {
                        setPSlug(toSlug(val))
                      }
                    }}
                    className="mt-1 h-10 w-full border border-line px-3 text-sm text-ink"
                  />
                </label>
                <label className="block text-xs font-medium text-ash">
                  Slug
                  <input
                    required
                    value={pSlug}
                    onChange={(e) => setPSlug(e.target.value)}
                    className="mt-1 h-10 w-full border border-line px-3 text-sm text-ink"
                  />
                </label>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-xs font-medium text-ash">
                  Danh mục
                  <select
                    value={pCategoryId}
                    onChange={(e) => setPCategoryId(Number(e.target.value))}
                    className="mt-1 h-10 w-full border border-line bg-white px-3 text-sm text-ink"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-xs font-medium text-ash">
                  Thương hiệu
                  <select
                    value={pBrandId}
                    onChange={(e) => setPBrandId(Number(e.target.value))}
                    className="mt-1 h-10 w-full border border-line bg-white px-3 text-sm text-ink"
                  >
                    {brands.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-xs font-medium text-ash">
                  Đối tượng
                  <select
                    value={pGender}
                    onChange={(e) => setPGender(e.target.value as ProductGender)}
                    className="mt-1 h-10 w-full border border-line bg-white px-3 text-sm text-ink"
                  >
                    {PRODUCT_GENDER_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <label className="block text-xs font-medium text-ash">
                  Giá gốc (VNĐ)
                  <input
                    required
                    type="number"
                    min="0"
                    step="1000"
                    value={pPrice}
                    onChange={(e) => setPPrice(e.target.value)}
                    className="mt-1 h-10 w-full border border-line px-3 text-sm text-ink"
                  />
                </label>
                <label className="block text-xs font-medium text-ash">
                  Giá khuyến mãi (tùy chọn)
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    value={pSalePrice}
                    onChange={(e) => setPSalePrice(e.target.value)}
                    className="mt-1 h-10 w-full border border-line px-3 text-sm text-ink"
                  />
                </label>
                <label className="block text-xs font-medium text-ash">
                  Trạng thái
                  <select
                    value={pStatus}
                    onChange={(e) => setPStatus(e.target.value as ProductStatus)}
                    className="mt-1 h-10 w-full border border-line bg-white px-3 text-sm text-ink"
                  >
                    <option value="ACTIVE">Đang bán</option>
                    <option value="INACTIVE">Ngừng bán</option>
                    <option value="DRAFT">Bản nháp</option>
                  </select>
                </label>
              </div>

              <label className="block text-xs font-medium text-ash">
                Mô tả
                <textarea
                  rows={3}
                  value={pDesc}
                  onChange={(e) => setPDesc(e.target.value)}
                  className="mt-1 w-full border border-line p-3 text-sm text-ink"
                />
              </label>

              <label className="block text-xs font-medium text-ash">
                Từ khóa thử đồ AI (tùy chọn)
                <input
                  type="text"
                  maxLength={255}
                  value={pTryOnKeywords}
                  onChange={(e) => setPTryOnKeywords(e.target.value)}
                  placeholder="VD: colorful crochet mini dress, oversized black blazer..."
                  className="mt-1 h-10 w-full border border-line px-3 text-sm text-ink"
                />
                <span className="mt-1 block text-[11px] text-ash">
                  Để trống hệ thống sẽ tự suy luận từ tên sản phẩm. Nên nhập tiếng Anh ngắn gọn cho mẫu phức tạp.
                </span>
              </label>

              <label className="inline-flex items-center gap-2 text-sm text-ink">
                <input type="checkbox" checked={pFeatured} onChange={(e) => setPFeatured(e.target.checked)} />
                <span>Sản phẩm nổi bật</span>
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
                  disabled={savingProduct}
                  className="h-10 bg-neon px-6 text-sm font-semibold text-ink hover:bg-neon/80 disabled:opacity-50"
                >
                  {savingProduct ? 'Đang lưu...' : 'Lưu sản phẩm'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Images & Variants Modal */}
      {detailModal || detailLoading ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-4">
          <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto border border-ink bg-white p-6">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <h2 className="text-lg font-semibold text-ink">
                {detailModal ? `Ảnh & Kho biến thể: ${detailModal.product.name}` : 'Đang tải...'}
              </h2>
              <button
                type="button"
                onClick={() => setDetailModal(null)}
                className="border border-ink px-3 py-1 text-xs font-semibold text-ink"
              >
                Đóng
              </button>
            </div>

            {detailError ? (
              <p className="mt-3 border border-ink bg-sun/40 px-3 py-2 text-xs text-ink" role="alert">
                {detailError}
              </p>
            ) : null}

            {detailModal ? (
              <div className="mt-5 space-y-8">
                {/* Images Section */}
                <div>
                  <h3 className="text-sm font-semibold text-ink uppercase">1. Hình ảnh sản phẩm</h3>
                  <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {detailModal.images.map((img) => (
                      <div key={img.id} className="border border-line p-2">
                        <img
                          src={img.imageUrl ?? ''}
                          alt={img.altText ?? ''}
                          className="aspect-[3/4] w-full bg-line object-cover"
                        />
                        <div className="mt-2 flex items-center justify-between gap-1 text-[11px]">
                          {img.isPrimary ? (
                            <span className="bg-neon px-1.5 py-0.5 font-semibold text-ink">Ảnh chính</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void handleSetPrimaryImage(img)}
                              className="border border-line px-1.5 py-0.5 text-ink hover:border-ink"
                            >
                              Đặt chính
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleDeleteImage(img.id)}
                            className="border border-line px-1.5 py-0.5 text-ash hover:border-ink hover:text-ink"
                          >
                            Xóa
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <form className="mt-4 space-y-3 border border-line p-3" onSubmit={(e) => void handleAddImage(e)}>
                    {imgPreviews.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {imgPreviews.map((preview, idx) => (
                          <img key={preview} src={preview} alt={`Xem trước ${idx + 1}`} className="h-14 w-11 shrink-0 border border-line object-cover" />
                        ))}
                      </div>
                    ) : null}
                    <div className="flex flex-wrap items-end gap-3">
                      <label className="min-w-52 flex-1 text-xs text-ash">
                        Chọn 1 hoặc nhiều ảnh vào gallery (JPG, PNG, WEBP · tối đa 10MB/ảnh)
                        <input
                          required
                          multiple
                          type="file"
                          accept="image/*"
                          disabled={uploadingImg}
                          onChange={(e) => {
                            const files = Array.from(e.target.files ?? [])
                            if (files.length === 0) return
                            imgPreviews.forEach((url) => URL.revokeObjectURL(url))
                            setImgFiles(files)
                            setImgPreviews(files.map((f) => URL.createObjectURL(f)))
                            setDetailError(null)
                          }}
                          className="mt-1 w-full text-xs text-ash file:mr-2 file:border file:border-ink file:bg-white file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-ink"
                        />
                      </label>
                      <label className="w-24 text-xs text-ash">
                        Thứ tự đầu
                        <input
                          type="number"
                          min="0"
                          value={imgOrder}
                          onChange={(e) => setImgOrder(e.target.value)}
                          className="mt-1 h-9 w-full border border-line px-2 text-xs text-ink"
                        />
                      </label>
                      <label className="inline-flex h-9 items-center gap-1.5 px-2 text-xs text-ink">
                        <input type="checkbox" checked={imgPrimary} onChange={(e) => setImgPrimary(e.target.checked)} />
                        Đặt ảnh đầu làm ảnh chính
                      </label>
                      <button
                        type="submit"
                        disabled={uploadingImg || imgFiles.length === 0}
                        className="h-9 bg-neon px-4 text-xs font-semibold text-ink disabled:opacity-50"
                      >
                        {uploadingImg
                          ? `Đang tải ${uploadProgress ?? ''}...`
                          : imgFiles.length > 1
                            ? `+ Thêm ${imgFiles.length} ảnh`
                            : '+ Thêm ảnh'}
                      </button>
                    </div>
                  </form>
                </div>

                {/* Variants Section */}
                <div>
                  <h3 className="text-sm font-semibold text-ink uppercase">2. Biến thể &amp; Tồn kho (SKU)</h3>
                  <div className="mt-3 overflow-x-auto border border-line">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead className="border-b border-line bg-line/40 text-ash uppercase">
                        <tr>
                          <th className="px-3 py-2">SKU</th>
                          <th className="px-3 py-2">Size</th>
                          <th className="px-3 py-2">Màu</th>
                          <th className="px-3 py-2">Tồn kho</th>
                          <th className="px-3 py-2">Trạng thái</th>
                          <th className="px-3 py-2 text-right">Lưu nhanh</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {detailModal.variants.map((v) => (
                          <tr key={v.id}>
                            <td className="px-3 py-2 font-mono font-semibold text-ink">{v.sku}</td>
                            <td className="px-3 py-2">{v.size?.name ?? '—'}</td>
                            <td className="px-3 py-2">{v.color?.name ?? '—'}</td>
                            <td className="px-3 py-2">
                              <input
                                type="number"
                                min="0"
                                value={stockDrafts[v.id] ?? String(v.stockQuantity ?? 0)}
                                onChange={(e) =>
                                  setStockDrafts((prev) => ({ ...prev, [v.id]: e.target.value }))
                                }
                                className="h-8 w-20 border border-line px-2 text-xs text-ink"
                              />
                            </td>
                            <td className="px-3 py-2">
                              <button
                                type="button"
                                onClick={() => void handleToggleVariantActive(v)}
                                className={`px-2 py-0.5 font-semibold ${
                                  v.active ? 'bg-neon text-ink' : 'bg-line text-ash'
                                }`}
                              >
                                {v.active ? 'Hoạt động' : 'Tạm ẩn'}
                              </button>
                            </td>
                            <td className="px-3 py-2 text-right">
                              <button
                                type="button"
                                onClick={() => void handleSaveStock(v)}
                                className="border border-ink bg-white px-2.5 py-1 font-semibold text-ink hover:bg-neon"
                              >
                                Cập nhật kho
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <form
                    className="mt-4 flex flex-wrap items-end gap-2 border border-line p-3"
                    onSubmit={(e) => void handleAddVariant(e)}
                  >
                    <label className="min-w-36 flex-1 text-xs text-ash">
                      Mã SKU
                      <input
                        required
                        value={varSku}
                        onChange={(e) => setVarSku(e.target.value)}
                        className="mt-1 h-9 w-full border border-line px-2.5 text-xs text-ink"
                      />
                    </label>
                    <label className="w-28 text-xs text-ash">
                      Size
                      <select
                        value={varSizeId}
                        onChange={(e) => setVarSizeId(e.target.value)}
                        className="mt-1 h-9 w-full border border-line bg-white px-2 text-xs text-ink"
                      >
                        <option value="">Không chọn</option>
                        {sizes.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="w-32 text-xs text-ash">
                      Màu sắc
                      <select
                        value={varColorId}
                        onChange={(e) => setVarColorId(e.target.value)}
                        className="mt-1 h-9 w-full border border-line bg-white px-2 text-xs text-ink"
                      >
                        <option value="">Không chọn</option>
                        {colors.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="w-24 text-xs text-ash">
                      Tồn kho
                      <input
                        type="number"
                        min="0"
                        value={varStock}
                        onChange={(e) => setVarStock(e.target.value)}
                        className="mt-1 h-9 w-full border border-line px-2 text-xs text-ink"
                      />
                    </label>
                    <button type="submit" className="h-9 bg-neon px-4 text-xs font-semibold text-ink">
                      + Thêm biến thể
                    </button>
                  </form>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}

export default AdminProductsPage
