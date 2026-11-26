import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { listProducts, type ProductCardResponse } from '../api/catalog.ts'
import {
  aiSampleUrl,
  checkTryOnHealth,
  inferTryOnCategory,
  runVirtualTryOn,
  TryOnApiError,
  type TryOnCategory,
  type TryOnEngine,
} from '../api/tryon.ts'
import { formatVnd, isDisplayableImageUrl } from '../components/shop/productDisplay.ts'

const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

function VirtualTryOnPage() {
  const [personFile, setPersonFile] = useState<Blob | null>(null)
  const [personPreview, setPersonPreview] = useState<string | null>(null)
  const [garmentFile, setGarmentFile] = useState<Blob | null>(null)
  const [garmentUrl, setGarmentUrl] = useState<string | null>(null)
  const [garmentLabel, setGarmentLabel] = useState<string>('')
  const [category, setCategory] = useState<TryOnCategory>('upper')
  const [engine, setEngine] = useState<TryOnEngine>('auto')

  const [products, setProducts] = useState<ProductCardResponse[]>([])
  const [catalogStatus, setCatalogStatus] = useState<'loading' | 'ready' | 'offline'>('loading')
  const [serviceStatus, setServiceStatus] = useState<'checking' | 'online' | 'offline'>('checking')

  const [isLoading, setIsLoading] = useState(false)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [resultUrl, setResultUrl] = useState<string | null>(null)
  const [resultMeta, setResultMeta] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    checkTryOnHealth(controller.signal)
      .then(() => setServiceStatus('online'))
      .catch((error: unknown) => {
        if (error instanceof Error && error.name === 'AbortError') {
          return
        }
        setServiceStatus('offline')
      })

    listProducts({ page: 0, size: 8 }, controller.signal)
      .then((page) => {
        setProducts(page.content)
        setCatalogStatus('ready')
      })
      .catch((error: unknown) => {
        if (error instanceof Error && error.name === 'AbortError') {
          return
        }
        setCatalogStatus('offline')
      })

    return () => controller.abort()
  }, [])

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
    return () => abortRef.current?.abort()
  }, [])

  async function loadSample(kind: 'human' | 'cloth') {
    setErrorMsg(null)
    try {
      const filename = kind === 'human' ? 'human_sample.jpg' : 'cloth_sample.jpg'
      const url = aiSampleUrl(filename)
      const res = await fetch(url)
      if (!res.ok) {
        throw new Error('Không tải được ảnh mẫu từ AI Service (cổng 3456).')
      }
      const blob = await res.blob()
      if (kind === 'human') {
        setPersonFile(blob)
        setPersonPreview(url)
      } else {
        setGarmentFile(blob)
        setGarmentUrl(url)
        setGarmentLabel('Áo nhung xanh (mẫu)')
        setCategory('upper')
      }
    } catch (caught) {
      setErrorMsg(caught instanceof Error ? caught.message : 'Không tải được ảnh mẫu.')
    }
  }

  function selectCatalogProduct(product: ProductCardResponse) {
    if (!isDisplayableImageUrl(product.primaryImageUrl)) {
      setErrorMsg('Sản phẩm này chưa có ảnh hợp lệ để thử đồ.')
      return
    }
    setGarmentFile(null)
    setGarmentUrl(product.primaryImageUrl)
    setGarmentLabel(product.name)
    setCategory(inferTryOnCategory(product.category.name, product.name))
    setErrorMsg(null)
  }

  async function handleGenerate() {
    if (!personFile) {
      setErrorMsg('Vui lòng tải ảnh người mẫu của bạn lên hoặc bấm "Dùng ảnh mẫu".')
      return
    }
    if (!garmentFile && !garmentUrl) {
      setErrorMsg('Vui lòng chọn sản phẩm của shop, tải ảnh trang phục lên hoặc bấm "Dùng áo mẫu".')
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

    try {
      const response = await runVirtualTryOn({
        personImage: personFile,
        garmentImage: garmentFile,
        garmentImageUrl: garmentFile ? null : garmentUrl,
        category,
        engine,
        garmentDescription: garmentLabel || 'fashion garment',
        signal: controller.signal,
      })
      setResultUrl(response.imageDataUrl)
      setResultMeta(`${response.engineUsed} · ${response.elapsedSec}s`)
      setServiceStatus('online')
    } catch (caught) {
      if (caught instanceof Error && caught.name === 'AbortError') {
        return
      }
      setErrorMsg(caught instanceof TryOnApiError ? caught.message : 'Đã xảy ra lỗi khi tạo ảnh thử đồ AI.')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <section className="mx-auto max-w-7xl px-4 py-10 md:px-6 md:py-14">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
        <div>
          <p className="text-xs font-semibold tracking-wider text-ash uppercase">Phòng thử đồ thông minh</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-ink md:text-4xl">AI Virtual Try-On</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-ash">
            Tải ảnh toàn thân hoặc nửa người của bạn lên, chọn trang phục từ DatSellerShop hoặc tải ảnh quần áo bất kỳ để
            AI mặc thử trực tiếp.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs font-medium">
          <span
            className={`inline-block h-2.5 w-2.5 rounded-full ${
              serviceStatus === 'online'
                ? 'bg-neon ring-1 ring-ink'
                : serviceStatus === 'offline'
                  ? 'bg-sun ring-1 ring-ink'
                  : 'bg-line'
            }`}
          />
          <span className="text-ink">
            {serviceStatus === 'online'
              ? 'AI Service sẵn sàng'
              : serviceStatus === 'offline'
                ? 'AI Service chưa chạy (cổng 3456)'
                : 'Đang kiểm tra AI Service...'}
          </span>
        </div>
      </div>

      {/* Main 3-column workspace */}
      <div className="mt-8 grid gap-6 md:grid-cols-3">
        {/* 1. Ảnh người dùng */}
        <div className="flex flex-col gap-3 border border-line p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-ink">1. Ảnh người mẫu</h2>
            <button
              type="button"
              disabled={isLoading}
              onClick={() => void loadSample('human')}
              className={`border border-line px-2.5 py-1 text-xs font-medium text-ink hover:border-ink ${focusRing}`}
            >
              Dùng ảnh mẫu
            </button>
          </div>
          <div className="flex aspect-[3/4] w-full items-center justify-center overflow-hidden bg-line/60">
            {personPreview ? (
              <img src={personPreview} alt="Ảnh người mẫu" className="h-full w-full object-contain" />
            ) : (
              <p className="px-4 text-center text-xs leading-5 text-ash">
                Chọn ảnh rõ mặt & dáng người đứng thẳng (JPG/PNG)
              </p>
            )}
          </div>
          <input
            type="file"
            accept="image/*"
            disabled={isLoading}
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (!file) return
              setPersonFile(file)
              setPersonPreview(URL.createObjectURL(file))
              setErrorMsg(null)
            }}
            className="w-full text-xs text-ash file:mr-2 file:border file:border-ink file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-ink"
          />
        </div>

        {/* 2. Ảnh trang phục */}
        <div className="flex flex-col gap-3 border border-line p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-ink">2. Ảnh trang phục</h2>
            <button
              type="button"
              disabled={isLoading}
              onClick={() => void loadSample('cloth')}
              className={`border border-line px-2.5 py-1 text-xs font-medium text-ink hover:border-ink ${focusRing}`}
            >
              Dùng áo mẫu
            </button>
          </div>
          <div className="flex aspect-[3/4] w-full items-center justify-center overflow-hidden bg-line/60">
            {garmentUrl ? (
              <img src={garmentUrl} alt={garmentLabel || 'Trang phục'} className="h-full w-full object-contain" />
            ) : (
              <p className="px-4 text-center text-xs leading-5 text-ash">
                Chọn sản phẩm của shop bên dưới hoặc tải ảnh quần áo nền sạch
              </p>
            )}
          </div>
          {garmentLabel ? <p className="truncate text-xs font-medium text-ink">Đang chọn: {garmentLabel}</p> : null}
          <input
            type="file"
            accept="image/*"
            disabled={isLoading}
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (!file) return
              setGarmentFile(file)
              setGarmentUrl(URL.createObjectURL(file))
              setGarmentLabel(file.name)
              setErrorMsg(null)
            }}
            className="w-full text-xs text-ash file:mr-2 file:border file:border-ink file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-ink"
          />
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
                <p className="text-xs font-medium text-ink">Đang xử lý AI... {elapsedSeconds}s</p>
                <p className="text-[11px] text-ash">Thường mất khoảng 15–25 giây trên Cloud GPU</p>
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
            <a
              href={resultUrl}
              download="datsellershop-tryon.png"
              className={`inline-flex min-h-10 items-center justify-center border border-ink bg-white px-4 text-xs font-semibold text-ink hover:bg-line ${focusRing}`}
            >
              Tải ảnh kết quả
            </a>
          ) : (
            <p className="text-[11px] text-ash">Hỗ trợ IDM-VTON (ECCV 2024) và OOTDiffusion tự động chuyển đổi.</p>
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
            <option value="upper">Áo (Upper-body)</option>
            <option value="lower">Quần / Chân váy (Lower-body)</option>
            <option value="dress">Váy liền / Đầm (Dress)</option>
          </select>
        </div>

        <div className="flex min-w-56 flex-1 flex-col gap-1">
          <label htmlFor="studio-engine" className="text-xs font-medium text-ash">
            Mô hình AI
          </label>
          <select
            id="studio-engine"
            value={engine}
            disabled={isLoading}
            onChange={(event) => setEngine(event.target.value as TryOnEngine)}
            className={`h-11 border border-line bg-white px-3 text-sm text-ink ${focusRing}`}
          >
            <option value="auto">Tự động (IDM-VTON + Fallback OOTDiffusion)</option>
            <option value="idm-vton">IDM-VTON (Đẹp nhất cho áo)</option>
            <option value="ootd-dc">OOTDiffusion Full-body (Áo / Quần / Váy)</option>
            <option value="ootd-hd">OOTDiffusion HD (Áo)</option>
            <option value="nymbo">Nymbo Virtual Try-On (Dự phòng)</option>
          </select>
        </div>

        <button
          type="button"
          disabled={isLoading}
          onClick={() => void handleGenerate()}
          className={`inline-flex min-h-11 items-center bg-neon px-6 text-sm font-semibold text-ink hover:bg-neon/80 disabled:cursor-not-allowed disabled:bg-line disabled:text-ash ${focusRing}`}
        >
          {isLoading ? `Đang tạo ảnh (${elapsedSeconds}s)...` : 'Bắt đầu thử đồ AI'}
        </button>
      </div>

      {errorMsg ? (
        <p className="mt-4 border border-ink bg-sun/40 px-4 py-3 text-sm text-ink" role="alert">
          {errorMsg}
        </p>
      ) : null}

      {/* Quick catalog picker */}
      <div className="mt-12 border-t border-line pt-8">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-lg font-semibold text-ink">Chọn nhanh sản phẩm từ cửa hàng</h2>
          <Link to="/shop" className={`text-sm font-semibold text-ink underline ${focusRing}`}>
            Xem tất cả sản phẩm
          </Link>
        </div>

        {catalogStatus === 'loading' ? (
          <p className="mt-4 text-sm text-ash">Đang tải danh sách sản phẩm...</p>
        ) : catalogStatus === 'offline' || products.length === 0 ? (
          <p className="mt-4 text-sm text-ash">
            Chưa tải được danh sách sản phẩm từ Backend (cổng 8080). Bạn vẫn có thể tải ảnh trang phục trực tiếp hoặc
            bấm &ldquo;Dùng áo mẫu&rdquo; ở trên để thử đồ ngay.
          </p>
        ) : (
          <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {products.map((product) => {
              const imgUrl = isDisplayableImageUrl(product.primaryImageUrl) ? product.primaryImageUrl : null
              const isSelected = garmentUrl === imgUrl && !garmentFile
              return (
                <button
                  key={product.id}
                  type="button"
                  onClick={() => selectCatalogProduct(product)}
                  className={`flex flex-col border text-left transition ${
                    isSelected ? 'border-2 border-ink bg-neon/15' : 'border-line hover:border-ink'
                  } ${focusRing}`}
                >
                  <div className="aspect-[3/4] w-full overflow-hidden bg-line">
                    {imgUrl ? (
                      <img src={imgUrl} alt={product.name} loading="lazy" className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full items-center justify-center text-xs text-ash">Chưa có ảnh</div>
                    )}
                  </div>
                  <div className="p-3">
                    <p className="truncate text-sm font-medium text-ink">{product.name}</p>
                    <p className="mt-1 text-xs text-ash">{formatVnd(product.effectivePrice)}</p>
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}

export default VirtualTryOnPage
