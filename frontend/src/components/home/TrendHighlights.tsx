import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { DATA_STATUS_LABEL, formatDateTime, getFeatured, type Featured } from '../../api/trendIntel.ts'
import CatalogProductCard from '../shop/CatalogProductCard.tsx'
import { TrendStatusBadge } from '../trends/IntelBits.tsx'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neon'

/**
 * Home "Thời trang đang thịnh hành": products of rising / prominent fashion hashtags. Products related to declining
 * hashtags are filtered out by the API. The data label (REAL / STALE / DEMO) is always shown.
 */
function TrendHighlights() {
  const [data, setData] = useState<Featured | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    void getFeatured(controller.signal)
      .then(setData)
      .catch((caught: unknown) => {
        if (caught instanceof Error && caught.name === 'AbortError') return
        setFailed(true)
      })
    return () => controller.abort()
  }, [])

  const items = data?.items ?? []
  const products = items.flatMap((item) => item.products.map((m) => ({ ...m, hashtag: item.hashtag }))).slice(0, 8)

  return (
    <section className="bg-ink text-white" aria-labelledby="home-trends-title">
      <div className="mx-auto max-w-7xl px-4 py-14 md:px-6 md:py-20">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-neon">Fashion trend radar</p>
            <h2 id="home-trends-title" className="mt-2 text-2xl font-semibold tracking-[0.08em] md:text-3xl">
              THỜI TRANG ĐANG THỊNH HÀNH
            </h2>
          </div>
          <Link to="/trends" className={`inline-flex min-h-11 items-center border border-white px-5 text-sm font-semibold hover:bg-white hover:text-ink ${focusRing}`}>
            Xem xu hướng
          </Link>
        </div>

        {data ? (
          <p className="mt-3 text-xs text-white/70">
            <span className={`mr-2 px-2 py-0.5 font-semibold ${data.data.status === 'REAL' ? 'bg-neon text-ink' : 'bg-sun text-ink'}`}>
              {data.data.status}
            </span>
            {DATA_STATUS_LABEL[data.data.status]} · Cập nhật gần nhất: {formatDateTime(data.data.observedAt)} (không phải thời gian thực)
          </p>
        ) : null}

        {failed ? <p className="mt-6 text-sm text-white/70">Không tải được xu hướng lúc này.</p> : null}
        {data && products.length === 0 ? (
          <p className="mt-6 text-sm text-white/70">Chưa có sản phẩm còn hàng khớp với xu hướng đang tăng.</p>
        ) : null}

        {items.length ? (
          <div className="mt-6 flex flex-wrap gap-2">
            {items.map((item) => (
              <Link key={item.hashtag} to={`/trends?tag=${encodeURIComponent(item.hashtag)}`}
                className={`inline-flex min-h-9 items-center gap-2 border border-white/40 px-3 text-sm hover:border-neon ${focusRing}`}>
                #{item.hashtag}
                <span className="bg-white">
                  <TrendStatusBadge status={item.status} change={item.changePercent} />
                </span>
              </Link>
            ))}
          </div>
        ) : null}

        {products.length ? (
          <ul className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-4">
            {products.map((m) => (
              <li key={m.product.id} className="bg-white p-2 text-ink">
                <CatalogProductCard product={m.product} />
                <p className="mt-1 text-[11px] leading-4 text-ash">#{m.hashtag} · {m.reason}</p>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </section>
  )
}

export default TrendHighlights
