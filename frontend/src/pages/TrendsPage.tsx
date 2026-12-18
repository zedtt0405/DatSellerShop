import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { formatCount, trendErrorMessage } from '../api/trends.ts'
import {
  STATUS_LABEL,
  formatDateTime,
  getHashtag,
  listHashtags,
  type HashtagDetail,
  type HashtagList,
} from '../api/trendIntel.ts'
import CatalogProductCard from '../components/shop/CatalogProductCard.tsx'
import { ConfidenceTag, DataStatusBanner, HistoryChart, TrendStatusBadge } from '../components/trends/IntelBits.tsx'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'
const KINDS = [
  { value: '', label: 'Tất cả' },
  { value: 'STYLE', label: 'Phong cách' },
  { value: 'GARMENT', label: 'Trang phục' },
]
const STATUSES = [
  { value: '', label: 'Mọi trạng thái' },
  { value: 'RISING', label: 'Đang tăng' },
  { value: 'FALLING', label: 'Đang giảm' },
  { value: 'STABLE', label: 'Ổn định' },
  { value: 'INSUFFICIENT_DATA', label: 'Chưa đủ dữ liệu' },
]

function chip(active: boolean) {
  return `min-h-10 border px-3 text-sm ${focusRing} ${active ? 'border-ink bg-ink text-white' : 'border-line bg-white text-ink hover:border-ink'}`
}

function TrendsPage() {
  const [params, setParams] = useSearchParams()
  const filters = {
    kind: params.get('kind') ?? '',
    group: params.get('group') ?? '',
    status: params.get('status') ?? '',
  }
  const selected = params.get('tag') ?? ''
  const key = `${filters.kind}|${filters.group}|${filters.status}`
  const [list, setList] = useState<{ key: string; value: HashtagList } | null>(null)
  const [listError, setListError] = useState<{ key: string; message: string } | null>(null)
  const [detail, setDetail] = useState<{ tag: string; value: HashtagDetail } | null>(null)
  const [detailError, setDetailError] = useState<{ tag: string; message: string } | null>(null)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const [kind, group, status] = key.split('|')
    void listHashtags({ kind, group, status }, controller.signal)
      .then((value) => setList({ key, value }))
      .catch((caught: unknown) => {
        if (caught instanceof Error && caught.name === 'AbortError') return
        setListError({ key, message: trendErrorMessage(caught) })
      })
    return () => controller.abort()
  }, [key, reload])

  useEffect(() => {
    if (!selected) return
    const controller = new AbortController()
    void getHashtag(selected, '', controller.signal)
      .then((value) => setDetail({ tag: selected, value }))
      .catch((caught: unknown) => {
        if (caught instanceof Error && caught.name === 'AbortError') return
        setDetailError({ tag: selected, message: trendErrorMessage(caught) })
      })
    return () => controller.abort()
  }, [selected])

  function apply(next: Partial<typeof filters> & { tag?: string }) {
    const merged = { ...filters, tag: selected, ...next }
    const search = new URLSearchParams()
    Object.entries(merged).forEach(([k, v]) => v && search.set(k, v))
    setParams(search, { replace: Boolean(next.tag !== undefined) })
  }

  const data = list?.key === key ? list.value : null
  const error = listError?.key === key && !data ? listError.message : null
  const groups = (data?.groups ?? []).filter((g) => !filters.kind || g.kind === filters.kind)
  const current = detail?.tag === selected ? detail.value : null
  const currentError = detailError?.tag === selected && !current ? detailError.message : null

  return (
    <section className="mx-auto max-w-7xl px-4 py-10 md:px-6 md:py-14">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-ash">Fashion trend radar</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-ink md:text-5xl">Xu hướng thời trang</h1>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-ash">
        Tối đa 50 hashtag thời trang Việt Nam (phong cách và trang phục). Hashtag khuyến mãi, voucher, livestream bán hàng
        không được hiển thị. Trạng thái tính bằng thống kê theo luật, không phải AI.
      </p>

      <div className="mt-6">{data ? <DataStatusBanner data={data.data} /> : null}</div>

      <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Loại hashtag">
        {KINDS.map((k) => (
          <button key={k.value} type="button" className={chip(filters.kind === k.value)} aria-pressed={filters.kind === k.value}
            onClick={() => apply({ kind: k.value, group: '' })}>
            {k.label}
          </button>
        ))}
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 md:max-w-xl">
        <label className="text-sm text-ink">
          Nhóm
          <select className={`mt-1 min-h-11 w-full border border-line bg-white px-3 text-sm ${focusRing}`} value={filters.group}
            onChange={(e) => apply({ group: e.target.value })}>
            <option value="">Tất cả nhóm</option>
            {groups.map((g) => (
              <option key={g.key} value={g.key}>{g.label}</option>
            ))}
          </select>
        </label>
        <label className="text-sm text-ink">
          Trạng thái
          <select className={`mt-1 min-h-11 w-full border border-line bg-white px-3 text-sm ${focusRing}`} value={filters.status}
            onChange={(e) => apply({ status: e.target.value })}>
            {STATUSES.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
        </label>
      </div>

      {error ? (
        <div className="mt-6 border border-ink p-4 text-sm text-ink" role="alert">
          {error}{' '}
          <button type="button" className={`underline ${focusRing}`} onClick={() => setReload((n) => n + 1)}>Thử lại</button>
        </div>
      ) : null}
      {!data && !error ? <p className="mt-6 text-sm text-ash">Đang tải…</p> : null}
      {data && data.items.length === 0 ? (
        <p className="mt-6 border border-dashed border-ash p-4 text-sm text-ash">
          {data.data.status === 'MISSING' ? data.data.message : 'Không có hashtag phù hợp bộ lọc.'}
        </p>
      ) : null}

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <ul className="grid content-start gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {data?.items.map((h) => (
            <li key={h.hashtag}>
              <button
                type="button"
                onClick={() => apply({ tag: h.hashtag === selected ? '' : h.hashtag })}
                aria-pressed={h.hashtag === selected}
                className={`flex h-full w-full flex-col gap-2 border-2 p-3 text-left ${focusRing} ${h.hashtag === selected ? 'border-ink shadow-[4px_4px_0_#111111]' : 'border-line hover:border-ink'}`}
              >
                <span className="flex items-start justify-between gap-2">
                  <span className="min-w-0 break-words font-semibold text-ink">#{h.hashtag}</span>
                  <span className="shrink-0 text-[11px] uppercase tracking-wide text-ash">{h.groupLabel}</span>
                </span>
                <TrendStatusBadge status={h.status} change={h.changePercent} />
                <span className="text-xs text-ash">
                  {formatCount(h.views)} lượt xem · {formatCount(h.posts)} bài{h.rank ? ` · hạng ${h.rank}` : ''}
                </span>
                <ConfidenceTag value={h.confidence} />
              </button>
            </li>
          ))}
        </ul>

        <aside className="lg:sticky lg:top-24 lg:self-start" aria-live="polite">
          {!selected ? (
            <p className="border border-dashed border-line p-4 text-sm text-ash">Chọn một hashtag để xem lịch sử và sản phẩm gợi ý.</p>
          ) : currentError ? (
            <p className="border border-ink p-4 text-sm text-ink" role="alert">{currentError}</p>
          ) : !current ? (
            <p className="p-4 text-sm text-ash">Đang tải #{selected}…</p>
          ) : (
            <div className="border-2 border-ink p-4">
              <div className="flex items-start justify-between gap-2">
                <h2 className="break-words text-xl font-semibold text-ink">#{current.trend.hashtag}</h2>
                <button type="button" className={`min-h-9 px-2 text-sm underline ${focusRing}`} onClick={() => apply({ tag: '' })}>
                  Đóng
                </button>
              </div>
              <p className="mt-1 text-xs text-ash">{current.trend.groupLabel} · {current.trend.kind === 'STYLE' ? 'Phong cách' : 'Trang phục'}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <TrendStatusBadge status={current.trend.status} change={current.trend.changePercent} />
                <ConfidenceTag value={current.trend.confidence} />
              </div>
              <p className="mt-2 text-xs text-ash">
                So sánh {formatDateTime(current.trend.previousAt)} → {formatDateTime(current.trend.observedAt)}
                {current.trend.metric ? ` theo ${current.trend.metric === 'views' ? 'lượt xem' : 'số bài đăng'}` : ''}
              </p>
              {current.trend.notes.length ? (
                <ul className="mt-2 list-disc pl-5 text-xs text-ink">
                  {current.trend.notes.map((n) => <li key={n}>{n}</li>)}
                </ul>
              ) : null}
              <div className="mt-4">
                <HistoryChart history={current.trend.history} label={`Lịch sử #${current.trend.hashtag}`} />
              </div>
              <h3 className="mt-5 text-sm font-semibold uppercase tracking-wide text-ink">Sản phẩm gợi ý</h3>
              {current.trend.status === 'FAST_DECLINING' ? (
                <p className="mt-1 text-xs text-ash">Xu hướng đang giảm nhanh — chỉ hiển thị để tham khảo.</p>
              ) : null}
              {current.products.length === 0 ? (
                <p className="mt-2 text-sm text-ash">
                  {current.trend.matchesProducts
                    ? 'Chưa có sản phẩm còn hàng khớp nội dung với hashtag này.'
                    : 'Hashtag tổng hợp — không tự suy đoán sản phẩm.'}
                </p>
              ) : (
                <ul className="mt-3 grid grid-cols-2 gap-3">
                  {current.products.map((m) => (
                    <li key={m.product.id}>
                      <CatalogProductCard product={m.product} />
                      <p className="mt-1 text-[11px] leading-4 text-ash">{m.reason}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </aside>
      </div>

      {data ? (
        <p className="mt-8 text-xs leading-5 text-ash">
          {data.method} Trạng thái: {Object.values(STATUS_LABEL).join(' · ')}.
        </p>
      ) : null}
    </section>
  )
}

export default TrendsPage
