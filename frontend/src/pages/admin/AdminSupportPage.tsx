import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { listAccounts, type Account } from '../../api/adminAccounts.ts'
import { isAdmin } from '../../api/admin.ts'
import {
  STATUS_LABEL,
  SupportApiError,
  adminConversations,
  assignConversation,
  claimConversation,
  closeConversation,
  formatChatTime,
  getConversation,
  getMine,
  getQueue,
  markRead,
  releaseConversation,
  sendMessage,
  supportError,
  type ConversationDetail,
  type ConversationSummary,
} from '../../api/support.ts'
import { useAuth } from '../../auth/auth-context.ts'
import AdminNav from '../../components/admin/AdminNav.tsx'
import StaffGate from '../../components/admin/StaffGate.tsx'
import ChatThread from '../../components/support/ChatThread.tsx'
import { useSupportEvents } from '../../components/support/useSupportEvents.ts'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'
const btn = `inline-flex min-h-11 items-center justify-center px-4 text-sm font-semibold disabled:opacity-60 ${focusRing}`

type Tab = 'queue' | 'mine' | 'all'

function AdminSupportPage() {
  return <StaffGate title="Chat hỗ trợ">{(userId) => <SupportDesk key={userId} myId={userId} />}</StaffGate>
}

function SupportDesk({ myId }: { myId: number }) {
  const { user, getAccessToken, expireSession } = useAuth()
  const admin = isAdmin(user?.roles)
  const [params, setParams] = useSearchParams()
  const tab = (['queue', 'mine', 'all'].includes(params.get('tab') ?? '') ? params.get('tab') : 'queue') as Tab
  const statusFilter = params.get('status') ?? ''
  const selectedId = Number(params.get('id')) || null
  const [queue, setQueue] = useState<ConversationSummary[]>([])
  const [mine, setMine] = useState<ConversationSummary[]>([])
  const [all, setAll] = useState<ConversationSummary[]>([])
  const [detail, setDetail] = useState<ConversationDetail | null>(null)
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [staffOptions, setStaffOptions] = useState<Account[]>([])
  const [tick, setTick] = useState(0)

  const handleError = useCallback(
    (caught: unknown, fallback: string) => {
      const token = getAccessToken()
      if (caught instanceof SupportApiError && caught.status === 401 && token) {
        expireSession(token)
        return
      }
      setNotice({ kind: 'error', text: supportError(caught, fallback) })
    },
    [expireSession, getAccessToken],
  )

  // Lists
  useEffect(() => {
    const token = getAccessToken()
    if (!token) return
    const controller = new AbortController()
    const s = controller.signal
    void Promise.all([getQueue(token, s), getMine(token, s), admin ? adminConversations(token, statusFilter, s) : Promise.resolve(null)])
      .then(([q, m, a]) => {
        setQueue(q)
        setMine(m)
        setAll(a ? a.content : [])
      })
      .catch((caught: unknown) => {
        if (!(caught instanceof Error && caught.name === 'AbortError')) handleError(caught, 'Không tải được danh sách chat.')
      })
    return () => controller.abort()
  }, [admin, getAccessToken, handleError, statusFilter, tick])

  // Selected conversation
  useEffect(() => {
    const token = getAccessToken()
    if (!token || selectedId == null) return
    const controller = new AbortController()
    void getConversation(token, selectedId, true, controller.signal)
      .then(setDetail)
      .catch((caught: unknown) => {
        if (caught instanceof Error && caught.name === 'AbortError') return
        setDetail(null)
        handleError(caught, 'Không mở được cuộc trò chuyện.')
      })
    return () => controller.abort()
  }, [getAccessToken, handleError, selectedId, tick])

  // Staff list for ADMIN transfers
  useEffect(() => {
    const token = getAccessToken()
    if (!admin || !token) return
    void Promise.all([
      listAccounts(token, { role: 'STAFF', status: 'ACTIVE', q: '', page: 0, size: 100 }),
      listAccounts(token, { role: 'ADMIN', status: 'ACTIVE', q: '', page: 0, size: 100 }),
    ])
      .then(([s, a]) => setStaffOptions([...s.content, ...a.content]))
      .catch(() => undefined)
  }, [admin, getAccessToken])

  useSupportEvents(true, () => setTick((t) => t + 1))

  const shown = detail && selectedId === detail.conversation.id ? detail : null
  const conv = shown?.conversation
  const assignedToMe = conv?.assignedStaff?.id === myId

  // Mark read when the assigned staff member (or an ADMIN) has the chat open.
  const unread = conv?.unreadCount ?? 0
  const convId = conv?.id
  const canMark = Boolean(conv && (assignedToMe || admin))
  useEffect(() => {
    const token = getAccessToken()
    if (!token || convId == null || unread === 0 || !canMark) return
    void markRead(token, convId, true).then(() => setTick((t) => t + 1)).catch(() => undefined)
  }, [canMark, convId, getAccessToken, unread])

  function select(id: number) {
    const next = new URLSearchParams(params)
    next.set('id', String(id))
    setParams(next)
    setNotice(null)
  }

  function setTab(next: Tab) {
    const search = new URLSearchParams()
    search.set('tab', next)
    setParams(search)
  }

  async function act(action: (token: string) => Promise<ConversationDetail>, ok: string, fail: string) {
    const token = getAccessToken()
    if (!token) return
    try {
      const result = await action(token)
      setDetail(result)
      setNotice({ kind: 'ok', text: ok })
    } catch (caught) {
      handleError(caught, fail)
    } finally {
      setTick((t) => t + 1)
    }
  }

  async function send(text: string): Promise<boolean> {
    const token = getAccessToken()
    if (!token || !conv) return false
    try {
      await sendMessage(token, conv.id, text, true)
      setTick((t) => t + 1)
      return true
    } catch (caught) {
      handleError(caught, 'Không gửi được tin nhắn.')
      return false
    }
  }

  const list = tab === 'queue' ? queue : tab === 'mine' ? mine : all
  const myUnread = mine.reduce((sum, c) => sum + c.unreadCount, 0)

  return (
    <section className="mx-auto max-w-7xl px-4 py-12 md:px-6 md:py-16">
      <AdminNav />
      <h1 className="mt-6 text-3xl font-semibold tracking-tight text-ink md:text-4xl">Chat hỗ trợ khách hàng</h1>
      <p className="mt-2 text-sm text-ash">
        Cập nhật tự động. Nhận một yêu cầu để trả lời; chỉ người phụ trách {admin ? 'và ADMIN ' : ''}xem được cuộc trò chuyện đã nhận.
      </p>

      <div className="mt-6 flex flex-wrap gap-2" role="tablist" aria-label="Danh sách chat">
        <TabButton active={tab === 'queue'} onClick={() => setTab('queue')} label="Chờ tiếp nhận" count={queue.length} highlight={queue.length > 0} />
        <TabButton active={tab === 'mine'} onClick={() => setTab('mine')} label="Đang phụ trách" count={mine.length} badge={myUnread} />
        {admin ? <TabButton active={tab === 'all'} onClick={() => setTab('all')} label="Tất cả (ADMIN)" /> : null}
        {admin && tab === 'all' ? (
          <select
            aria-label="Lọc trạng thái"
            className={`min-h-11 border border-line bg-white px-3 text-sm text-ink ${focusRing}`}
            value={statusFilter}
            onChange={(e) => {
              const next = new URLSearchParams(params)
              if (e.target.value) next.set('status', e.target.value)
              else next.delete('status')
              setParams(next)
            }}
          >
            <option value="">Mọi trạng thái</option>
            {Object.entries(STATUS_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        ) : null}
      </div>

      {notice ? (
        <p className={`mt-4 border-l-4 pl-2 text-sm text-ink ${notice.kind === 'error' ? 'border-sun' : 'border-neon'}`} role={notice.kind === 'error' ? 'alert' : 'status'}>
          {notice.text}
        </p>
      ) : null}

      <div className="mt-6 grid gap-6 lg:grid-cols-[22rem_minmax(0,1fr)]">
        <ul className="border-t border-ink">
          {list.length === 0 ? <li className="py-4 text-sm text-ash">Không có cuộc trò chuyện.</li> : null}
          {list.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => select(c.id)}
                className={`w-full border-b border-line px-3 py-3 text-left ${selectedId === c.id ? 'bg-[#f2f2f2]' : 'hover:bg-[#fafafa]'} ${focusRing}`}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-semibold text-ink">{c.customer.fullName}</span>
                  {c.unreadCount > 0 ? <span className="bg-neon px-1.5 text-xs font-semibold text-ink">{c.unreadCount} mới</span> : null}
                </span>
                <span className="mt-0.5 block truncate text-xs text-ash">{c.lastMessagePreview ?? 'Chưa có tin nhắn'}</span>
                <span className="mt-1 block text-[11px] text-ash">
                  #{c.id} · {STATUS_LABEL[c.status] ?? c.status}
                  {c.assignedStaff ? ` · ${c.assignedStaff.fullName}` : ''} · {formatChatTime(c.lastMessageAt)}
                </span>
              </button>
            </li>
          ))}
        </ul>

        <div className="flex min-h-[32rem] flex-col border border-ink">
          {!shown || !conv ? (
            <p className="p-4 text-sm text-ash">Chọn một cuộc trò chuyện để xem.</p>
          ) : (
            <>
              <header className="flex flex-wrap items-start justify-between gap-3 border-b border-ink px-4 py-3">
                <div>
                  <h2 className="text-lg font-semibold text-ink">
                    {conv.customer.fullName} <span className="text-sm font-normal text-ash">@{conv.customer.username}</span>
                  </h2>
                  <p className="text-xs text-ash">
                    #{conv.id} · {STATUS_LABEL[conv.status] ?? conv.status}
                    {conv.assignedStaff ? ` · Phụ trách: ${conv.assignedStaff.fullName}${assignedToMe ? ' (bạn)' : ''}` : ' · Chưa có người phụ trách'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {conv.status === 'WAITING' ? (
                    <button type="button" className={`${btn} bg-neon text-ink`} onClick={() => void act((t) => claimConversation(t, conv.id), 'Đã nhận hỗ trợ cuộc trò chuyện.', 'Không nhận được cuộc trò chuyện.')}>
                      Nhận hỗ trợ
                    </button>
                  ) : null}
                  {conv.status === 'ASSIGNED' && (assignedToMe || admin) ? (
                    <>
                      <button type="button" className={`${btn} border border-ink text-ink`} onClick={() => void act((t) => releaseConversation(t, conv.id), 'Đã trả cuộc trò chuyện về hàng chờ.', 'Không trả lại được.')}>
                        Trả lại hàng chờ
                      </button>
                      <button type="button" className={`${btn} bg-ink text-white`} onClick={() => void act((t) => closeConversation(t, conv.id), 'Đã kết thúc cuộc trò chuyện.', 'Không kết thúc được.')}>
                        Kết thúc
                      </button>
                    </>
                  ) : null}
                </div>
              </header>
              {admin && conv.status !== 'CLOSED' ? (
                <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2 text-sm">
                  <label htmlFor="assign-staff" className="text-ink">
                    Chuyển cho
                  </label>
                  <select
                    id="assign-staff"
                    className={`min-h-11 border border-line bg-white px-2 text-sm text-ink ${focusRing}`}
                    value=""
                    onChange={(e) => {
                      const staffId = Number(e.target.value)
                      if (staffId) {
                        const name = staffOptions.find((s) => s.id === staffId)?.fullName ?? ''
                        void act((t) => assignConversation(t, conv.id, staffId), `Đã chuyển cho ${name}.`, 'Không chuyển được.')
                      }
                    }}
                  >
                    <option value="">Chọn nhân viên...</option>
                    {staffOptions.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.fullName} (@{s.username}){s.id === myId ? ' - bạn' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
              <ChatThread
                messages={shown.messages}
                otherLastReadAt={shown.otherLastReadAt}
                canReply={shown.canReply}
                showRoles
                disabledReason={
                  conv.status === 'CLOSED'
                    ? 'Cuộc trò chuyện đã kết thúc.'
                    : conv.status === 'WAITING'
                      ? 'Bấm "Nhận hỗ trợ" để trả lời.'
                      : 'Cuộc trò chuyện do nhân viên khác phụ trách.'
                }
                onSend={send}
              />
            </>
          )}
        </div>
      </div>
    </section>
  )
}

function TabButton({
  active,
  onClick,
  label,
  count,
  badge,
  highlight,
}: {
  active: boolean
  onClick: () => void
  label: string
  count?: number
  badge?: number
  highlight?: boolean
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`inline-flex min-h-11 items-center gap-2 px-4 text-sm font-semibold ${active ? 'bg-ink text-white' : 'border border-line text-ink'} ${focusRing}`}
    >
      {label}
      {count != null ? <span className={`px-1.5 text-xs ${highlight ? 'bg-neon text-ink' : ''}`}>{count}</span> : null}
      {badge ? <span className="bg-neon px-1.5 text-xs text-ink">{badge} mới</span> : null}
    </button>
  )
}

export default AdminSupportPage
