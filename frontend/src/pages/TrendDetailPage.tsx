import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import {
  GARMENT_LABEL,
  SCORE_NOTE,
  formatCount,
  hashtagOriginLabel,
  formatDate,
  getTrend,
  trendErrorMessage,
  type HistoryPoint,
  type TrendDetail,
} from '../api/trends.ts'
import CatalogProductCard from '../components/shop/CatalogProductCard.tsx'
import { MomentumBadge, SourceBanner } from '../components/trends/TrendBits.tsx'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'
const field = `mt-1 min-h-11 w-full border border-line bg-white px-3 text-sm text-ink ${focusRing}`

const BASIS_LABEL: Record<string, string> = { POPULARITY: 'popularity', RANK: 'thứ hạng', VIEWS: 'lượt xem' }

function TrendDetailPage() {
  const slug = useParams().slug ?? ''
  const [params, setParams] = useSearchParams()
  const region = params.get('region') ?? ''
  const from = params.get('from') ?? ''
  const to = params.get('to') ?? ''
  const key = `${slug}|${region}|${from}|${to}`
  const [draft, setDraft] = useState({ from, to })
  const [rangeError, setRangeError] = useState<string | null>(null)
  const [data, setData] = useState<TrendDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reloadTick, setReloadTick] = useState(0)
  const [settled, setSettled] = useState<string | null>(null)
  const loading = settled !== `${key}|${reloadTick}`

  useEffect(() => {
    const controller = new AbortController()
    const done = `${key}|${reloadTick}`
    const [s, r, f, t] = key.split('|')
    void getTrend(s, { region: r, from: f, to: t }, controller.signal)
      .then((next) => {
        setData(next)
        setError(null)
      })
      .catch((caught: unknown) => {
        if (caught instanceof Error && caught.name === 'AbortError') return
        setData(null)
        setError(trendErrorMessage(caught))
      })
      .finally(() => {
        if (!controller.signal.aborted) setSettled(done)
      })
    return () => controller.abort()
  }, [key, reloadTick])

  function applyRange() {
    if (draft.from && draft.to && draft.from > draft.to) {
      setRangeError('Ngày bắt đầu phải trước ngày kết thúc.')
      return
    }
    setRangeError(null)
    const search = new URLSearchParams(params)
    ;(['from', 'to'] as const).forEach((k) => (draft[k] ? search.set(k, draft[k]) : search.delete(k)))
    setParams(search)
  }

  const trend = data?.trend

  return (
    <section className="mx-auto max-w-7xl px-4 py-12 md:px-6 md:py-16">
      <Link to={`/trends${region ? `?region=${region}` : ''}`} className={`text-sm font-semibold text-ink underline ${focusRing}`}>
        Tất cả xu hướng
      </Link>
      {error ? (
        <div className="mt-6 flex flex-wrap items-center gap-3" role="alert">
          <p className="text-sm text-ink">{error}</p>
          <button
            type="button"
            className={`inline-flex min-h-11 items-center bg-neon px-4 text-sm font-semibold text-ink ${focusRing}`}
            onClick={() => setReloadTick((t) => t + 1)}
          >
            Thử lại
          </button>
        </div>
      ) : null}
      {loading && !data && !error ? <p className="mt-8 text-sm text-ash">Đang tải xu hướng...</p> : null}

      {data && trend ? (
        <div className={loading ? 'opacity-60' : ''} aria-busy={loading}>
          <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-ash">
                Chủ đề do DatSellerShop định nghĩa · {GARMENT_LABEL[trend.garmentType] ?? trend.garmentType}
              </p>
              <h1 className="mt-1 text-4xl font-semibold tracking-tight text-ink md:text-5xl">{trend.name}</h1>
              {trend.description ? <p className="mt-2 max-w-xl text-sm text-ash">{trend.description}</p> : null}
            </div>
            <div className="bg-ink px-5 py-3 text-right text-white">
              <p className="text-4xl font-semibold text-neon">{trend.score.toFixed(1)}</p>
              <p className="text-xs text-[#d4d4d4]">điểm tương đối / 100</p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
            <MomentumBadge momentum={trend.momentum} delta={trend.delta} />
            {trend.previousScore != null ? <span className="text-ash">Kỳ trước {trend.previousScore.toFixed(1)}</span> : null}
            {trend.views != null ? <span className="text-ash">{formatCount(trend.views)} lượt xem</span> : null}
            {trend.posts != null ? <span className="text-ash">{formatCount(trend.posts)} bài đăng</span> : null}
          </div>

          <SourceBanner source={data.source} />

          <section className="mt-8 border border-ink p-4 md:p-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 className="text-xl font-semibold text-ink">Biến động điểm theo snapshot</h2>
              <form
                className="flex flex-wrap items-end gap-2"
                onSubmit={(event) => {
                  event.preventDefault()
                  applyRange()
                }}
              >
                <label className="block w-36 text-xs text-ink">
                  Từ ngày
                  <input type="date" className={field} value={draft.from} onChange={(e) => setDraft({ ...draft, from: e.target.value })} />
                </label>
                <label className="block w-36 text-xs text-ink">
                  Đến ngày
                  <input type="date" className={field} value={draft.to} onChange={(e) => setDraft({ ...draft, to: e.target.value })} />
                </label>
                <button type="submit" className={`inline-flex min-h-11 items-center bg-neon px-4 text-sm font-semibold text-ink ${focusRing}`}>
                  Lọc
                </button>
              </form>
            </div>
            {rangeError ? (
              <p className="mt-2 border-l-4 border-sun pl-2 text-sm text-ink" role="alert">
                {rangeError}
              </p>
            ) : null}
            <HistoryChart points={data.history} />
            <p className="mt-2 text-xs text-ash">Chỉ hiển thị các snapshot đã nhập thật, không nội suy.</p>
          </section>

          <section className="mt-8">
            <h2 className="text-xl font-semibold text-ink">{hashtagOriginLabel(data.source)} trong snapshot mới nhất</h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[34rem] border-collapse text-sm">
                <thead>
                  <tr className="border-b-2 border-ink text-left text-ink">
                    <th className="py-2 pr-3 font-semibold">Hashtag</th>
                    <th className="py-2 pr-3 text-right font-semibold">Hạng</th>
                    <th className="py-2 pr-3 text-right font-semibold">Lượt xem</th>
                    <th className="py-2 pr-3 text-right font-semibold">Bài đăng</th>
                    <th className="py-2 pr-3 text-right font-semibold">Popularity</th>
                    <th className="py-2 text-right font-semibold">Điểm</th>
                  </tr>
                </thead>
                <tbody>
                  {data.hashtags.map((row) => (
                    <tr key={row.hashtag} className="border-b border-line">
                      <td className="py-2 pr-3 font-semibold text-ink">#{row.hashtag}</td>
                      <td className="py-2 pr-3 text-right">{row.rank ?? '—'}</td>
                      <td className="py-2 pr-3 text-right">{formatCount(row.views)}</td>
                      <td className="py-2 pr-3 text-right">{formatCount(row.posts)}</td>
                      <td className="py-2 pr-3 text-right">{row.popularity ?? '—'}</td>
                      <td className="py-2 text-right">
                        {row.score != null ? (
                          <>
                            <strong>{row.score.toFixed(1)}</strong>{' '}
                            <span className="text-xs text-ash">({BASIS_LABEL[row.scoreBasis ?? ''] ?? row.scoreBasis})</span>
                          </>
                        ) : (
                          <span className="text-xs text-ash">không có trong snapshot</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-xs text-ash">
              "—" = nguồn không cung cấp chỉ số này. {SCORE_NOTE} Điểm theo thứ hạng chỉ so với các hashtag khác trong cùng lần thu
              thập.
            </p>
          </section>

          <section className="mt-10">
            <h2 className="text-xl font-semibold text-ink">Sản phẩm DatSellerShop hợp xu hướng</h2>
            <p className="mt-1 text-xs text-ash">
              Ghép theo từ khóa: {data.keywords.join(', ')} (tên sản phẩm ×3, danh mục ×2, thương hiệu ×1). Chỉ sản phẩm đang bán.
            </p>
            {data.products.length === 0 ? (
              <p className="mt-4 text-sm text-ink">
                Chưa có sản phẩm đang bán khớp xu hướng này.{' '}
                <Link to="/shop" className={`font-semibold underline ${focusRing}`}>
                  Xem tất cả sản phẩm
                </Link>
              </p>
            ) : (
              <ul className="mt-4 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
                {data.products.map((item) => (
                  <li key={item.product.id}>
                    <CatalogProductCard product={item.product} />
                    <p className="mt-1 text-xs text-ash">Khớp: {item.matchedKeywords.join(', ')}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      ) : null}
    </section>
  )
}

function HistoryChart({ points }: { points: HistoryPoint[] }) {
  if (points.length === 0) {
    return <p className="mt-4 text-sm text-ash">Không có snapshot trong khoảng thời gian này.</p>
  }
  const width = 640
  const height = 200
  const pad = 24
  const step = points.length > 1 ? (width - pad * 2) / (points.length - 1) : 0
  const x = (i: number) => (points.length > 1 ? pad + i * step : width / 2)
  const y = (score: number) => height - pad - (score / 100) * (height - pad * 2)
  const path = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p.score).toFixed(1)}`).join(' ')
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="mt-4 h-52 w-full"
      role="img"
      aria-label={`Điểm xu hướng qua ${points.length} snapshot: ${points.map((p) => `${formatDate(p.collectedAt)} ${p.score}`).join(', ')}`}
    >
      {[0, 50, 100].map((v) => (
        <g key={v}>
          <line x1={pad} x2={width - pad} y1={y(v)} y2={y(v)} stroke="#E6E6E6" />
          <text x={2} y={y(v) + 4} fontSize="10" fill="#424242">
            {v}
          </text>
        </g>
      ))}
      {points.length > 1 ? <path d={path} fill="none" stroke="#111111" strokeWidth="3" /> : null}
      {points.map((p, i) => (
        <g key={p.collectedAt}>
          <circle cx={x(i)} cy={y(p.score)} r="6" fill="#B6FF00" stroke="#111111" strokeWidth="2">
            <title>
              {formatDate(p.collectedAt)}: {p.score} điểm{p.views != null ? ` · ${formatCount(p.views)} lượt xem` : ''}
            </title>
          </circle>
          <text x={x(i)} y={y(p.score) - 12} fontSize="11" fontWeight="600" textAnchor="middle" fill="#111111">
            {p.score.toFixed(1)}
          </text>
          <text x={x(i)} y={height - 6} fontSize="10" textAnchor="middle" fill="#424242">
            {formatDate(p.collectedAt).slice(0, 5)}
          </text>
        </g>
      ))}
    </svg>
  )
}

export default TrendDetailPage
