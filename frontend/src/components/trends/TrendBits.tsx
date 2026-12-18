import { MOMENTUM_LABEL, NEW_HINT, SOURCE_LABEL, formatDate, type SourceInfo } from '../../api/trends.ts'

const TONE: Record<string, string> = {
  RISING: 'bg-neon text-ink',
  STABLE: 'border border-ink text-ink',
  FALLING: 'bg-ink text-white',
  NEW: 'bg-sun text-ink',
}
const ARROW: Record<string, string> = { RISING: '▲', STABLE: '■', FALLING: '▼', NEW: '●' }

export function MomentumBadge({ momentum, delta }: { momentum: string; delta: number | null }) {
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs font-semibold ${TONE[momentum] ?? 'border border-line'}`}
      title={momentum === 'NEW' ? NEW_HINT : undefined}
    >
      <span aria-hidden="true">{ARROW[momentum] ?? ''}</span>
      {MOMENTUM_LABEL[momentum] ?? momentum}
      {delta != null ? ` ${delta > 0 ? '+' : ''}${delta.toFixed(1)}` : ''}
      {momentum === 'NEW' ? <span className="font-normal">· chưa đủ dữ liệu so sánh</span> : null}
    </span>
  )
}

/** Always visible provenance; DEMO data is flagged loudly so it is never mistaken for TikTok data. */
export function SourceBanner({ source }: { source: SourceInfo }) {
  return (
    <div className={`mt-6 border-l-4 p-3 text-sm ${source.demo ? 'border-sun bg-[#fff8db]' : 'border-neon bg-[#f6ffe0]'}`}>
      {source.demo ? (
        <p className="font-semibold text-ink">DỮ LIỆU DEMO — số liệu minh họa để kiểm thử, không phải dữ liệu TikTok.</p>
      ) : null}
      <p className="text-ink">
        Nguồn: <strong>{SOURCE_LABEL[source.source] ?? source.source}</strong> · Khu vực {source.region} · Thu thập{' '}
        {formatDate(source.collectedAt)}
        {source.periodDays ? ` (khoảng ${source.periodDays} ngày)` : ''} · {source.snapshotCount} snapshot
        {source.sourceUrl ? (
          <>
            {' · '}
            <a href={source.sourceUrl} target="_blank" rel="noopener noreferrer" className="font-semibold underline">
              Xem nguồn
            </a>
          </>
        ) : null}
      </p>
      <p className="mt-1 text-xs text-ash">Không phải dữ liệu thời gian thực. Cập nhật khi có snapshot mới được nhập.</p>
    </div>
  )
}
