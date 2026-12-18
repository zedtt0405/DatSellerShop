import {
  CONFIDENCE_LABEL,
  DATA_STATUS_LABEL,
  SOURCE_NAME,
  STATUS_LABEL,
  STATUS_TONE,
  formatDateTime,
  formatPercent,
  type DataInfo,
  type HistoryPoint,
} from '../../api/trendIntel.ts'
import { formatCount } from '../../api/trends.ts'

export function TrendStatusBadge({ status, change }: { status: string; change?: number | null }) {
  const arrow = status === 'RISING' ? '▲' : status === 'DECLINING' || status === 'FAST_DECLINING' ? '▼' : status === 'STABLE' ? '■' : '○'
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs font-semibold ${STATUS_TONE[status] ?? 'border border-line'}`}>
      <span aria-hidden="true">{arrow}</span>
      {STATUS_LABEL[status] ?? status}
      {change != null ? ` ${formatPercent(change)}` : ''}
    </span>
  )
}

export function ConfidenceTag({ value }: { value: string }) {
  const tone = value === 'HIGH' ? 'text-ink' : value === 'MEDIUM' ? 'text-ash' : 'text-ash italic'
  return <span className={`text-xs ${tone}`}>{CONFIDENCE_LABEL[value] ?? value}</span>
}

/**
 * Provenance + freshness, always visible. Observed time (by the source) and system times are shown separately and
 * the wording is "Cập nhật gần nhất" — never real-time.
 */
export function DataStatusBanner({ data }: { data: DataInfo }) {
  const tone =
    data.status === 'REAL'
      ? 'border-neon bg-[#f6ffe0]'
      : data.status === 'DEMO'
        ? 'border-sun bg-[#fff8db]'
        : 'border-ink bg-white'
  return (
    <div className={`border-l-4 p-3 text-sm ${tone}`} role="status">
      <p className="font-semibold text-ink">
        <span className="mr-2 inline-block bg-ink px-2 py-0.5 text-xs font-semibold tracking-wide text-white">{data.status}</span>
        {DATA_STATUS_LABEL[data.status] ?? data.status}
      </p>
      <p className="mt-1 text-ink">{data.message}</p>
      {data.source ? (
        <p className="mt-1 text-xs text-ash">
          Nguồn: {SOURCE_NAME[data.source] ?? data.source} · Khu vực {data.region}
          {data.periodDays ? ` · Kỳ thống kê ${data.periodDays} ngày` : ''} · {data.snapshotCount} snapshot
          {data.sourceUrl ? (
            <>
              {' · '}
              <a href={data.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline">
                Trang nguồn
              </a>
            </>
          ) : null}
        </p>
      ) : null}
      <p className="mt-1 text-xs text-ash">
        Cập nhật gần nhất — nguồn quan sát: {formatDateTime(data.observedAt)} · hệ thống lưu: {formatDateTime(data.importedAt)}
        {data.lastSyncAt ? ` · đồng bộ 48h gần nhất: ${formatDateTime(data.lastSyncAt)} (${data.lastSyncStatus ?? '—'})` : ''}
        {data.status === 'DEMO' && data.realObservedAt ? ` · dữ liệu thật gần nhất: ${formatDateTime(data.realObservedAt)}` : ''}
      </p>
    </div>
  )
}

/** Small line chart of views (or posts) per snapshot; gaps where the hashtag was absent. */
export function HistoryChart({ history, label }: { history: HistoryPoint[]; label: string }) {
  const useViews = history.some((p) => p.views != null)
  const values = history.map((p) => (useViews ? p.views : p.posts))
  const present = values.filter((v): v is number => v != null)
  if (present.length === 0) {
    return <p className="text-sm text-ash">Nguồn không cung cấp lượt xem/số bài — không vẽ được lịch sử.</p>
  }
  const width = 320
  const height = 120
  const pad = 8
  const max = Math.max(...present)
  const min = Math.min(...present)
  const span = max - min || 1
  const step = history.length > 1 ? (width - pad * 2) / (history.length - 1) : 0
  const points = values.map((v, i) =>
    v == null ? null : { x: pad + i * step, y: pad + (height - pad * 2) * (1 - (v - min) / span), v, at: history[i].collectedAt },
  )
  const segments: string[] = []
  let current = ''
  points.forEach((p) => {
    if (!p) {
      if (current) segments.push(current)
      current = ''
      return
    }
    current += `${current ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)} `
  })
  if (current) segments.push(current)
  return (
    <figure>
      <svg viewBox={`0 0 ${width} ${height}`} className="h-32 w-full border border-line bg-white" role="img" aria-label={label}>
        {segments.map((d) => (
          <path key={d} d={d} fill="none" stroke="#111111" strokeWidth="2" />
        ))}
        {points.map((p, i) =>
          p ? <circle key={history[i].collectedAt} cx={p.x} cy={p.y} r="3.5" fill="#b6ff00" stroke="#111111" /> : null,
        )}
      </svg>
      <figcaption className="mt-1 flex flex-wrap justify-between gap-x-3 text-[11px] text-ash">
        {history.map((p, i) => (
          <span key={p.collectedAt}>
            {formatDateTime(p.collectedAt).slice(0, 5)}: {values[i] == null ? 'vắng' : formatCount(values[i])}
          </span>
        ))}
      </figcaption>
      <p className="text-[11px] text-ash">{useViews ? 'Lượt xem trong kỳ' : 'Số bài đăng trong kỳ'} theo từng snapshot.</p>
    </figure>
  )
}
