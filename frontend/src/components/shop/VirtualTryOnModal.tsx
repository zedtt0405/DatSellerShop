import { useEffect, useRef, useState } from 'react'
import {
  aiSampleUrl,
  inferTryOnCategory,
  runVirtualTryOn,
  TryOnApiError,
  type TryOnCategory,
  type TryOnEngine,
} from '../../api/tryon.ts'

type VirtualTryOnModalProps = {
  open: boolean
  onClose: () => void
  productName: string
  categoryName?: string | null
  garmentImageUrl: string | null
}

const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

function VirtualTryOnModal({
  open,
  onClose,
  productName,
  categoryName,
  garmentImageUrl,
}: VirtualTryOnModalProps) {
  const [personFile, setPersonFile] = useState<Blob | null>(null)
  const [personPreview, setPersonPreview] = useState<string | null>(null)
  const [customGarmentFile, setCustomGarmentFile] = useState<Blob | null>(null)
  const [customGarmentPreview, setCustomGarmentPreview] = useState<string | null>(null)
  const [category, setCategory] = useState<TryOnCategory>(() => inferTryOnCategory(categoryName, productName))
  const [engine, setEngine] = useState<TryOnEngine>('auto')
  const [isLoading, setIsLoading] = useState(false)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [resultUrl, setResultUrl] = useState<string | null>(null)
  const [resultMeta, setResultMeta] = useState<string | null>(null)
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
    return () => {
      abortRef.current?.abort()
    }
  }, [])

  if (!open) {
    return null
  }

  const effectiveGarmentPreview = customGarmentPreview ?? garmentImageUrl

  function handlePersonChange(file: File | null) {
    if (!file) {
      return
    }
    setPersonFile(file)
    setPersonPreview(URL.createObjectURL(file))
    setErrorMsg(null)
  }

  function handleCustomGarmentChange(file: File | null) {
    if (!file) {
      return
    }
    setCustomGarmentFile(file)
    setCustomGarmentPreview(URL.createObjectURL(file))
    setErrorMsg(null)
  }

  async function loadSamplePerson() {
    setErrorMsg(null)
    try {
      const url = aiSampleUrl('human_sample.jpg')
      const res = await fetch(url)
      if (!res.ok) {
        throw new Error('Không tải được ảnh mẫu. Hãy kiểm tra AI Service đã chạy ở cổng 3456.')
      }
      const blob = await res.blob()
      setPersonFile(blob)
      setPersonPreview(url)
    } catch (caught) {
      setErrorMsg(caught instanceof Error ? caught.message : 'Không tải được ảnh mẫu.')
    }
  }

  async function handleGenerate() {
    if (!personFile) {
      setErrorMsg('Vui lòng tải ảnh của bạn lên hoặc bấm "Dùng ảnh mẫu".')
      return
    }
    if (!customGarmentFile && !garmentImageUrl) {
      setErrorMsg('Sản phẩm chưa có ảnh, vui lòng tải ảnh trang phục thủ công.')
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
        garmentImage: customGarmentFile,
        garmentImageUrl: customGarmentFile ? null : garmentImageUrl,
        category,
        engine,
        garmentDescription: productName,
        signal: controller.signal,
      })
      setResultUrl(response.imageDataUrl)
      setResultMeta(`${response.engineUsed} · ${response.elapsedSec}s`)
    } catch (caught) {
      if (caught instanceof Error && caught.name === 'AbortError') {
        return
      }
      if (caught instanceof TryOnApiError) {
        setErrorMsg(caught.message)
      } else {
        setErrorMsg('Đã xảy ra lỗi khi tạo ảnh thử đồ AI.')
      }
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
            <p className="text-xs font-semibold tracking-wider text-ash uppercase">AI Virtual Try-On</p>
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
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-ink">1. Ảnh của bạn</span>
              <button
                type="button"
                disabled={isLoading}
                onClick={() => void loadSamplePerson()}
                className={`border border-line px-2 py-1 text-xs font-medium text-ink hover:border-ink ${focusRing}`}
              >
                Dùng ảnh mẫu
              </button>
            </div>
            <div className="flex aspect-[3/4] w-full items-center justify-center overflow-hidden bg-line/60">
              {personPreview ? (
                <img src={personPreview} alt="Ảnh người dùng" className="h-full w-full object-contain" />
              ) : (
                <p className="px-4 text-center text-xs leading-5 text-ash">
                  Tải ảnh toàn thân hoặc nửa người rõ nét (JPG/PNG)
                </p>
              )}
            </div>
            <input
              type="file"
              accept="image/*"
              disabled={isLoading}
              onChange={(event) => handlePersonChange(event.target.files?.[0] ?? null)}
              className="w-full text-xs text-ash file:mr-2 file:border file:border-ink file:bg-white file:px-2.5 file:py-1.5 file:text-xs file:font-semibold file:text-ink"
            />
          </div>

          {/* 2. Ảnh sản phẩm */}
          <div className="flex flex-col gap-3 border border-line p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-ink">2. Trang phục</span>
              {customGarmentFile ? (
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => {
                    setCustomGarmentFile(null)
                    setCustomGarmentPreview(null)
                  }}
                  className={`border border-line px-2 py-1 text-xs font-medium text-ink hover:border-ink ${focusRing}`}
                >
                  Dùng lại ảnh SP
                </button>
              ) : null}
            </div>
            <div className="flex aspect-[3/4] w-full items-center justify-center overflow-hidden bg-line/60">
              {effectiveGarmentPreview ? (
                <img src={effectiveGarmentPreview} alt={productName} className="h-full w-full object-contain" />
              ) : (
                <p className="px-4 text-center text-xs leading-5 text-ash">
                  Sản phẩm chưa có ảnh, hãy tải ảnh trang phục lên bên dưới
                </p>
              )}
            </div>
            <input
              type="file"
              accept="image/*"
              disabled={isLoading}
              onChange={(event) => handleCustomGarmentChange(event.target.files?.[0] ?? null)}
              className="w-full text-xs text-ash file:mr-2 file:border file:border-line file:bg-white file:px-2.5 file:py-1.5 file:text-xs file:font-medium file:text-ink"
            />
          </div>

          {/* 3. Kết quả */}
          <div className="flex flex-col gap-3 border border-line p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-ink">3. Kết quả AI</span>
              {resultMeta ? <span className="text-xs text-ash">{resultMeta}</span> : null}
            </div>
            <div className="flex aspect-[3/4] w-full items-center justify-center overflow-hidden bg-line/60">
              {isLoading ? (
                <div className="flex flex-col items-center gap-3 px-4 text-center">
                  <div className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-ink" />
                  <p className="text-xs font-medium text-ink">Đang tạo ảnh thử đồ... {elapsedSeconds}s</p>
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
              <a
                href={resultUrl}
                download={`tryon-${productName.toLowerCase().replace(/\s+/g, '-')}.png`}
                className={`inline-flex min-h-9 items-center justify-center border border-ink bg-white px-3 text-xs font-semibold text-ink hover:bg-line ${focusRing}`}
              >
                Tải ảnh kết quả
              </a>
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
              <option value="upper">Áo (Upper-body)</option>
              <option value="lower">Quần / Chân váy (Lower-body)</option>
              <option value="dress">Váy liền / Đầm (Dress)</option>
            </select>
          </div>

          <div className="flex min-w-56 flex-1 flex-col gap-1">
            <label htmlFor="vton-engine" className="text-xs font-medium text-ash">
              Mô hình AI
            </label>
            <select
              id="vton-engine"
              value={engine}
              disabled={isLoading}
              onChange={(event) => setEngine(event.target.value as TryOnEngine)}
              className={`h-11 border border-line bg-white px-3 text-sm text-ink ${focusRing}`}
            >
              <option value="auto">Tự động (IDM-VTON + Fallback OOTDiffusion)</option>
              <option value="idm-vton">IDM-VTON (Sắc nét nhất cho áo)</option>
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
            {isLoading ? `Đang xử lý (${elapsedSeconds}s)...` : 'Bắt đầu thử đồ AI'}
          </button>
        </div>

        {errorMsg ? (
          <p className="mt-4 border border-ink bg-sun/40 px-4 py-3 text-sm text-ink" role="alert">
            {errorMsg}
          </p>
        ) : null}
      </div>
    </div>
  )
}

export default VirtualTryOnModal
