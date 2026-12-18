import { useCallback, useEffect, useRef, useState } from 'react'
import { AdminApiError, adminCatalogError } from '../../api/admin.ts'
import {
  SOURCE_LABEL,
  TrendApiError,
  deleteBatch,
  formatDate,
  importCsv,
  importJson,
  listBatches,
  upsertTopics,
  type BatchRow,
} from '../../api/trends.ts'
import { useAuth } from '../../auth/auth-context.ts'
import AdminNav from '../../components/admin/AdminNav.tsx'
import AdminOnly from '../../components/admin/AdminOnly.tsx'
import StaffGate from '../../components/admin/StaffGate.tsx'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'
const btn = `inline-flex min-h-11 items-center justify-center px-4 text-sm font-semibold ${focusRing}`
const field = `mt-1 min-h-11 w-full border border-line bg-white px-3 text-sm text-ink ${focusRing}`
const MAX_FILE = 2 * 1024 * 1024

type Notice = { kind: 'ok' | 'error'; text: string } | null

function errorText(error: unknown, fallback: string): string {
  if (error instanceof TrendApiError) return error.message
  if (error instanceof AdminApiError && error.serverMessage) return error.serverMessage
  return adminCatalogError(error, fallback)
}

async function readFile(input: HTMLInputElement | null): Promise<string> {
  const file = input?.files?.[0]
  if (!file) throw new Error('Chọn tệp trước.')
  if (file.size > MAX_FILE) throw new Error('Tệp lớn hơn 2 MB.')
  return file.text()
}

function AdminTrendsPage() {
  return (
    <StaffGate title="Xu hướng">
      {(userId) => (
        <AdminOnly title="Dữ liệu xu hướng">
          <TrendAdmin key={userId} />
        </AdminOnly>
      )}
    </StaffGate>
  )
}

function TrendAdmin() {
  const { getAccessToken } = useAuth()
  const [batches, setBatches] = useState<BatchRow[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [notice, setNotice] = useState<Notice>(null)
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null)
  const [csvMeta, setCsvMeta] = useState({
    source: 'TIKTOK_CREATIVE_CENTER',
    region: 'VN',
    collectedAt: '',
    sourceUrl: 'https://ads.tiktok.com/business/creativecenter/inspiration/popular/hashtag/pc/en',
    periodDays: '7',
    note: '',
  })
  const jsonRef = useRef<HTMLInputElement>(null)
  const topicsRef = useRef<HTMLInputElement>(null)
  const csvRef = useRef<HTMLInputElement>(null)

  const load = useCallback(async () => {
    const token = getAccessToken()
    if (!token) return
    try {
      setBatches(await listBatches(token))
      setLoadError(null)
    } catch (caught) {
      setLoadError(errorText(caught, 'Không tải được danh sách snapshot.'))
    }
  }, [getAccessToken])

  useEffect(() => {
    void Promise.resolve().then(load)
  }, [load])

  async function run(task: (token: string) => Promise<string>) {
    const token = getAccessToken()
    if (!token || busy) return
    setBusy(true)
    setNotice(null)
    try {
      setNotice({ kind: 'ok', text: await task(token) })
      await load()
    } catch (caught) {
      setNotice({ kind: 'error', text: caught instanceof Error && !(caught instanceof AdminApiError) && !(caught instanceof TrendApiError) ? caught.message : errorText(caught, 'Thao tác thất bại.') })
    } finally {
      setBusy(false)
    }
  }

  const importJsonFile = () =>
    run(async (token) => {
      const parsed: unknown = JSON.parse(await readFile(jsonRef.current))
      const list = Array.isArray(parsed) ? parsed : [parsed]
      let count = 0
      for (const item of list) {
        await importJson(token, item)
        count += 1
      }
      return `Đã nhập ${count} snapshot.`
    })

  const importTopicsFile = () =>
    run(async (token) => {
      const parsed: unknown = JSON.parse(await readFile(topicsRef.current))
      const saved = await upsertTopics(token, Array.isArray(parsed) ? parsed : [parsed])
      return `Đã lưu ${saved.length} định nghĩa xu hướng.`
    })

  const importCsvFile = () =>
    run(async (token) => {
      if (!csvMeta.collectedAt) throw new Error('Nhập thời điểm thu thập.')
      const csv = await readFile(csvRef.current)
      const saved = await importCsv(token, { ...csvMeta, demo: csvMeta.source === 'DEMO', collectedAt: `${csvMeta.collectedAt}:00` }, csv)
      return `Đã nhập CSV: ${saved.recordCount} hashtag.`
    })

  const remove = (id: number) =>
    run(async (token) => {
      await deleteBatch(token, id)
      setConfirmDelete(null)
      return 'Đã xóa snapshot.'
    })

  return (
    <section className="mx-auto max-w-6xl px-4 py-12 md:px-6 md:py-16">
      <AdminNav />
      <h1 className="mt-6 text-3xl font-semibold tracking-tight text-ink md:text-4xl">Dữ liệu xu hướng TikTok</h1>
      <p className="mt-3 max-w-3xl text-sm leading-6 text-ash">
        Chưa kết nối TikTok Business API (cần quyền truy cập được duyệt). Nhập snapshot hashtag xuất từ TikTok Creative Center hoặc nguồn
        được phép. Ghi đúng nguồn, khu vực và thời điểm thu thập; chỉ điền chỉ số nguồn thật sự cung cấp. Dữ liệu minh họa phải chọn
        nguồn DEMO.
      </p>

      {notice ? (
        <p
          className={`mt-4 text-sm text-ink ${notice.kind === 'error' ? 'border-l-4 border-sun pl-2' : ''}`}
          role={notice.kind === 'error' ? 'alert' : 'status'}
        >
          {notice.text}
        </p>
      ) : null}

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <section className="border border-ink p-4">
          <h2 className="text-lg font-semibold text-ink">1. Định nghĩa xu hướng (JSON)</h2>
          <p className="mt-1 text-xs leading-5 text-ash">Mảng {'{slug, name, garmentType, hashtags[], keywords[]}'}. Ghi đè theo slug.</p>
          <input ref={topicsRef} type="file" accept="application/json,.json" className="mt-3 block w-full text-sm" />
          <button type="button" className={`${btn} mt-3 bg-neon text-ink disabled:bg-line`} disabled={busy} onClick={() => void importTopicsFile()}>
            Lưu định nghĩa
          </button>
        </section>

        <section className="border border-ink p-4">
          <h2 className="text-lg font-semibold text-ink">2. Snapshot (JSON)</h2>
          <p className="mt-1 text-xs leading-5 text-ash">Một hoặc mảng {'{source, demo, region, collectedAt, hashtags[]}'}.</p>
          <input ref={jsonRef} type="file" accept="application/json,.json" className="mt-3 block w-full text-sm" />
          <button type="button" className={`${btn} mt-3 bg-neon text-ink disabled:bg-line`} disabled={busy} onClick={() => void importJsonFile()}>
            Nhập JSON
          </button>
        </section>

        <section className="border border-ink p-4">
          <h2 className="text-lg font-semibold text-ink">3. Snapshot (CSV)</h2>
          <p className="mt-1 text-xs leading-5 text-ash">Cột: hashtag, rank, views, posts, popularity (có thể thiếu cột).</p>
          <label className="mt-2 block text-xs text-ink">
            Nguồn
            <select className={field} value={csvMeta.source} onChange={(e) => setCsvMeta({ ...csvMeta, source: e.target.value })}>
              {Object.keys(SOURCE_LABEL).map((s) => (
                <option key={s} value={s}>
                  {SOURCE_LABEL[s]}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="mt-2 block text-xs text-ink">
              Khu vực
              <input className={field} maxLength={2} value={csvMeta.region} onChange={(e) => setCsvMeta({ ...csvMeta, region: e.target.value.toUpperCase() })} />
            </label>
            <label className="mt-2 block text-xs text-ink">
              Số ngày
              <input className={field} inputMode="numeric" value={csvMeta.periodDays} onChange={(e) => setCsvMeta({ ...csvMeta, periodDays: e.target.value })} />
            </label>
          </div>
          <label className="mt-2 block text-xs text-ink">
            Thu thập lúc *
            <input type="datetime-local" className={field} value={csvMeta.collectedAt} onChange={(e) => setCsvMeta({ ...csvMeta, collectedAt: e.target.value })} />
          </label>
          <label className="mt-2 block text-xs text-ink">
            URL nguồn (https)
            <input className={field} value={csvMeta.sourceUrl} onChange={(e) => setCsvMeta({ ...csvMeta, sourceUrl: e.target.value })} />
          </label>
          <input ref={csvRef} type="file" accept=".csv,text/csv" className="mt-3 block w-full text-sm" />
          <button type="button" className={`${btn} mt-3 bg-neon text-ink disabled:bg-line`} disabled={busy} onClick={() => void importCsvFile()}>
            Nhập CSV
          </button>
        </section>
      </div>

      <section className="mt-8">
        <h2 className="text-xl font-semibold text-ink">Snapshot đã nhập</h2>
        {loadError ? (
          <div className="mt-3 flex items-center gap-3" role="alert">
            <p className="text-sm text-ink">{loadError}</p>
            <button type="button" className={`${btn} bg-neon text-ink`} onClick={() => void load()}>
              Thử lại
            </button>
          </div>
        ) : null}
        {!batches && !loadError ? <p className="mt-3 text-sm text-ash">Đang tải...</p> : null}
        {batches && batches.length === 0 ? <p className="mt-3 text-sm text-ash">Chưa có snapshot nào.</p> : null}
        {batches && batches.length > 0 ? (
          <ul className="mt-3 border-t border-line">
            {batches.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-3 text-sm">
                <div className="min-w-0">
                  <p className="font-semibold text-ink">
                    {b.demo ? <span className="mr-2 bg-sun px-1 text-xs">DEMO</span> : null}
                    {SOURCE_LABEL[b.source] ?? b.source} · {b.region} · {formatDate(b.collectedAt)}
                  </p>
                  <p className="text-xs text-ash">
                    {b.recordCount} hashtag{b.note ? ` · ${b.note}` : ''}
                  </p>
                </div>
                {confirmDelete === b.id ? (
                  <span className="flex gap-2">
                    <button type="button" className={`${btn} bg-ink text-white`} disabled={busy} onClick={() => void remove(b.id)}>
                      Xác nhận xóa
                    </button>
                    <button type="button" className={`${btn} border border-ink text-ink`} onClick={() => setConfirmDelete(null)}>
                      Thôi
                    </button>
                  </span>
                ) : (
                  <button type="button" className={`${btn} border border-ink text-ink`} onClick={() => setConfirmDelete(b.id)}>
                    Xóa
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </section>
  )
}

export default AdminTrendsPage
