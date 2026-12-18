import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router'
import {
  SupportApiError,
  getConversation,
  getMyConversation,
  markRead,
  openConversation,
  sendMessage,
  supportError,
  type ConversationDetail,
} from '../../api/support.ts'
import { useAuth } from '../../auth/auth-context.ts'
import ChatThread from './ChatThread.tsx'
import { useSupportEvents } from './useSupportEvents.ts'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'
const btn = `inline-flex min-h-11 items-center justify-center px-4 text-sm font-semibold ${focusRing}`

/** Customer support chat launcher, shown next to "Phối đồ AI" on shop pages. */
function SupportChatWidget() {
  const location = useLocation()
  const { user, isInitializing, getAccessToken, expireSession } = useAuth()
  const [open, setOpen] = useState(false)
  const [detail, setDetail] = useState<ConversationDetail | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const launcherRef = useRef<HTMLButtonElement>(null)
  const isCustomer = Boolean(user?.roles.includes('CUSTOMER'))
  const hidden = location.pathname.startsWith('/admin') || (user != null && !isCustomer) || isInitializing

  const refresh = useCallback(async () => {
    const token = getAccessToken()
    if (!token) return
    try {
      const next = await getMyConversation(token)
      setDetail(next)
      setError(null)
    } catch (caught) {
      if (caught instanceof SupportApiError && caught.status === 401) expireSession(token)
      else setError(supportError(caught, 'Không tải được cuộc trò chuyện.'))
    } finally {
      setLoaded(true)
    }
  }, [expireSession, getAccessToken])

  useEffect(() => {
    if (!isCustomer) return
    queueMicrotask(() => void refresh())
  }, [isCustomer, refresh])

  useSupportEvents(isCustomer, (event) => {
    if (!detail || event.conversationId === detail.conversation.id) void refresh()
  })

  // Reading the open chat clears its unread badge and tells staff the messages were seen.
  const conversationId = detail?.conversation.id
  const unread = detail?.conversation.unreadCount ?? 0
  useEffect(() => {
    const token = getAccessToken()
    if (!open || !token || conversationId == null || unread === 0) return
    void markRead(token, conversationId, false).then(() => refresh()).catch(() => undefined)
  }, [conversationId, getAccessToken, open, refresh, unread])

  if (hidden) return null

  async function start() {
    const token = getAccessToken()
    if (!token || busy) return
    setBusy(true)
    try {
      setDetail(await openConversation(token))
      setError(null)
    } catch (caught) {
      setError(supportError(caught, 'Không bắt đầu được cuộc trò chuyện.'))
    } finally {
      setBusy(false)
    }
  }

  async function send(text: string): Promise<boolean> {
    const token = getAccessToken()
    if (!token || !detail) return false
    try {
      await sendMessage(token, detail.conversation.id, text, false)
      setDetail(await getConversation(token, detail.conversation.id, false))
      setError(null)
      return true
    } catch (caught) {
      setError(supportError(caught, 'Không gửi được tin nhắn.'))
      return false
    }
  }

  const status = detail?.conversation.status
  const closed = !detail || status === 'CLOSED'
  const staff = detail?.conversation.assignedStaff

  return (
    <>
      {!open ? (
        <button
          ref={launcherRef}
          type="button"
          className={`fixed bottom-20 right-4 z-40 inline-flex min-h-12 items-center gap-2 border-2 border-ink bg-white px-4 text-sm font-semibold text-ink shadow-[4px_4px_0_#111111] sm:bottom-4 sm:right-[11.5rem] md:bottom-6 md:right-[12.5rem] ${focusRing}`}
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          // Moves out of the way of the "Phối đồ AI" panel (right column) or dock (bottom) while it is open.
          style={{ transform: 'translate(calc(-1 * var(--tryon-right, 0px)), calc(-1 * var(--tryon-bottom, 0px)))' }}
        >
          Chat hỗ trợ
          {unread > 0 ? (
            <span className="inline-flex min-h-5 min-w-5 items-center justify-center bg-neon px-1 text-xs text-ink" aria-label={`${unread} tin nhắn mới`}>
              {unread}
            </span>
          ) : null}
        </button>
      ) : (
        <div
          role="dialog"
          aria-modal="false"
          aria-labelledby="support-chat-title"
          style={{ transform: 'translateX(calc(-1 * var(--tryon-right, 0px)))' }}
          className="fixed inset-0 z-50 flex flex-col bg-white sm:inset-auto sm:bottom-4 sm:right-4 sm:h-[min(600px,calc(100svh-2rem))] sm:w-[380px] sm:border-2 sm:border-ink sm:shadow-[6px_6px_0_#111111]"
        >
          <header className="flex items-start justify-between gap-3 border-b border-ink px-4 py-3">
            <div className="min-w-0">
              <h2 id="support-chat-title" className="text-lg font-semibold text-ink">
                Chat hỗ trợ
              </h2>
              <p className="text-xs text-ash" role="status">
                {!user
                  ? 'Đăng nhập để trò chuyện với nhân viên.'
                  : status === 'WAITING'
                    ? 'Đang chờ nhân viên tiếp nhận...'
                    : status === 'ASSIGNED'
                      ? `${staff?.fullName ?? 'Nhân viên'} đang hỗ trợ bạn`
                      : status === 'CLOSED'
                        ? 'Cuộc trò chuyện đã kết thúc'
                        : 'Nhân viên DatSellerShop sẵn sàng hỗ trợ'}
              </p>
            </div>
            <button
              type="button"
              className={`${btn} border border-ink px-3 text-ink`}
              onClick={() => {
                setOpen(false)
                window.setTimeout(() => launcherRef.current?.focus(), 0)
              }}
            >
              Đóng
            </button>
          </header>

          {!user ? (
            <div className="p-4 text-sm leading-6 text-ink">
              <p>Bạn cần đăng nhập tài khoản khách hàng để chat với nhân viên hỗ trợ. Lịch sử trò chuyện sẽ được lưu lại.</p>
              <Link to="/login" state={{ from: location.pathname }} className={`${btn} mt-4 bg-neon text-ink`} onClick={() => setOpen(false)}>
                Đăng nhập
              </Link>
            </div>
          ) : !loaded ? (
            <p className="p-4 text-sm text-ash">Đang tải...</p>
          ) : (
            <>
              {error ? (
                <p className="border-b border-sun bg-sun/40 px-4 py-2 text-sm text-ink" role="alert">
                  {error}
                </p>
              ) : null}
              {detail ? (
                <ChatThread
                  messages={detail.messages}
                  otherLastReadAt={detail.otherLastReadAt}
                  canReply={detail.canReply}
                  disabledReason="Cuộc trò chuyện đã kết thúc."
                  onSend={send}
                />
              ) : (
                <p className="flex-1 p-4 text-sm leading-6 text-ink">
                  Cần hỗ trợ về đơn hàng, sản phẩm hay size? Bắt đầu trò chuyện, nhân viên sẽ tiếp nhận sớm nhất.
                </p>
              )}
              {closed ? (
                <div className="border-t border-line p-3">
                  <button type="button" className={`${btn} w-full bg-neon text-ink disabled:opacity-60`} disabled={busy} onClick={() => void start()}>
                    {busy ? 'Đang mở...' : detail ? 'Bắt đầu cuộc trò chuyện mới' : 'Bắt đầu trò chuyện'}
                  </button>
                </div>
              ) : null}
            </>
          )}
        </div>
      )}
    </>
  )
}

export default SupportChatWidget
