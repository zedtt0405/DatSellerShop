import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { MAX_MESSAGE_LENGTH, formatChatTime, type SupportMessage } from '../../api/support.ts'

const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

const ROLE_LABEL: Record<string, string> = { CUSTOMER: 'Khách hàng', STAFF: 'Nhân viên', ADMIN: 'Quản trị' }

/**
 * Message list + composer. Text is rendered as React text nodes (never as HTML), so chat content cannot inject markup.
 * otherLastReadAt drives "Đã xem" on the sender's own latest messages.
 */
function ChatThread({
  messages,
  otherLastReadAt,
  canReply,
  disabledReason,
  onSend,
  showRoles = false,
}: {
  messages: SupportMessage[]
  otherLastReadAt: string | null
  canReply: boolean
  disabledReason?: string
  onSend: (text: string) => Promise<boolean>
  showRoles?: boolean
}) {
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)
  const lastId = messages.length ? messages[messages.length - 1].id : 0

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [lastId])

  async function submit(event?: FormEvent) {
    event?.preventDefault()
    const text = draft.trim()
    if (!text || sending) return
    setSending(true)
    const ok = await onSend(text)
    setSending(false)
    if (ok) setDraft('')
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      void submit()
    }
  }

  const readAt = otherLastReadAt ? new Date(otherLastReadAt).getTime() : 0
  const lastMine = [...messages].reverse().find((m) => m.mine)

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ol className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4" aria-live="polite" aria-label="Tin nhắn">
        {messages.length === 0 ? <li className="text-sm text-ash">Chưa có tin nhắn. Hãy mô tả vấn đề bạn cần hỗ trợ.</li> : null}
        {messages.map((m) => (
          <li key={m.id} className={`flex flex-col ${m.mine ? 'items-end' : 'items-start'}`}>
            <span className="text-[11px] text-ash">
              {m.mine ? 'Bạn' : m.senderName}
              {showRoles && !m.mine ? ` · ${ROLE_LABEL[m.senderRole] ?? m.senderRole}` : ''} · {formatChatTime(m.createdAt)}
            </span>
            <p
              className={`mt-1 max-w-[85%] whitespace-pre-wrap break-words px-3 py-2 text-sm ${
                m.mine ? 'bg-ink text-white' : 'border border-line bg-[#f7f7f7] text-ink'
              }`}
            >
              {m.content}
            </p>
            {lastMine && m.id === lastMine.id ? (
              <span className="mt-0.5 text-[11px] text-ash">
                {readAt >= new Date(m.createdAt).getTime() ? 'Đã xem' : 'Đã gửi'}
              </span>
            ) : null}
          </li>
        ))}
        <div ref={endRef} />
      </ol>
      {canReply ? (
        <form className="flex items-end gap-2 border-t border-ink p-3" onSubmit={(e) => void submit(e)}>
          <label className="sr-only" htmlFor="chat-input">
            Nhập tin nhắn
          </label>
          <textarea
            id="chat-input"
            className={`max-h-32 min-h-11 flex-1 resize-none border border-line px-3 py-2 text-sm text-ink ${focusRing}`}
            rows={1}
            maxLength={MAX_MESSAGE_LENGTH}
            placeholder="Nhập tin nhắn... (Enter để gửi)"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKeyDown}
          />
          <button
            type="submit"
            className={`inline-flex min-h-11 items-center bg-neon px-4 text-sm font-semibold text-ink disabled:opacity-60 ${focusRing}`}
            disabled={sending || !draft.trim()}
          >
            {sending ? 'Đang gửi' : 'Gửi'}
          </button>
        </form>
      ) : (
        <p className="border-t border-line px-4 py-3 text-sm text-ash">{disabledReason ?? 'Không thể gửi tin nhắn.'}</p>
      )}
    </div>
  )
}

export default ChatThread
