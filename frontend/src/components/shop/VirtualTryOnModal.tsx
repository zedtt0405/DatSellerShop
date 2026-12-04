import { useEffect, useRef, useState } from 'react'
import type { ProductImageResponse } from '../../api/catalog.ts'
import {
  formatTryOnMeta,
  inferTryOnCategory,
  runVirtualTryOn,
  TryOnApiError,
  type TryOnCategory,
  type TryOnQuality,
} from '../../api/tryon.ts'
import { isDisplayableImageUrl } from './productDisplay.ts'
import PersonImageDropzone from './PersonImageDropzone.tsx'
import TryOnHistoryStrip, { type TryOnHistoryItem } from './TryOnHistoryStrip.tsx'

type VirtualTryOnModalProps = {
  open: boolean
  onClose: () => void
  productName: string
  tryOnKeywords?: string | null
  categoryName?: string | null
  productImages: ProductImageResponse[]
  initialImageUrl: string | null
}

const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

function VirtualTryOnModal({
  open,
  onClose,
  productName,
  tryOnKeywords,
  categoryName,
  productImages,
  initialImageUrl,
}: VirtualTryOnModalProps) {
  const displayableImages = productImages.filter((img) => isDisplayableImageUrl(img.imageUrl))
  const [selectedGarmentUrl, setSelectedGarmentUrl] = useState<string | null>(
    () => initialImageUrl ?? displayableImages[0]?.imageUrl ?? null,
  )
  const [personFile, setPersonFile] = useState<File | null>(null)
  const [personPreview, setPersonPreview] = useState<string | null>(null)
  const [category, setCategory] = useState<TryOnCategory>(() => inferTryOnCategory(categoryName, productName))
  const [quality, setQuality] = useState<TryOnQuality>('standard')
  const [isLoading, setIsLoading] = useState(false)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [cooldownSeconds, setCooldownSeconds] = useState(0)
  const [resultUrl, setResultUrl] = useState<string | null>(null)
  const [resultMeta, setResultMeta] = useState<string | null>(null)
  const [history, setHistory] = useState<TryOnHistoryItem[]>([])
  const [activeHistoryId, setActiveHistoryId] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    if (!open) {
      return
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isLoading) {
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, isLoading, onClose])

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
    return () => {
      abortRef.current?.abort()
    }
  }, [])

  if (!open) {
    return null
  }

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
      setErrorMsg('Vui lòng tải ảnh của bạn lên để thử đồ.')
      return
    }
    if (!selectedGarmentUrl) {
      setErrorMsg('Sản phẩm hiện chưa có ảnh hợp lệ từ hệ thống.')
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
        garmentDescription: tryOnKeywords?.trim() || productName,
        signal: controller.signal,
      })
      const meta = formatTryOnMeta(response.elapsedSec, response.cached)
      const entry: TryOnHistoryItem = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        imageDataUrl: response.imageDataUrl,
        productName,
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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vton-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isLoading) {
          onClose()
        }
      }}
    >
      <div className="max-h-[92vh] w-full max-w-5xl overflow-y-auto border border-ink bg-white p-5 md:p-6">
        <div className="flex items-start justify-between gap-4 border-b border-line pb-4">
          <div>
            <p className="text-xs font-semibold tracking-wider text-ash uppercase">Phòng thử đồ thông minh</p>
            <h2 id="vton-modal-title" className="mt-1 text-xl font-semibold text-ink md:text-2xl">
              Thử đồ trực tiếp: {productName}
            </h2>
          </div>
          <button
            type="button"
            disabled={isLoading}
            onClick={onClose}
            className={`inline-flex min-h-10 items-center border border-ink px-3 text-sm font-medium text-ink hover:bg-line disabled:opacity-50 ${focusRing}`}
          >
            Đóng
          </button>
        </div>

        <div className="mt-5 grid gap-5 md:grid-cols-3">
          {/* 1. Ảnh người dùng */}
          <div className="flex flex-col gap-3 border border-line p-3">
            <span className="text-sm font-semibold text-ink">1. Ảnh của bạn</span>
            <PersonImageDropzone
              previewUrl={personPreview}
              disabled={isLoading}
              listenGlobalPaste={open}
              onSelectFile={handlePersonFile}
              onValidationError={(msg) => setErrorMsg(msg)}
            />
          </div>

          {/* 2. Ảnh sản phẩm từ Backend */}
          <div className="flex flex-col gap-3 border border-line p-3">
            <span className="text-sm font-semibold text-ink">2. Sản phẩm đang chọn</span>
            <div className="flex aspect-[3/4] w-full items-center justify-center overflow-hidden bg-line/60">
              {selectedGarmentUrl ? (
                <img src={selectedGarmentUrl} alt={productName} className="h-full w-full object-contain" />
              ) : (
                <p className="px-4 text-center text-xs leading-5 text-ash">
                  Sản phẩm này chưa có ảnh trên hệ thống.
                </p>
              )}
            </div>
            {displayableImages.length > 1 ? (
              <div className="grid grid-cols-4 gap-2">
                {displayableImages.slice(0, 4).map((img) => {
                  const active = selectedGarmentUrl === img.imageUrl
                  return (
                    <button
                      key={img.id}
                      type="button"
                      disabled={isLoading}
                      onClick={() => setSelectedGarmentUrl(img.imageUrl)}
                      className={`aspect-[3/4] overflow-hidden border-2 bg-line ${
                        active ? 'border-ink' : 'border-transparent hover:border-line'
                      } ${focusRing}`}
                    >
                      <img src={img.imageUrl ?? ''} alt="" className="h-full w-full object-cover" />
                    </button>
                  )
                })}
              </div>
            ) : (
              <span className="truncate text-xs text-ash">{productName}</span>
            )}
          </div>

          {/* 3. Kết quả AI */}
          <div className="flex flex-col gap-3 border border-line p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-ink">3. Kết quả AI</span>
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
                  Nhấn &ldquo;Bắt đầu thử đồ AI&rdquo; để xem kết quả mặc thử
                </p>
              )}
            </div>
            {resultUrl ? (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => void handleReuseResultAsPerson()}
                  className={`inline-flex min-h-9 flex-1 items-center justify-center bg-neon px-3 text-xs font-semibold text-ink hover:bg-neon/80 disabled:opacity-50 ${focusRing}`}
                >
                  Dùng ảnh này phối tiếp
                </button>
                <a
                  href={resultUrl}
                  download={`tryon-${productName.toLowerCase().replace(/\s+/g, '-')}.png`}
                  className={`inline-flex min-h-9 items-center justify-center border border-ink bg-white px-3 text-xs font-semibold text-ink hover:bg-line ${focusRing}`}
                >
                  Tải ảnh
                </a>
              </div>
            ) : (
              <span className="text-[11px] text-ash">Mẹo: Chọn ảnh đứng thẳng, đủ sáng để AI ghép đẹp nhất.</span>
            )}
          </div>
        </div>

        {/* Controls */}
        <div className="mt-5 flex flex-wrap items-end gap-4 border-t border-line pt-4">
          <div className="flex min-w-44 flex-1 flex-col gap-1">
            <label htmlFor="vton-category" className="text-xs font-medium text-ash">
              Loại trang phục
            </label>
            <select
              id="vton-category"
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
            <label htmlFor="vton-quality" className="text-xs font-medium text-ash">
              Chất lượng xử lý
            </label>
            <select
              id="vton-quality"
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
            disabled={isLoading || cooldownSeconds > 0 || !selectedGarmentUrl}
            onClick={() => void handleGenerate()}
            className={`inline-flex min-h-11 w-full items-center justify-center bg-neon px-6 text-sm font-semibold text-ink hover:bg-neon/80 disabled:cursor-not-allowed disabled:bg-line disabled:text-ash sm:w-auto ${focusRing}`}
          >
            {isLoading
              ? `Đang xử lý (${elapsedSeconds}s)...`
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
      </div>
    </div>
  )
}

export default VirtualTryOnModal
