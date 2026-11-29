import { useEffect, useId, useRef, useState } from 'react'

type PersonImageDropzoneProps = {
  previewUrl: string | null
  disabled?: boolean
  listenGlobalPaste?: boolean
  onSelectFile: (file: File) => void
  onValidationError: (message: string) => void
}

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024
const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

function extractImageFromClipboard(data: DataTransfer | null): File | null {
  if (!data) {
    return null
  }
  for (const item of Array.from(data.items)) {
    if (item.kind === 'file' && item.type.startsWith('image/')) {
      const file = item.getAsFile()
      if (file) {
        return file
      }
    }
  }
  for (const file of Array.from(data.files)) {
    if (file.type.startsWith('image/')) {
      return file
    }
  }
  return null
}

function PersonImageDropzone({
  previewUrl,
  disabled = false,
  listenGlobalPaste = false,
  onSelectFile,
  onValidationError,
}: PersonImageDropzoneProps) {
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [isDragging, setIsDragging] = useState(false)

  function validateAndEmit(file: File | null) {
    if (!file || disabled) {
      return
    }
    if (!file.type.startsWith('image/')) {
      onValidationError('Vui lòng chọn tệp hình ảnh hợp lệ (JPG, PNG, WEBP).')
      return
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      onValidationError('Dung lượng ảnh tối đa là 10MB.')
      return
    }
    onSelectFile(file)
  }

  useEffect(() => {
    if (!listenGlobalPaste || disabled) {
      return
    }
    const handleWindowPaste = (event: ClipboardEvent) => {
      const file = extractImageFromClipboard(event.clipboardData)
      if (!file) {
        return
      }
      event.preventDefault()
      validateAndEmit(file)
    }
    window.addEventListener('paste', handleWindowPaste)
    return () => window.removeEventListener('paste', handleWindowPaste)
  })

  return (
    <div className="flex flex-col gap-3">
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-label="Vùng tải, kéo thả hoặc dán ảnh của bạn"
        onClick={() => {
          if (!disabled) {
            inputRef.current?.click()
          }
        }}
        onKeyDown={(event) => {
          if (!disabled && (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault()
            inputRef.current?.click()
          }
        }}
        onDragOver={(event) => {
          event.preventDefault()
          if (!disabled && !isDragging) {
            setIsDragging(true)
          }
        }}
        onDragLeave={(event) => {
          if (event.currentTarget.contains(event.relatedTarget as Node | null)) {
            return
          }
          setIsDragging(false)
        }}
        onDrop={(event) => {
          event.preventDefault()
          setIsDragging(false)
          if (disabled) {
            return
          }
          const file = event.dataTransfer.files?.[0] ?? null
          validateAndEmit(file)
        }}
        onPaste={(event) => {
          const file = extractImageFromClipboard(event.clipboardData)
          if (!file) {
            return
          }
          event.preventDefault()
          validateAndEmit(file)
        }}
        className={`flex aspect-[3/4] w-full cursor-pointer items-center justify-center overflow-hidden border-2 border-dashed transition ${
          isDragging ? 'border-ink bg-neon/20' : 'border-line bg-line/60 hover:border-ink'
        } ${disabled ? 'cursor-not-allowed opacity-60' : ''} ${focusRing}`}
      >
        {previewUrl ? (
          <img src={previewUrl} alt="Ảnh người dùng" className="h-full w-full object-contain" />
        ) : (
          <div className="px-4 text-center">
            <p className="text-xs font-semibold text-ink">
              {isDragging ? 'Thả ảnh vào đây' : 'Kéo thả ảnh vào đây hoặc dán (Ctrl+V)'}
            </p>
            <p className="mt-1.5 text-[11px] leading-5 text-ash">
              Hoặc bấm để chọn ảnh rõ mặt &amp; dáng người (JPG, PNG, WEBP · tối đa 10MB)
            </p>
          </div>
        )}
      </div>

      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept="image/*"
        disabled={disabled}
        onChange={(event) => {
          validateAndEmit(event.target.files?.[0] ?? null)
          event.target.value = ''
        }}
        className="w-full text-xs text-ash file:mr-2 file:border file:border-ink file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-ink"
      />
    </div>
  )
}

export default PersonImageDropzone
