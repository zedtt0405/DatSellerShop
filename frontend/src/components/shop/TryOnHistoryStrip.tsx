import type { TryOnCategory, TryOnQuality } from '../../api/tryon.ts'

export type TryOnHistoryItem = {
  id: string
  imageDataUrl: string
  productName: string
  garmentUrl: string
  category: TryOnCategory
  quality: TryOnQuality
  elapsedSec: number
  cached?: boolean
}

const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

function TryOnHistoryStrip({
  items,
  activeId,
  disabled = false,
  onSelect,
  onClear,
}: {
  items: TryOnHistoryItem[]
  activeId: string | null
  disabled?: boolean
  onSelect: (item: TryOnHistoryItem) => void
  onClear: () => void
}) {
  if (items.length === 0) {
    return null
  }

  return (
    <div className="mt-6 border border-line bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-ink">
            Lịch sử thử đồ trong phiên ({items.length})
          </h3>
          <p className="text-xs text-ash">
            Bấm vào từng ảnh để đối chiếu nhanh giữa các mẫu đã thử.
          </p>
        </div>
        <button
          type="button"
          disabled={disabled}
          onClick={onClear}
          className={`text-xs font-semibold text-ash underline hover:text-ink disabled:opacity-50 ${focusRing}`}
        >
          Xóa lịch sử
        </button>
      </div>

      <div className="mt-3 flex gap-3 overflow-x-auto pb-1">
        {items.map((item, index) => {
          const active = item.id === activeId
          return (
            <button
              key={item.id}
              type="button"
              disabled={disabled}
              onClick={() => onSelect(item)}
              aria-pressed={active}
              className={`group flex w-28 shrink-0 flex-col border text-left transition-colors disabled:opacity-50 ${
                active
                  ? 'border-ink bg-neon/25 ring-1 ring-ink'
                  : 'border-line bg-white hover:border-ink'
              } ${focusRing}`}
            >
              <div className="relative aspect-[3/4] w-full overflow-hidden bg-line/60">
                <img
                  src={item.imageDataUrl}
                  alt={`Lần thử ${items.length - index}: ${item.productName}`}
                  className="h-full w-full object-cover"
                />
                <span className="absolute top-1.5 left-1.5 bg-white/90 px-1.5 py-0.5 text-[10px] font-semibold text-ink">
                  {item.cached ? 'Cache' : `${item.elapsedSec}s`}
                </span>
              </div>
              <div className="p-2">
                <p className="truncate text-[11px] font-semibold text-ink" title={item.productName}>
                  {item.productName}
                </p>
                <p className="mt-0.5 text-[10px] text-ash">
                  {item.quality === 'high' ? 'Sắc nét cao' : 'Tiêu chuẩn'}
                </p>
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}

export default TryOnHistoryStrip
