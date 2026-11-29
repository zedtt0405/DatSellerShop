import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { listProducts, type ProductCardResponse } from '../api/catalog.ts'
import { formatVnd, isDisplayableImageUrl } from './shop/productDisplay.ts'

type HeaderSearchProps = {
  onNavigate?: () => void
  className?: string
}

const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

function HeaderSearch({ onNavigate, className = '' }: HeaderSearchProps) {
  const navigate = useNavigate()
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [results, setResults] = useState<ProductCardResponse[]>([])

  useEffect(() => {
    const trimmed = query.trim()
    if (trimmed.length === 0) {
      return
    }
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setLoading(true)
      listProducts({ q: trimmed, page: 0, size: 6 }, controller.signal)
        .then((page) => {
          if (!controller.signal.aborted) {
            setResults(page.content)
            setLoading(false)
          }
        })
        .catch((error: unknown) => {
          if (error instanceof Error && error.name === 'AbortError') {
            return
          }
          setResults([])
          setLoading(false)
        })
    }, 240)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [query])

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handlePointerDown)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [])

  const trimmed = query.trim()
  const showDropdown = open && trimmed.length > 0

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (trimmed.length === 0) {
      return
    }
    setOpen(false)
    onNavigate?.()
    navigate(`/shop?q=${encodeURIComponent(trimmed)}`)
  }

  function handleSelectProduct(slug: string) {
    setOpen(false)
    setQuery('')
    onNavigate?.()
    navigate(`/shop/${encodeURIComponent(slug)}`)
  }

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <form onSubmit={handleSubmit} role="search" className="relative flex items-center">
        <svg
          className="pointer-events-none absolute left-3 h-4 w-4 text-ash"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
        >
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
        <input
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(event) => {
            const next = event.target.value
            setQuery(next)
            setOpen(true)
            if (next.trim().length === 0) {
              setResults([])
              setLoading(false)
            }
          }}
          placeholder="Tìm áo, quần, đầm..."
          aria-label="Tìm kiếm sản phẩm"
          className={`h-10 w-full border border-line bg-white pr-8 pl-9 text-sm text-ink placeholder:text-ash/70 ${focusRing}`}
        />
        {query.length > 0 ? (
          <button
            type="button"
            aria-label="Xóa từ khóa"
            onClick={() => {
              setQuery('')
              setResults([])
              setOpen(false)
            }}
            className={`absolute right-2 inline-flex h-6 w-6 items-center justify-center text-xs text-ash hover:text-ink ${focusRing}`}
          >
            ✕
          </button>
        ) : null}
      </form>

      {showDropdown ? (
        <div className="absolute right-0 left-0 z-40 mt-1 border border-ink bg-white shadow-md">
          {loading ? (
            <p className="px-3 py-3 text-xs text-ash">Đang tìm kiếm...</p>
          ) : results.length === 0 ? (
            <p className="px-3 py-3 text-xs text-ash">Không tìm thấy sản phẩm phù hợp cho &ldquo;{trimmed}&rdquo;.</p>
          ) : (
            <ul>
              {results.map((product) => {
                const imgUrl = isDisplayableImageUrl(product.primaryImageUrl) ? product.primaryImageUrl : null
                return (
                  <li key={product.id} className="border-b border-line last:border-b-0">
                    <button
                      type="button"
                      onClick={() => handleSelectProduct(product.slug)}
                      className={`flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-neon/25 ${focusRing}`}
                    >
                      <div className="h-12 w-9 shrink-0 overflow-hidden bg-line">
                        {imgUrl ? (
                          <img src={imgUrl} alt="" className="h-full w-full object-cover" />
                        ) : null}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-ink">{product.name}</p>
                        <p className="text-[11px] text-ash">{product.brand.name}</p>
                      </div>
                      <span className="shrink-0 text-xs font-semibold text-ink">
                        {formatVnd(product.effectivePrice)}
                      </span>
                    </button>
                  </li>
                )
              })}
              <li className="border-t border-line bg-line/30">
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false)
                    onNavigate?.()
                    navigate(`/shop?q=${encodeURIComponent(trimmed)}`)
                  }}
                  className={`block w-full px-3 py-2 text-center text-xs font-semibold text-ink hover:bg-neon/40 ${focusRing}`}
                >
                  Xem tất cả kết quả cho &ldquo;{trimmed}&rdquo;
                </button>
              </li>
            </ul>
          )}
        </div>
      ) : null}
    </div>
  )
}

export default HeaderSearch
